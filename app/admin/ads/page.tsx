import type React from 'react'
import { getAdminClient } from '@/lib/supabase/admin-auth'
import {
  createAdSlot,
  updateAdSlot,
  toggleAdSlot,
  deleteAdSlot,
  updateAdPlacement,
  approveAdBooking,
  rejectAdBooking,
} from '../actions'
import { AD_PLACEMENTS, AD_PLACEMENT_SPECS, getAdPlacements, summariseAdEvents, ctr, type Ad, type AdEventTotals } from '@/lib/ads'
import { formatNGN } from '@/lib/currency'
import { AdCreativeUpload } from '@/components/admin/ad-creative-upload'

export const dynamic = 'force-dynamic'

const PLACEMENT_LABELS: Record<string, string> = {
  'article-before': 'Article — above the body (460 wide)',
  'article-after': 'Article — below the body (460 wide)',
  'article-bottom': 'Article — under the comments (728 wide)',
  sidebar: 'Article — sidebar (300 wide)',
  'home-header': 'Site header — banner under the logo row (728×90)',
  'home-vertical-1': 'Homepage — shelf slot 1, left (300×250)',
  'home-vertical-2': 'Homepage — shelf slot 2, middle (300×250)',
  'home-vertical-3': 'Homepage — shelf slot 3, right (300×250)',
  'home-strip': 'Homepage — strip between sections (970×90)',
  'footer-banner': 'Full-width strip under the article',
}

function isoDaysAgo(days: number) {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString().slice(0, 10)
}

async function getAdSlots(): Promise<{ ads: Ad[]; error: string | null }> {
  const { supabase } = await getAdminClient()
  const { data, error } = await supabase
    .from('ad_slots')
    .select('*')
    .order('placement')
    .order('weight', { ascending: false })

  if (error) return { ads: [], error: error.message }
  return { ads: (data ?? []) as Ad[], error: null }
}

/**
 * Delivery, last 7 and 28 days. Counters are a daily rollup, so one row per
 * creative per day per kind — the table stays small forever.
 */
async function getAdDelivery(): Promise<{ week: Map<string, AdEventTotals>; month: Map<string, AdEventTotals> }> {
  const { supabase } = await getAdminClient()
  const { data } = await supabase
    .from('ad_events')
    .select('ad_id, day, kind, count')
    .gte('day', isoDaysAgo(28))

  const rows = (data ?? []) as { ad_id: string; day: string; kind: string; count: number }[]
  const weekStart = isoDaysAgo(7)

  return {
    week: summariseAdEvents(rows.filter((r) => r.day >= weekStart)),
    month: summariseAdEvents(rows),
  }
}

function flightLabel(ad: Ad) {
  if (!ad.starts_at && !ad.ends_at) return 'Always on'
  const fmt = (v: string) => new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  if (ad.starts_at && ad.ends_at) return `${fmt(ad.starts_at)} → ${fmt(ad.ends_at)}`
  if (ad.starts_at) return `From ${fmt(ad.starts_at)}`
  return `Until ${fmt(ad.ends_at as string)}`
}

function isLive(ad: Ad) {
  const now = Date.now()
  if (!ad.is_active) return false
  if (ad.starts_at && new Date(ad.starts_at).getTime() > now) return false
  if (ad.ends_at && new Date(ad.ends_at).getTime() <= now) return false
  return true
}

const input = 'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm'
const label = 'block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1'

export default async function AdsPage({ searchParams }: { searchParams: Promise<{ blocked?: string }> }) {
  const { blocked } = await searchParams
  const { ads, error } = await getAdSlots()
  const delivery = error ? { week: new Map(), month: new Map() } : await getAdDelivery()

  if (error) {
    return (
      <div className="p-8">
        <h1 className="text-2xl font-bold mb-2">Ads</h1>
        <p className="text-red-500">
          Failed to load ad slots: {error}. The <code>ad_slots</code> table may not be applied yet —
          run <code>pnpm migrations:push</code>.
        </p>
      </div>
    )
  }

  const grouped = AD_PLACEMENTS.map((placement) => ({
    placement,
    items: ads.filter((ad) => ad.placement === placement && ad.review_status !== 'pending'),
  }))

  const pending = ads.filter((ad) => ad.review_status === 'pending')
  const placements = await getAdPlacements()
  const onSale = placements.filter((p) => p.is_sellable && p.price_ngn)

  return (
    <div className="p-4 md:p-8 max-w-5xl">
      <h1 className="text-2xl font-bold mb-1">Ads</h1>
      <p className="text-sm text-slate-500 mb-8">
        House inventory, stored in the database — no deploy to change a creative. The image size
        you enter keeps the slot from shifting the page while it loads.
      </p>

      {blocked ? (
        <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {blocked === 'hotlink' ? (
            <>
              <strong>That image is on WordPress.</strong> Assets under <code>wp-content</code> die with the
              old site and take the banner with them. Upload the file instead — it is converted to WebP and
              stored on the media origin.
            </>
          ) : blocked === 'nostorage' ? (
            <>
              <strong>Media storage is not configured here.</strong> <code>R2_*</code> variables are missing
              on this environment, so an upload cannot be stored.
            </>
          ) : blocked === 'noimage' ? (
            <>
              <strong>No creative.</strong> Upload a file or supply an image URL.
            </>
          ) : (
            <>
              <strong>The creative was not stored.</strong> Check the file is a JPEG, PNG, WebP or AVIF image
              under 10MB and that alt text was entered.
            </>
          )}
        </div>
      ) : null}

      <section className="mb-12">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600 mb-1">Awaiting review</h2>
        <p className="text-xs text-slate-500 mb-4">
          Paid submissions that are not live yet. Approving starts the 30-day flight that day — a slow
          review never eats the advertiser&apos;s days. Rejecting keeps the payment reference for the refund.
        </p>

        {pending.length === 0 ? (
          <p className="text-sm text-slate-400 border border-dashed border-slate-200 rounded-lg p-4">
            Nothing waiting. Self-serve bookings land here after they are paid.
          </p>
        ) : (
          <div className="space-y-3">
            {pending.map((ad) => (
              <article key={ad.id} className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col md:flex-row gap-4">
                <img src={ad.image_url} alt="" className="h-24 w-auto rounded border border-slate-100 object-contain bg-slate-50" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-slate-900">
                    {ad.advertiser_name ?? 'Unknown advertiser'}{' '}
                    <span className="font-normal text-slate-500">&lt;{ad.advertiser_email ?? 'no email'}&gt;</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {AD_PLACEMENT_SPECS[ad.placement]?.label ?? ad.placement}
                    {ad.category ? ` · only in ${ad.category}` : ' · all pages'}
                  </p>
                  <p className="text-xs mt-1">
                    {ad.paid_at ? (
                      <span className="text-emerald-700 font-semibold">
                        Paid {formatNGN(ad.price_paid_ngn ?? 0)} on{' '}
                        {new Date(ad.paid_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                      </span>
                    ) : (
                      <span className="text-amber-700 font-semibold">No payment recorded</span>
                    )}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 mt-1 break-all">
                    {ad.payment_reference ?? '—'}
                  </p>
                  <a
                    href={ad.image_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 hover:text-slate-900"
                  >
                    Open full creative
                  </a>
                </div>
                <div className="flex md:flex-col gap-2">
                  <form action={approveAdBooking}>
                    <input type="hidden" name="id" value={ad.id} />
                    <button
                      type="submit"
                      disabled={!ad.paid_at}
                      className="rounded-lg bg-slate-900 text-white text-xs font-semibold px-3 py-2 w-full disabled:opacity-40"
                    >
                      Approve &amp; start flight
                    </button>
                  </form>
                  <form action={rejectAdBooking}>
                    <input type="hidden" name="id" value={ad.id} />
                    <button type="submit" className="rounded-lg border border-red-200 text-red-600 text-xs font-semibold px-3 py-2 w-full">
                      Reject
                    </button>
                  </form>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="mb-12">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600 mb-1">For sale</h2>
        <p className="text-xs text-slate-500 mb-4">
          The price the public form charges, in naira for 30 days. A placement with no price cannot be
          switched on — the form refuses it, so &quot;free&quot; is never one blank field away.
          {onSale.length > 0 ? ` ${onSale.length} on sale.` : ' Nothing is on sale yet.'}
        </p>

        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
          {placements.map((p) => (
            <form key={p.placement} action={updateAdPlacement} className="grid grid-cols-1 md:grid-cols-[1fr_150px_120px_90px] gap-3 items-end p-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">{p.label}</p>
                <p className="text-xs text-slate-500">
                  {p.width} × {p.height} px
                </p>
              </div>
              <div>
                <label className={label} htmlFor={`price-${p.placement}`}>
                  Price (₦)
                </label>
                <input
                  id={`price-${p.placement}`}
                  name="price_ngn"
                  type="number"
                  min="1"
                  step="1000"
                  defaultValue={p.price_ngn ?? ''}
                  placeholder="Not set"
                  className={input}
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 pb-2">
                <input type="checkbox" name="is_sellable" defaultChecked={p.is_sellable} />
                On sale
              </label>
              <div className="flex gap-2">
                <input type="hidden" name="placement" value={p.placement} />
                <button type="submit" className="rounded-lg border border-slate-200 text-xs font-semibold px-3 py-2 w-full">
                  Save
                </button>
              </div>
            </form>
          ))}
        </div>
      </section>

      <section className="mb-12 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600 mb-4">New creative</h2>
        <form action={createAdSlot} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={label} htmlFor="placement">Placement</label>
            <select id="placement" name="placement" className={input} required>
              {AD_PLACEMENTS.map((p) => (
                <option key={p} value={p}>{PLACEMENT_LABELS[p] ?? p}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="label">Label</label>
            <input id="label" name="label" className={input} placeholder="Advertisement" defaultValue="Advertisement" />
          </div>
          <div className="md:col-span-2">
            <label className={label} htmlFor="image">
              Creative — upload a file (converted to WebP, size detected)
            </label>
            <input
              id="image"
              name="image"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif"
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-900 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white"
            />
            <p className="mt-1 text-xs text-slate-500">
              Or, for a creative the advertiser hosts themselves, supply a URL instead — WordPress
              <code className="mx-1">wp-content</code> links are refused.
            </p>
          </div>
          <div className="md:col-span-2">
            <label className={label} htmlFor="image_url">Image URL (only if not uploading)</label>
            <input id="image_url" name="image_url" className={input} placeholder="https://…/banner.jpg" />
          </div>
          <div className="md:col-span-2">
            <label className={label} htmlFor="href">Destination</label>
            <input id="href" name="href" className={input} placeholder="https://… or /contact" required />
          </div>
          <div className="md:col-span-2">
            <label className={label} htmlFor="alt">Alt text (what the creative says)</label>
            <input id="alt" name="alt" className={input} placeholder="DOA Handbook on Nigerian Competition Law, Volume 1" />
          </div>
          <div className="grid grid-cols-3 gap-3 md:col-span-2">
            <div>
              <label className={label} htmlFor="image_width">Width</label>
              <input id="image_width" name="image_width" type="number" min="1" className={input} placeholder="499" />
            </div>
            <div>
              <label className={label} htmlFor="image_height">Height</label>
              <input id="image_height" name="image_height" type="number" min="1" className={input} placeholder="620" />
            </div>
            <div>
              <label className={label} htmlFor="weight">Weight</label>
              <input id="weight" name="weight" type="number" className={input} placeholder="10" />
            </div>
          </div>
          <div>
            <label className={label} htmlFor="starts_at">Starts</label>
            <input id="starts_at" name="starts_at" type="datetime-local" className={input} />
          </div>
          <div>
            <label className={label} htmlFor="ends_at">Ends</label>
            <input id="ends_at" name="ends_at" type="datetime-local" className={input} />
          </div>
          <div className="md:col-span-2">
            <button type="submit" className="rounded-lg bg-slate-900 text-white text-sm font-semibold px-5 py-2.5">
              Add creative
            </button>
          </div>
        </form>
      </section>

      {grouped.map(({ placement, items }) => (
        <section key={placement} className="mb-10">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600 mb-3">
            {PLACEMENT_LABELS[placement] ?? placement}
            <span className="ml-2 font-normal normal-case text-slate-400">
              {items.filter(isLive).length} live / {items.length}
            </span>
          </h2>

          {items.length === 0 ? (
            <p className="text-sm text-slate-400 border border-dashed border-slate-200 rounded-lg p-4">
              Nothing booked here — the slot renders nothing.
            </p>
          ) : (
            <div className="space-y-3">
              {items.map((ad) => (
                <article key={ad.id} className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col md:flex-row gap-4">
                  <img src={ad.image_url} alt="" className="h-24 w-auto rounded border border-slate-100 object-contain bg-slate-50" />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wide rounded px-1.5 py-0.5 ${
                          isLive(ad) ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {isLive(ad) ? 'Live' : ad.is_active ? 'Scheduled / expired' : 'Paused'}
                      </span>
                      <span className="text-[11px] text-slate-400">weight {ad.weight} · {flightLabel(ad)}</span>
                    </div>
                    <p className="text-sm font-medium text-slate-800 truncate">{ad.alt || ad.label}</p>
                    <p className="text-xs text-slate-500 truncate">{ad.href}</p>

                    <dl className="mt-3 grid grid-cols-3 gap-3 rounded-lg bg-slate-50 border border-slate-100 px-3 py-2 text-center">
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">7d views</dt>
                        <dd className="text-sm font-bold text-slate-800">{(delivery.week.get(ad.id)?.impressions ?? 0).toLocaleString()}</dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">7d clicks</dt>
                        <dd className="text-sm font-bold text-slate-800">{(delivery.week.get(ad.id)?.clicks ?? 0).toLocaleString()}</dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">CTR · 28d</dt>
                        <dd className="text-sm font-bold text-slate-800">{ctr(delivery.month.get(ad.id))}</dd>
                      </div>
                    </dl>

                    <form action={updateAdSlot} className="mt-3 grid grid-cols-2 md:grid-cols-5 gap-2 items-end">
                      <input type="hidden" name="id" value={ad.id} />
                      <div className="col-span-2 md:col-span-2">
                        <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">Image URL</label>
                        <input name="image_url" defaultValue={ad.image_url} className={input} />
                      </div>
                      <div className="col-span-2 md:col-span-2">
                        <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">Destination</label>
                        <input name="href" defaultValue={ad.href} className={input} />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">Weight</label>
                        <input name="weight" type="number" defaultValue={ad.weight} className={input} />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">Alt</label>
                        <input name="alt" defaultValue={ad.alt ?? ''} className={input} />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">W</label>
                        <input name="image_width" type="number" defaultValue={ad.image_width ?? ''} className={input} />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">H</label>
                        <input name="image_height" type="number" defaultValue={ad.image_height ?? ''} className={input} />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">Label</label>
                        <input name="label" defaultValue={ad.label} className={input} />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">Starts</label>
                        <input name="starts_at" type="datetime-local" defaultValue={ad.starts_at ? ad.starts_at.slice(0, 16) : ''} className={input} />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">Ends</label>
                        <input name="ends_at" type="datetime-local" defaultValue={ad.ends_at ? ad.ends_at.slice(0, 16) : ''} className={input} />
                      </div>
                      <div>
                        <button type="submit" className="rounded-lg bg-slate-900 text-white text-xs font-semibold px-3 py-2 w-full">
                          Save
                        </button>
                      </div>
                    </form>

                    <AdCreativeUpload adId={ad.id} defaultAlt={ad.alt} />
                  </div>

                  <div className="flex md:flex-col gap-2">
                    <form action={toggleAdSlot}>
                      <input type="hidden" name="id" value={ad.id} />
                      <input type="hidden" name="next" value={String(!ad.is_active)} />
                      <button type="submit" className="rounded-lg border border-slate-200 text-xs font-semibold px-3 py-2 w-full">
                        {ad.is_active ? 'Pause' : 'Resume'}
                      </button>
                    </form>
                    <form action={deleteAdSlot}>
                      <input type="hidden" name="id" value={ad.id} />
                      <button type="submit" className="rounded-lg border border-red-200 text-red-600 text-xs font-semibold px-3 py-2 w-full">
                        Delete
                      </button>
                    </form>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  )
}
