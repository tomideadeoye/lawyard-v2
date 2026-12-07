import type { SupabaseClient } from '@supabase/supabase-js'
import { FIRM_PLAN_INCLUDED_LAWYERS } from './seats'

/**
 * One place that decides what a completed payment entitles someone to.
 *
 * The Paystack path, the Flutterwave path and the redirect verification all grant
 * the same thing; three copies drifted before (one wrote `free` for a paid firm,
 * another set `enterprise` for the same plan), so the mapping is stated once.
 */

const LAWYER_TIERS: Record<string, string> = {
  Basic: 'basic',
  Premium: 'premium',
  'Premium (Package)': 'premium_package',
  'Premium (Single)': 'premium_single',
  Enterprise: 'enterprise',
}

const CHAMBER_TIERS: Record<string, string> = {
  Premium: 'premium',
  Enterprise: 'enterprise',
}

/** Featured placement is a Premium entitlement, never a side effect of paying. */
const FEATURED_TIERS = new Set(['premium', 'premium_single', 'premium_package', 'enterprise'])

export function tierForPlan(planName: string, planRole: string): string {
  if (planRole === 'chamber') return CHAMBER_TIERS[planName] ?? 'free'
  return LAWYER_TIERS[planName] ?? 'free'
}

export function planGrantsFeatured(tier: string): boolean {
  return FEATURED_TIERS.has(tier)
}

interface GrantInput {
  userId: string
  planName: string
  planRole: string
  chamberId?: string | null
  days: number
  seats?: number
}

/**
 * Applies a paid plan. Returns the tier written, so a caller can log or assert.
 * A chamber renewal extends the running term instead of truncating it, and never
 * leaves the firm with fewer seats than it already occupies.
 */
export async function grantPlan(
  sbAdmin: SupabaseClient,
  input: GrantInput
): Promise<string> {
  const tier = tierForPlan(input.planName, input.planRole)
  const featured = planGrantsFeatured(tier)
  const now = new Date()

  if (input.planRole === 'chamber') {
    if (!input.chamberId) return tier

    const { data: current } = await sbAdmin
      .from('chambers')
      .select('subscription_expires_at, subscription_status, seat_limit')
      .eq('id', input.chamberId)
      .maybeSingle()

    const running =
      current?.subscription_status === 'active' &&
      current?.subscription_expires_at &&
      new Date(current.subscription_expires_at as string) > now

    const start = running ? new Date(current!.subscription_expires_at as string) : now
    const expiresAt = new Date(start.getTime() + input.days * 24 * 60 * 60 * 1000).toISOString()

    const { error } = await sbAdmin
      .from('chambers')
      .update({
        subscription_tier: tier,
        subscription_status: 'active',
        subscription_expires_at: expiresAt,
        seat_limit: Math.max(
          FIRM_PLAN_INCLUDED_LAWYERS,
          Number(current?.seat_limit ?? 0),
          Number(input.seats ?? 1)
        ),
        is_featured: featured,
      })
      .eq('id', input.chamberId)

    // A constraint that rejects the tier used to be swallowed, so a firm could
    // pay and stay on `free` while the webhook answered 200.
    if (error) throw new Error(`Could not apply the firm plan: ${error.message}`)

    return tier
  }

  const expiresAt = new Date(now.getTime() + input.days * 24 * 60 * 60 * 1000).toISOString()

  const { error: profileError } = await sbAdmin
    .from('profiles')
    .update({
      subscription_tier: tier,
      subscription_status: 'active',
      subscription_expires_at: expiresAt,
      updated_at: now.toISOString(),
    })
    .eq('id', input.userId)

  if (profileError) throw new Error(`Could not apply the plan: ${profileError.message}`)

  if (featured) {
    const { error: featuredError } = await sbAdmin
      .from('lawyers')
      .update({ listing_type: 'featured', is_featured: true })
      .eq('id', input.userId)

    if (featuredError) throw new Error(`Could not apply featured placement: ${featuredError.message}`)
  }

  return tier
}
