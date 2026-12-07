'use server'

import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { initializeTransaction, verifyTransaction } from '@/lib/api/paystack'
import { revalidatePath } from 'next/cache'
import { getPlanByName } from '@/app/directory/actions/plans'
import { clampSeats, FIRM_PLAN_INCLUDED_LAWYERS } from '@/lib/directory/seats'
import { getUsdNgnRate, nairaFromUsd, usdFromNaira } from '@/lib/pricing/fx'
import {
  FLUTTERWAVE_CURRENCIES,
  initializeFlutterwavePayment,
  isFlutterwaveConfigured,
  type FlutterwaveCurrency,
} from '@/lib/api/flutterwave'
import { generatePaymentReference, getSiteUrl } from '@/lib/utils/payment'

export async function createPayment(formData: FormData) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return { error: 'You must be logged in to make a payment' }

  const planName = formData.get('plan_name') as string
  const planRole = formData.get('plan_role') as string
  const chamberId = formData.get('chamber_id') as string | null
  const seatsInput = formData.get('seats') as string | null

  if (!planName || !planRole) {
    return { error: 'Invalid plan details' }
  }

  // Resolve plan price from the database to prevent client-side manipulation
  const dbPlan = await getPlanByName(planName, planRole)
  if (!dbPlan) {
    return { error: 'Invalid plan selected' }
  }
  // A dollar-priced plan is charged in naira at the stored rate (Tobi: users see
  // the dollar figure and pay a naira equivalent). No rate, no sale — converting
  // at a guessed number is how a ₦75,000 plan becomes ₦40,000 overnight.
  let chargeNaira = dbPlan.price
  if (chargeNaira <= 0 && dbPlan.priceUsd && dbPlan.priceUsd > 0) {
    const rate = await getUsdNgnRate()
    if (!rate) {
      return { error: 'This plan has no naira price yet. Pricing is under review.' }
    }
    chargeNaira = nairaFromUsd(dbPlan.priceUsd, rate)
  }
  if (chargeNaira <= 0) {
    return { error: 'This plan has no price yet. Pricing is under review.' }
  }

  const isChamber = planRole === 'chamber'

  // PD-005: the firm plan is one annual fee for the firm, covering up to 15
  // lawyer profiles. The seat count is the entitlement, never the price.
  // Multiplying by it charged N15,000,000 for a plan the page showed as
  // N1,000,000 — the browser's seat count must not reach the amount.
  const seats = isChamber ? clampSeats(Number(seatsInput ?? 1)) : 1

  if (isChamber) {
    // A firm subscription attaches to an existing firm listing. Without one there
    // is nothing to upgrade, and the payment would be a receipt with no product.
    if (!chamberId) {
      return { error: 'Create your firm listing first, then buy seats for it.' }
    }

    const { data: chamber } = await supabase
      .from('chambers')
      .select('id, user_id')
      .eq('id', chamberId)
      .maybeSingle()

    let manages = chamber?.user_id === user.id
    if (!manages) {
      const { data: adminRow } = await supabase
        .from('chamber_admins')
        .select('role')
        .eq('chamber_id', chamberId)
        .eq('user_id', user.id)
        .maybeSingle()
      manages = Boolean(adminRow)
    }

    if (!manages) return { error: 'You do not manage this firm' }
  }

  const amount = chargeNaira
  const reference = generatePaymentReference('LWY')

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', user.id)
    .single()

  const init = await initializeTransaction({
    email: user.email!,
    amount,
    reference,
    currency: 'NGN',
    callback_url: `${getSiteUrl()}/pricing?payment=completed`,
    metadata: {
      type: isChamber ? 'chamber_subscription' : 'subscription',
      user_id: user.id,
      plan_name: planName,
      plan_role: planRole,
      seats,
      full_name: profile?.full_name,
      ...(isChamber && chamberId ? { chamber_id: chamberId } : {}),
    },
  })

  if (!init.status || !init.data) {
    return { error: init.message || 'Failed to initialize payment' }
  }

  const sbAdmin = createServiceRoleClient()

  const { error: dbError } = await sbAdmin.from('transactions').insert({
    user_id: user.id,
    reference,
    amount,
    currency: 'NGN',
    plan_name: planName,
    plan_role: planRole,
    status: 'pending',
    metadata: { authorization_url: init.data.authorization_url },
  })

  if (dbError) return { error: 'Failed to record transaction' }

  return { authorization_url: init.data.authorization_url, reference }
}

export async function verifyPayment(reference: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const verification = await verifyTransaction(reference)
  if (!verification.status || !verification.data) {
    return { error: 'Payment verification failed' }
  }

  const sbAdmin = createServiceRoleClient()

  const { data: tx } = await sbAdmin
    .from('transactions')
    .select('*')
    .eq('reference', reference)
    .single()

  if (!tx) return { error: 'Transaction not found' }

  const isSuccess = verification.data.status === 'success'

  await sbAdmin.from('transactions').update({
    status: isSuccess ? 'completed' : 'failed',
    metadata: { ...tx.metadata, verification: verification.data },
    updated_at: new Date().toISOString(),
  }).eq('reference', reference)

  if (isSuccess) {
    const meta = tx.metadata as Record<string, unknown> | null
    const isChamber = meta?.type === 'chamber_subscription'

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
      revalidatePath('/dashboard/publish')
      return { success: true, status: verification.data.status }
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
      revalidatePath('/dashboard/bookings')
      return { success: true, status: verification.data.status }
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
      revalidatePath('/lens')
      return { success: true, status: verification.data.status }
    }

    const tierMap: Record<string, string> = {
      'Premium (Package)': 'premium_package',
      'Premium (Single)': 'premium_single',
      'Premium': 'premium_single',
      'Silver': 'silver',
      'Enterprise': 'enterprise',
    }

    // A paid chamber plan is the firm rung; the plan's own name is not a profile
    // tier, so it must not be mapped through the lawyer ladder.
    // The firm plan is Premium; it must map to the same tier the webhook writes,
    // or the two paths fight and the firm's tier flips on every event.
    const tier = isChamber
      ? tx.plan_name === 'Enterprise'
        ? 'enterprise'
        : tx.plan_name === 'Premium'
          ? 'premium'
          : 'free'
      : tierMap[tx.plan_name] || 'free'

    // Term follows the plan, not a hardcoded year: client plans run 90 days.
    const plan = await getPlanByName(tx.plan_name, tx.plan_role)
    const days = /90/.test(plan?.period ?? '') ? 90 : 365
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()

    if (isChamber) {
      const chamberId = meta?.chamber_id as string | null
      if (chamberId) {
        const seats = clampSeats(Number(meta?.seats ?? 1))
        // Renewal extends the running term instead of truncating it.
        const { data: current } = await sbAdmin
          .from('chambers')
          .select('subscription_expires_at, subscription_status')
          .eq('id', chamberId)
          .maybeSingle()

        const stillRunning =
          current?.subscription_status === 'active' &&
          current?.subscription_expires_at &&
          new Date(current.subscription_expires_at) > new Date()

        const start = stillRunning ? new Date(current!.subscription_expires_at as string) : new Date()
        const extended = new Date(start.getTime() + days * 24 * 60 * 60 * 1000).toISOString()

        // The plan covers up to 15 profiles; a payment must never leave the firm
        // with fewer seats than it already uses (PD-005).
        const { data: seatRow } = await sbAdmin
          .from('chambers')
          .select('seat_limit')
          .eq('id', chamberId)
          .maybeSingle()
        const granted = Math.max(
          FIRM_PLAN_INCLUDED_LAWYERS,
          Number(seatRow?.seat_limit ?? 0),
          seats
        )

        await sbAdmin.from('chambers').update({
          subscription_tier: tier,
          subscription_status: 'active',
          subscription_expires_at: extended,
          seat_limit: granted,
          is_featured: true,
        }).eq('id', chamberId)

        // Seats bought can be fewer than seats in use. Nobody is ejected here —
        // the firm sees the overage in Team & seats and either buys more or ends
        // a membership deliberately.
      }
    } else {
      await sbAdmin.from('profiles').update({
        subscription_tier: tier,
        subscription_status: 'active',
        subscription_expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      }).eq('id', user.id)

      await sbAdmin.from('lawyers').update({
        listing_type: 'featured',
        is_featured: true,
      }).eq('id', user.id)
    }
  }

  revalidatePath('/pricing')
  revalidatePath('/dashboard')

  return { success: isSuccess, status: verification.data.status }
}

/**
 * The dollar equivalent of the firm plan, for a firm outside Nigeria.
 *
 * Paystack cannot take dollars on this account, so this is the only way to bill
 * a firm in its own currency. It is deliberately limited to the firm plan: the
 * lawyer tiers are charged in naira, and one rail taking money is enough to get
 * wrong without two.
 */
export async function createInternationalPayment(formData: FormData) {
  if (!isFlutterwaveConfigured()) {
    return { error: 'Card payment in dollars is not set up yet.' }
  }

  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return { error: 'Sign in first, then pay for the firm.' }

  const planName = formData.get('plan_name') as string
  const chamberId = formData.get('chamber_id') as string | null
  const requested = String(formData.get('currency') ?? 'USD').toUpperCase()

  if (!planName || !chamberId) {
    return { error: 'Choose a firm listing first.' }
  }
  if (!FLUTTERWAVE_CURRENCIES.includes(requested as FlutterwaveCurrency)) {
    return { error: 'That currency is not supported.' }
  }

  const dbPlan = await getPlanByName(planName, 'chamber')
  if (!dbPlan || dbPlan.price <= 0) {
    return { error: 'This plan has no price yet. Pricing is under review.' }
  }

  const rate = await getUsdNgnRate()
  if (!rate) {
    return { error: 'The naira rate is not set yet, so the dollar equivalent cannot be quoted.' }
  }

  const { data: chamber } = await supabase
    .from('chambers')
    .select('id, user_id')
    .eq('id', chamberId)
    .maybeSingle()

  let manages = chamber?.user_id === user.id
  if (!manages) {
    const { data: adminRow } = await supabase
      .from('chamber_admins')
      .select('role')
      .eq('chamber_id', chamberId)
      .eq('user_id', user.id)
      .maybeSingle()
    manages = Boolean(adminRow)
  }
  if (!manages) return { error: 'You do not manage this firm' }

  const amount = usdFromNaira(dbPlan.price, rate)
  const reference = generatePaymentReference('LWY')

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', user.id)
    .single()

  const init = await initializeFlutterwavePayment({
    txRef: reference,
    amount,
    currency: requested as FlutterwaveCurrency,
    email: user.email!,
    name: profile?.full_name ?? undefined,
    redirectUrl: `${getSiteUrl()}/pricing?payment=completed&provider=flutterwave`,
    title: `${planName} firm plan - Lawyard`,
    meta: {
      type: 'chamber_subscription',
      user_id: user.id,
      plan_name: planName,
      plan_role: 'chamber',
      chamber_id: chamberId,
      seats: FIRM_PLAN_INCLUDED_LAWYERS,
    },
  })

  if (!init.status || !init.data?.link) {
    return { error: init.message || 'Could not start the card payment.' }
  }

  // The row is written after the link exists: a transaction with no way to pay
  // is noise in the ledger, and the webhook looks the row up by this reference.
  const { error: dbError } = await createServiceRoleClient()
    .from('transactions')
    .insert({
      user_id: user.id,
      reference,
      amount,
      currency: requested,
      plan_name: planName,
      plan_role: 'chamber',
      status: 'pending',
      metadata: {
        type: 'chamber_subscription',
        chamber_id: chamberId,
        seats: FIRM_PLAN_INCLUDED_LAWYERS,
        provider: 'flutterwave',
      },
    })

  if (dbError) return { error: 'Failed to record transaction' }

  return { authorization_url: init.data.link, reference }
}
