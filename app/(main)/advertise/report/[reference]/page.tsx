import { notFound } from 'next/navigation'

import { AD_PLACEMENT_SPECS, ctr, isAdLive, isAdPlacement, summariseAdEvents } from '@/lib/ads'
import { formatNGN } from '@/lib/currency'
import { createServiceRoleClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Ad delivery — Lawyard', robots: { index: false, follow: false } }

const REFERENCE = /^ad_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function fmtDate(value: string | null) {
  if (!value) return '—'
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

/**
 * The advertiser's view of what they bought.
 *
 * The reference is the credential: a UUID generated at checkout, sent only to
 * the buyer's email, and never listed anywhere. No login, no token table — the
 * link is the key, so it is marked noindex and says so on the page.
 */
export default async function AdReportPage({
  params,
}: {
  params: Promise<{ reference: string }>
}) {
  const { reference } = await params
  if (!REFERENCE.test(reference)) notFound()

  const supabase = createServiceRoleClient()
  const { data: ad } = await supabase
    .from('ad_slots')
    .select('*')
    .eq('payment_reference', reference)
    .maybeSingle()

  if (!ad) notFound()

  const { data: events } = await supabase
    .from('ad_events')
    .select('ad_id, day, kind, count')
    .eq('ad_id', ad.id)
    .order('day', { ascending: true })

  const rows = (events ?? []) as { ad_id: string; day: string; kind: string; count: number }[]
  const totals = summariseAdEvents(rows).get(ad.id)
  const imp = totals?.impressions ?? 0
  const clicks = totals?.clicks ?? 0

  const placementName = String(ad.placement)
  const placement = isAdPlacement(placementName) ? AD_PLACEMENT_SPECS[placementName] : null
  const live = ad.review_status === 'approved' && isAdLive(ad)
  const status =
    ad.review_status === 'rejected'
      ? 'Rejected — refund due'
      : ad.review_status === 'pending'
        ? 'In review'
        : live
          ? 'Live'
          : 'Flight ended or paused'

  const byDay = new Map<string, { impressions: number; clicks: number }>()
  for (const row of rows) {
    const entry = byDay.get(row.day) ?? { impressions: 0, clicks: 0 }
    if (row.kind === 'impression') entry.impressions += row.count
    else if (row.kind === 'click') entry.clicks += row.count
    byDay.set(row.day, entry)
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-14 md:py-20">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-accent">Ad delivery report</p>
      <h1 className="mt-2 font-serif text-3xl font-bold text-foreground">{placement?.label ?? ad.placement}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {placement ? `${placement.width} × ${placement.height} px · ` : ''}
        {formatNGN(ad.price_paid_ngn ?? 0)} · {status}
      </p>

      <dl className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { k: 'Impressions', v: imp.toLocaleString() },
          { k: 'Clicks', v: clicks.toLocaleString() },
          { k: 'Click-through', v: ctr(totals) },
          { k: 'Paid', v: formatNGN(ad.price_paid_ngn ?? 0) },
        ].map((item) => (
          <div key={item.k} className="rounded-xl border border-border bg-card p-4">
            <dt className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{item.k}</dt>
            <dd className="mt-1 font-serif text-xl font-bold text-foreground">{item.v}</dd>
          </div>
        ))}
      </dl>

      <dl className="mt-6 grid grid-cols-1 gap-3 text-sm md:grid-cols-2">
        <div className="flex justify-between border-b border-border/60 py-2">
          <dt className="text-muted-foreground">Flight</dt>
          <dd className="font-medium text-foreground">
            {fmtDate(ad.starts_at)} → {fmtDate(ad.ends_at)}
          </dd>
        </div>
        <div className="flex justify-between border-b border-border/60 py-2">
          <dt className="text-muted-foreground">Reference</dt>
          <dd className="font-mono text-xs text-foreground">{reference}</dd>
        </div>
        <div className="flex justify-between border-b border-border/60 py-2">
          <dt className="text-muted-foreground">Paid on</dt>
          <dd className="font-medium text-foreground">{fmtDate(ad.paid_at)}</dd>
        </div>
        <div className="flex justify-between border-b border-border/60 py-2">
          <dt className="text-muted-foreground">Section</dt>
          <dd className="font-medium text-foreground">{ad.category ?? 'All pages'}</dd>
        </div>
      </dl>

      <section className="mt-10">
        <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Day by day</h2>
        {byDay.size === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
            No impressions recorded yet. Counting starts when the creative is approved and served.
          </p>
        ) : (
          <table className="mt-3 w-full text-left text-sm">
            <thead className="text-[10px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="py-2 font-semibold">Day</th>
                <th className="py-2 text-right font-semibold">Impressions</th>
                <th className="py-2 text-right font-semibold">Clicks</th>
              </tr>
            </thead>
            <tbody>
              {[...byDay.entries()].map(([day, v]) => (
                <tr key={day} className="border-t border-border/60">
                  <td className="py-2 text-foreground">{fmtDate(day)}</td>
                  <td className="py-2 text-right text-foreground">{v.impressions.toLocaleString()}</td>
                  <td className="py-2 text-right text-foreground">{v.clicks.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className="mt-10 text-xs leading-relaxed text-muted-foreground">
        Impressions are counted once per creative per reader session, so they understate total views and the
        click-through rate reads high. Clicks are counted server-side on the way out and cannot be lost to a
        blocked script. Keep this link private — it is the only key to these numbers.
      </p>
    </main>
  )
}
