import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import {
  isFlutterwaveConfigured,
  isValidFlutterwaveSignature,
  verifyFlutterwaveTransaction,
} from '@/lib/api/flutterwave'
import { grantPlan } from '@/lib/directory/entitlement-grant'

/**
 * Flutterwave webhook — the dollar rail.
 *
 * Three rules, each learned from the Paystack path:
 *  1. Authenticate before parsing. v3 sends the secret hash in `verif-hash`; an
 *     unset hash refuses everything rather than accepting everything.
 *  2. Re-verify with the API. A webhook body is a claim; the amount, currency and
 *     status have to match our own transaction row before anything is granted.
 *  3. Be idempotent. A duplicate delivery must return 200 without granting twice.
 */

export async function POST(request: NextRequest) {
  if (!isFlutterwaveConfigured()) {
    return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  }

  const signature = request.headers.get('verif-hash')
  if (!isValidFlutterwaveSignature(signature, process.env.FLUTTERWAVE_WEBHOOK_HASH)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  let event: any
  try {
    event = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }

  if (event?.event !== 'charge.completed') {
    return NextResponse.json({ status: 'ignored' })
  }

  const data = event.data ?? {}
  if (data.status !== 'successful') {
    return NextResponse.json({ status: 'ignored' })
  }

  const reference = String(data.tx_ref ?? '')
  if (!reference) return NextResponse.json({ error: 'Missing reference' }, { status: 400 })

  const sbAdmin = createServiceRoleClient()

  const { data: tx } = await sbAdmin
    .from('transactions')
    .select('*')
    .eq('reference', reference)
    .maybeSingle()

  if (!tx) return NextResponse.json({ error: 'Transaction not found' }, { status: 404 })

  // A redelivery is not an error; it is a no-op.
  if (tx.status === 'completed') return NextResponse.json({ status: 'ok' })

  const verification = await verifyFlutterwaveTransaction(reference)
  const paid = verification.data
  if (!verification.status || !paid || paid.status !== 'successful') {
    return NextResponse.json({ error: 'Verification failed' }, { status: 400 })
  }

  // What was paid must be what was asked for, in the same currency.
  const expected = Number(tx.amount)
  const received = Number(paid.amount)
  const sameCurrency = String(paid.currency).toUpperCase() === String(tx.currency).toUpperCase()
  const sameAmount = Math.abs(expected - received) < 0.01

  if (!sameCurrency || !sameAmount) {
    await sbAdmin
      .from('transactions')
      .update({
        status: 'failed',
        metadata: { ...(tx.metadata ?? {}), mismatch: { expected, received, currency: paid.currency } },
        updated_at: new Date().toISOString(),
      })
      .eq('reference', reference)

    return NextResponse.json({ error: 'Amount or currency mismatch' }, { status: 400 })
  }

  await sbAdmin
    .from('transactions')
    .update({
      status: 'completed',
      metadata: { ...(tx.metadata ?? {}), flutterwave: { id: paid.id, currency: paid.currency } },
      updated_at: new Date().toISOString(),
    })
    .eq('reference', reference)

  const meta = (tx.metadata ?? {}) as Record<string, unknown>

  await grantPlan(sbAdmin, {
    userId: tx.user_id,
    planName: tx.plan_name,
    planRole: tx.plan_role,
    chamberId: (meta.chamber_id as string) ?? null,
    days: 365,
    seats: Number(meta.seats ?? 1),
  })

  return NextResponse.json({ status: 'ok' })
}
