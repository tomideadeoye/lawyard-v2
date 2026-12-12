import { createPublicClient } from '@/lib/supabase/public'

/**
 * House ads.
 *
 * The creative, the destination and the flight window are data (`ad_slots`);
 * everything here is the read side plus the three rules the render side must
 * never get wrong: only live rows, only http(s) destinations, and no layout
 * shift when the image finally arrives.
 */

/**
 * Every place an advertiser can buy. The name is the contract: the admin screen,
 * the render sites and the price list all read this list, so a slot cannot exist
 * in the sales sheet and nowhere on the page.
 *
 * The homepage slots are the ones Tobi specified on 5 December — one banner in
 * the header row, three across above the legislations shelf, one strip between
 * sections, and one under a post — so each can carry its own price.
 */
export const AD_PLACEMENTS = [
  // Article pages
  'article-before',
  'article-after',
  'article-bottom',
  'sidebar',
  // Front page
  'home-header',
  'home-vertical-1',
  'home-vertical-2',
  'home-vertical-3',
  'home-strip',
  // Site-wide
  'footer-banner',
] as const

export type AdPlacement = (typeof AD_PLACEMENTS)[number]

/**
 * The size each placement is sold at, in pixels.
 *
 * This is the contract a self-serve submission is checked against: an advertiser
 * who uploads a 1200×400 strip for a 728×90 slot gets told, not shipped. The
 * figure matches the frame the component renders into — a creative that fits its
 * box cannot letterbox, and a spec that disagrees with the layout would be worse
 * than no spec at all.
 */
export const AD_PLACEMENT_SPECS: Record<AdPlacement, { label: string; width: number; height: number }> = {
  'article-before': { label: 'Article — above the body', width: 460, height: 300 },
  'article-after': { label: 'Article — below the body', width: 460, height: 300 },
  'article-bottom': { label: 'Article — under the comments', width: 728, height: 90 },
  sidebar: { label: 'Article — sidebar', width: 300, height: 250 },
  'home-header': { label: 'Site header banner', width: 728, height: 90 },
  'home-vertical-1': { label: 'Front page shelf slot 1', width: 300, height: 250 },
  'home-vertical-2': { label: 'Front page shelf slot 2', width: 300, height: 250 },
  'home-vertical-3': { label: 'Front page shelf slot 3', width: 300, height: 250 },
  'home-strip': { label: 'Front page strip', width: 970, height: 90 },
  'footer-banner': { label: 'Article — footer strip', width: 970, height: 90 },
}

/**
 * The sections an advertiser can aim a booking at. Slugs, not labels, because
 * the slug is what the URL and the stored value agree on.
 */
export const AD_SECTIONS = [
  { slug: 'news', label: 'News' },
  { slug: 'opinions', label: 'Opinions' },
  { slug: 'lawyard-spotlight', label: 'Lawyard Spotlight' },
  { slug: 'regulatory-updates', label: 'Regulatory Updates' },
  { slug: 'judgements', label: 'Judgements' },
  { slug: 'corporate-post', label: 'Corporate Posts' },
] as const

/**
 * Placements rendered from a page that knows its section.
 *
 * The header and front-page slots are rendered by a layout that has no idea
 * which section the reader is in — a category on those would never match, and
 * the advertiser would pay for targeting that silently does nothing. The public
 * form drops the choice for them rather than taking money for it.
 */
export const CATEGORY_AWARE_PLACEMENTS: readonly AdPlacement[] = [
  'article-before',
  'article-after',
  'article-bottom',
  'sidebar',
  'footer-banner',
]

export function honoursCategory(placement: AdPlacement): boolean {
  return CATEGORY_AWARE_PLACEMENTS.includes(placement)
}

export interface Ad {
  id: string
  placement: AdPlacement
  label: string
  image_url: string
  href: string
  alt: string | null
  image_width: number | null
  image_height: number | null
  weight: number
  is_active: boolean
  starts_at: string | null
  ends_at: string | null
  /** Section slug this creative is limited to; null means every page. */
  category?: string | null
  review_status?: 'pending' | 'approved' | 'rejected'
  advertiser_name?: string | null
  advertiser_email?: string | null
  price_paid_ngn?: number | null
  payment_reference?: string | null
  paid_at?: string | null
}

export function isAdPlacement(value: unknown): value is AdPlacement {
  return typeof value === 'string' && (AD_PLACEMENTS as readonly string[]).includes(value)
}

/**
 * Section slugs mean the same thing everywhere: lower case, words joined by a
 * hyphen. The article row stores "Regulatory Updates", the URL says
 * `regulatory-updates`, and a booking could arrive as either — normalising at
 * the boundary is what stops a targeted ad from silently missing its section.
 */
export function categorySlug(value: string | null | undefined): string {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export interface SpecCheck {
  ok: boolean
  reason?: string
}

/** Aspect ratio may drift by this much before the creative letterboxes visibly. */
const RATIO_TOLERANCE = 0.03

/**
 * Does this image fit the placement it is being sold for?
 *
 * Two rules, both about what a viewer sees: the shape must match (within 3%, so
 * a hand-exported 728×91 is not rejected for a rounding pixel), and the width
 * must be at least the slot's width. Upscaling a 300-wide file to 970 is how a
 * paid banner arrives blurry — better to refuse it at upload and say why.
 */
export function checkCreativeSpec(width: number, height: number, spec: { width: number; height: number }): SpecCheck {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { ok: false, reason: 'The image has no readable dimensions' }
  }
  const expected = spec.width / spec.height
  const actual = width / height
  if (Math.abs(actual - expected) / expected > RATIO_TOLERANCE) {
    return {
      ok: false,
      reason: `That image is ${width}×${height}. This slot takes ${spec.width}×${spec.height} — a different shape would letterbox.`,
    }
  }
  if (width < spec.width) {
    return {
      ok: false,
      reason: `That image is only ${width}px wide. This slot is ${spec.width}px — it would be upscaled and look soft.`,
    }
  }
  return { ok: true }
}

/** A row is live only inside its own flight window — an expired ad is not an ad. */
export function isAdLive(ad: Pick<Ad, 'is_active' | 'starts_at' | 'ends_at'>, at: Date = new Date()): boolean {
  if (!ad.is_active) return false
  const now = at.getTime()
  if (ad.starts_at) {
    const start = new Date(ad.starts_at).getTime()
    if (Number.isNaN(start) || start > now) return false
  }
  if (ad.ends_at) {
    const end = new Date(ad.ends_at).getTime()
    // A malformed end date should not block a paid placement forever.
    if (!Number.isNaN(end) && end <= now) return false
  }
  return true
}

/**
 * Resolve the destination. Anything that is not an absolute http(s) URL becomes
 * a relative path, so a typo cannot smuggle `javascript:` into an href.
 */
export function safeDestination(href: string | null | undefined): string | null {
  const value = (href ?? '').trim()
  if (!value) return null
  if (value.startsWith('/')) return value
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

/** Highest weight wins; ties go to the newest booking. */
export function pickAd<T extends { weight: number; created_at?: string }>(ads: T[]): T | null {
  if (ads.length === 0) return null
  return [...ads].sort((a, b) => {
    if (b.weight !== a.weight) return b.weight - a.weight
    return (b.created_at ?? '').localeCompare(a.created_at ?? '')
  })[0]
}

/**
 * Choose the creative a section page should show.
 *
 * A booking aimed at this section wins over the general inventory; if nobody
 * targeted the section, the untargeted creative runs. A booking aimed at a
 * *different* section never appears here — that is the whole point of the
 * targeting, and the filter is pure so it can be tested without a database.
 */
export function pickAdFor<T extends { category?: string | null; weight: number; created_at?: string }>(
  ads: T[],
  category?: string | null
): T | null {
  const wanted = categorySlug(category)
  if (!wanted) return pickAd(ads.filter((ad) => !categorySlug(ad.category)))

  const targeted = ads.filter((ad) => categorySlug(ad.category) === wanted)
  if (targeted.length > 0) return pickAd(targeted)

  return pickAd(ads.filter((ad) => !categorySlug(ad.category)))
}

/** The live creative for a placement, or null. Failures are silent by design. */
export async function getAd(placement: AdPlacement, category?: string | null): Promise<Ad | null> {
  const supabase = createPublicClient()
  const { data, error } = await supabase
    .from('ad_slots')
    .select('*')
    .eq('placement', placement)
    .eq('is_active', true)

  if (error || !data) return null

  const live = (data as Ad[]).filter((ad) => isAdLive(ad) && safeDestination(ad.href))
  return pickAdFor(live, category)
}

/**
 * What a placement is sold for. The size is code (a layout change is a deploy
 * anyway); the price and the on/off switch are data, so the person who owns the
 * number can set it without waiting for one.
 *
 * A database failure falls back to the code spec with no price — which reads as
 * "not for sale" on the public page, the safe direction to fail in.
 */
export interface AdPlacementRow {
  placement: AdPlacement
  label: string
  width: number
  height: number
  price_ngn: number | null
  is_sellable: boolean
}

export async function getAdPlacements(): Promise<AdPlacementRow[]> {
  const fallback = AD_PLACEMENTS.map((placement) => ({
    ...AD_PLACEMENT_SPECS[placement],
    placement,
    price_ngn: null,
    is_sellable: false,
  }))

  try {
    const supabase = createPublicClient()
    const { data, error } = await supabase
      .from('ad_placements')
      .select('placement, label, width, height, price_ngn, is_sellable')

    if (error || !data?.length) return fallback

    return (data as AdPlacementRow[]).sort(
      (a, b) => AD_PLACEMENTS.indexOf(a.placement) - AD_PLACEMENTS.indexOf(b.placement)
    )
  } catch {
    return fallback
  }
}

/** Every click goes through our own route, so the count cannot be lost client-side. */
export function adClickPath(id: string): string {
  return `/ads/click/${encodeURIComponent(id)}`
}

export interface AdEventTotals {
  impressions: number
  clicks: number
}

/**
 * Roll daily counters into a window. Torn totals (a click with no recorded
 * impression — a beacon that never fired) are kept as they are: understating a
 * click is worse than an odd ratio.
 */
export function summariseAdEvents(
  rows: { ad_id: string; kind: string; count: number }[]
): Map<string, AdEventTotals> {
  const totals = new Map<string, AdEventTotals>()
  for (const row of rows) {
    const entry = totals.get(row.ad_id) ?? { impressions: 0, clicks: 0 }
    if (row.kind === 'click') entry.clicks += row.count
    else if (row.kind === 'impression') entry.impressions += row.count
    totals.set(row.ad_id, entry)
  }
  return totals
}

/** Click-through rate as a percentage, one decimal. No impressions means no rate. */
export function ctr(totals: AdEventTotals | undefined): string {
  if (!totals || totals.impressions <= 0) return '—'
  return `${((totals.clicks / totals.impressions) * 100).toFixed(1)}%`
}
