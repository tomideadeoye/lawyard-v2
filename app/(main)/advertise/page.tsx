import Link from 'next/link'
import { AD_SECTIONS, getAdPlacements } from '@/lib/ads'
import { formatNGN } from '@/lib/currency'
import { submitAdBooking } from './actions'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Advertise on Lawyard',
  description: 'Book a banner on Lawyard. Pick a placement, upload a creative at the right size, and pay online.',
}

const ERRORS: Record<string, string> = {
  placement: 'That placement is not on sale. Pick one from the list.',
  unpriced: 'That placement has no price set yet, so it cannot be bought online.',
  details: 'Enter your name, a valid email and a destination link.',
  terms: 'Please accept the booking terms.',
  creative: 'Upload a JPEG, PNG, WebP or AVIF image under 10MB.',
  spec: 'The creative does not fit the slot. Check the size in the table and upload it again.',
  storage: 'Uploads are unavailable right now. Email us and we will book it by hand.',
  payment: 'The payment page could not be opened. Nothing was charged — try again, or email us.',
}

export default async function AdvertisePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { error } = await searchParams
  const placements = await getAdPlacements()
  const sellable = placements.filter((p) => p.is_sellable && p.price_ngn)

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-14 md:py-20">
      <header className="max-w-2xl">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-accent">Advertise</p>
        <h1 className="mt-2 font-serif text-3xl font-bold text-foreground md:text-4xl">
          Put your firm in front of people reading the law
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground md:text-base">
          Lawyard publishes legal news, analysis and judgements, and runs a directory of verified lawyers
          and firms. Banners run on the front page and in articles. Every banner is a fixed size, priced per
          placement, and reviewed before it goes live.
        </p>
      </header>

      {error ? (
        <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {ERRORS[error] ?? 'That did not work. Try again, or email us.'}
        </div>
      ) : null}

      <section className="mt-10 overflow-hidden rounded-xl border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-semibold">Placement</th>
              <th className="px-4 py-3 font-semibold">Creative size</th>
              <th className="px-4 py-3 font-semibold">30 days</th>
            </tr>
          </thead>
          <tbody>
            {placements.map((p) => (
              <tr key={p.placement} className="border-t border-border/60">
                <td className="px-4 py-3 font-medium text-foreground">{p.label}</td>
                <td className="px-4 py-3 text-muted-foreground">
                  {p.width} × {p.height} px
                </td>
                <td className="px-4 py-3 text-foreground">
                  {p.price_ngn ? formatNGN(p.price_ngn) : <span className="text-muted-foreground">On request</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {sellable.length === 0 ? (
        <section className="mt-8 rounded-xl border border-dashed border-border bg-muted/20 p-6 text-sm text-muted-foreground">
          <p className="font-semibold text-foreground">Online booking opens shortly.</p>
          <p className="mt-2">
            The placements and their sizes are fixed; the prices are being set. To book now, write to{' '}
            <a className="font-semibold text-accent underline" href="mailto:contact@lawyard.org">
              contact@lawyard.org
            </a>{' '}
            and we will reserve the slot by hand.
          </p>
        </section>
      ) : (
        <section className="mt-10 rounded-xl border border-border bg-card p-5 md:p-7">
          <h2 className="font-serif text-xl font-bold text-foreground">Book a placement</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pay online, then we review the creative. A 30-day flight starts the day it is approved, so a
            review delay never costs you days.
          </p>

          <form action={submitAdBooking} className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className={label} htmlFor="placement">
                Placement
              </label>
              <select id="placement" name="placement" className={field} required>
                {sellable.map((p) => (
                  <option key={p.placement} value={p.placement}>
                    {p.label} — {p.width}×{p.height} — {formatNGN(p.price_ngn)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={label} htmlFor="name">
                Your name
              </label>
              <input id="name" name="name" className={field} required maxLength={120} />
            </div>

            <div>
              <label className={label} htmlFor="email">
                Email for the receipt
              </label>
              <input id="email" name="email" type="email" className={field} required maxLength={200} />
            </div>

            <div className="md:col-span-2">
              <label className={label} htmlFor="href">
                Destination link (where the banner clicks through to)
              </label>
              <input id="href" name="href" className={field} placeholder="https://yourfirm.com/offer" required maxLength={500} />
            </div>

            <div className="md:col-span-2">
              <label className={label} htmlFor="category">
                Show only in one section (article placements only)
              </label>
              <select id="category" name="category" className={field} defaultValue="">
                <option value="">Every page the placement appears on</option>
                {AD_SECTIONS.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-muted-foreground">
                The header and front-page slots run on every page, so a section has no effect there and is
                ignored for them.
              </p>
            </div>

            <div className="md:col-span-2">
              <label className={label} htmlFor="creative">
                Creative — the exact size for the placement
              </label>
              <input
                id="creative"
                name="creative"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/avif"
                required
                className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-foreground file:px-4 file:py-2 file:text-sm file:font-semibold file:text-background"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                JPG, PNG, WebP or AVIF, up to 10MB. We convert it to a web image and strip the metadata.
                A different shape is refused before you pay.
              </p>
            </div>

            <div className="md:col-span-2">
              <label className={label} htmlFor="alt">
                Alt text — what the banner says, for screen readers
              </label>
              <input id="alt" name="alt" className={field} required maxLength={300} />
            </div>

            <label className="md:col-span-2 flex items-start gap-2 text-xs text-muted-foreground">
              <input type="checkbox" name="terms" required className="mt-0.5" />
              <span>
                I confirm I have the right to use this creative and destination, and that the ad is for a
                lawful service. Lawyard may reject a creative and refund it in full.
              </span>
            </label>

            <div className="md:col-span-2">
              <button
                type="submit"
                className="rounded-lg bg-foreground px-6 py-3 text-sm font-bold uppercase tracking-wide text-background hover:opacity-90"
              >
                Continue to payment
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="mt-10 grid grid-cols-1 gap-6 text-sm text-muted-foreground md:grid-cols-3">
        <div>
          <h3 className="font-semibold text-foreground">Reviewed, not automatic</h3>
          <p className="mt-1">
            Every creative is looked at before it runs. A law publication cannot carry an ad it has not
            seen.
          </p>
        </div>
        <div>
          <h3 className="font-semibold text-foreground">Counted on our server</h3>
          <p className="mt-1">
            Impressions and clicks are counted server-side. Your receipt carries a private report link for
            the flight.
          </p>
        </div>
        <div>
          <h3 className="font-semibold text-foreground">Questions</h3>
          <p className="mt-1">
            <Link href="/contact" className="font-semibold text-accent underline">
              Talk to us
            </Link>{' '}
            about a section takeover, a newsletter slot or a longer flight.
          </p>
        </div>
      </section>
    </main>
  )
}

const label = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground'
const field =
  'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-accent'
