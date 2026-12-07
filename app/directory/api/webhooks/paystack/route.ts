import crypto from 'crypto'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { grantPlan } from '@/lib/directory/entitlement-grant'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  const secretKey = process.env.PAYSTACK_SECRET_KEY!
  const body = await request.text()

  const hash = crypto
    .createHmac('sha512', secretKey)
    .update(body)
    .digest('hex')

  if (hash !== request.headers.get('x-paystack-signature')) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  const event = JSON.parse(body)

  if (event.event === 'charge.success') {
    const data = event.data
    const reference = data.reference
    const sbAdmin = createServiceRoleClient()

    const { data: tx } = await sbAdmin
      .from('transactions')
      .select('*')
      .eq('reference', reference)
      .single()

    if (!tx) return NextResponse.json({ error: 'Transaction not found' }, { status: 404 })

    await sbAdmin.from('transactions').update({
      status: 'completed',
      metadata: { ...tx.metadata, paystack_data: data },
      updated_at: new Date().toISOString(),
    }).eq('reference', reference)

    const meta = tx.metadata as Record<string, unknown> | null

    // C05: extra-post purchase → grant a post credit (idempotent by reference).
    if (meta?.type === 'extra_post') {
      const { data: existing } = await sbAdmin
        .from('post_credits')
        .select('id')
        .eq('reference', reference)
        .maybeSingle()
      if (!existing) {
        await sbAdmin.from('post_credits').insert({
          user_id: tx.user_id,
          delta: 1,
          reason: 'purchase',
          reference,
        })
      }
      return NextResponse.json({ status: 'ok' })
    }

    // C15: service-request booking fee → confirm the request (idempotent).
    if (meta?.type === 'service_request') {
      const reqId = meta?.service_request_id as string | undefined
      if (reqId) {
        await sbAdmin
          .from('service_requests')
          .update({ status: 'requested', updated_at: new Date().toISOString() })
          .eq('id', reqId)
          .eq('status', 'pending_payment')
      }
      return NextResponse.json({ status: 'ok' })
    }

    // C09: Lawyard Lens course enrollment → mark enrolled (idempotent).
    if (meta?.type === 'course_enrollment') {
      const { data: enr } = await sbAdmin
        .from('course_enrollments')
        .select('id, status')
        .eq('reference', reference)
        .maybeSingle()
      if (enr && enr.status !== 'enrolled') {
        await sbAdmin
          .from('course_enrollments')
          .update({ status: 'enrolled', updated_at: new Date().toISOString() })
          .eq('id', enr.id)
      }
      return NextResponse.json({ status: 'ok' })
    }

    // One grant path for every rail: the tier a plan buys, the featured rule,
    // the firm's seat entitlement and the renewal extension all live in
    // grantPlan. Copies drifted before — a paid firm was written as `free` here
    // and `enterprise` there.
    await grantPlan(sbAdmin, {
      userId: tx.user_id,
      planName: tx.plan_name,
      planRole: tx.plan_role,
      chamberId: (meta?.chamber_id as string) ?? null,
      days: 365,
      seats: Number(meta?.seats ?? 1),
    })
  }

  return NextResponse.json({ status: 'ok' })
}
