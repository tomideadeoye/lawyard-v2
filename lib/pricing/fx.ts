import { createServiceRoleClient } from '@/lib/supabase/server'

/**
 * One rate, one place.
 *
 * Prices are agreed in two currencies: the lawyer tiers in dollars, the firm
 * plan in naira. Tobi's rule is that the firm plan stays at ₦1,000,000 and a
 * firm outside Nigeria pays the dollar equivalent, so both directions need the
 * same number — otherwise the page and the charge can disagree about what a
 * dollar is worth.
 *
 * The rate lives in `app_settings` so it can be changed from the admin settings
 * screen without a deploy. Empty means it has not been set, and nothing priced
 * in the other currency can be sold: still better than inventing one.
 */

export const FX_SETTING_KEY = 'usd_ngn_rate'

/**
 * Read on every render rather than cached: it is one indexed row, and a stale
 * rate is a wrong charge. The admin screen writes the same key, so a change is
 * live on the next page load.
 */
export async function getUsdNgnRate(): Promise<number | null> {
  // `app_settings` is admin-readable only, so a public client sees no rows and
  // would read "no rate" while a rate exists. This is server code; it is never
  // shipped to the browser.
  const supabase = createServiceRoleClient()

  const { data, error } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', FX_SETTING_KEY)
    .maybeSingle()

  if (error) return null

  const rate = Number(data?.value)
  return Number.isFinite(rate) && rate > 0 ? rate : null
}

/** What a dollar price costs in naira at the stored rate. */
export function nairaFromUsd(usd: number, rate: number): number {
  return Math.round(usd * rate)
}

/** What a naira price costs in dollars at the stored rate. */
export function usdFromNaira(naira: number, rate: number): number {
  return Math.round(naira / rate)
}
