import Link from 'next/link'
import { headers } from 'next/headers'

import { AD_PLACEMENT_SPECS, isAdPlacement } from '@/lib/ads'
import { verifyTransaction } from '@/lib/api/paystack'
import { sendAdBookingReceipt } from '@/lib/api/email'
import { createServiceRoleClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Ad booking — Lawyard' }

const REFERENCE = /^ad_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-16 md:py-24">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-accent">Advertising</p>
      <h1 className="mt-2 font-serif text-3xl font-bold text-foreground">{title}</h1>
      <div className="mt-6 space-y-4 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </main>
  )
}

export default async function AdCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string | string[] }>
}) {
  let { reference } = await searchParams
  if (Array.isArray(reference)) reference = reference[0]

  if (!reference || !REFERENCE.test(reference)) {
    return (
      <Shell title="We could not match that payment">
        <p>The reference on the link is not one of ours. If you were charged, send the Paystack receipt to contact@lawyard.org and we will trace it.</p>
        <Link href="/advertise" className="font-semibold text-accent underline">
          Back to advertising
        </Link>
      </Shell>
    )
  }

  const verify = await verifyTransaction(reference)
  const data = verify?.data

  if (!verify?.status || data?.status !== 'success') {
    return (
      <Shell title="That payment is not confirmed yet">
        <p>
          Paystack reports this booking as <strong>{data?.status ?? 'unknown'}</strong>. Nothing has been
          booked. If your bank shows a debit, wait a minute and refresh; otherwise write to
          contact@lawyard.org with the reference below.
        </p>
        <p className="font-mono text-xs text-foreground">{reference}</p>
      </Shell>
    )
  }

  const metadata = (data.metadata ?? {}) as { adId?: string; placement?: string; priceNgn?: number }
  const amount = Math.round((data.amount ?? 0) / 100)
  const expected = Number(metadata.priceNgn ?? 0)

  if (!metadata.adId) {
    return (
      <Shell title="Payment received, booking unclear">
        <p>
          We were paid but cannot match the booking to a creative. Write to contact@lawyard.org with the
          reference below — it will be resolved by hand.
        </p>
        <p className="font-mono text-xs text-foreground">{reference}</p>
      </Shell>
    )
  }

  if (expected > 0 && amount < expected) {
    return (
      <Shell title="The amount does not match the placement">
        <p>
          The placement costs ₦{expected.toLocaleString()} and the payment was ₦{amount.toLocaleString()}.
          Nothing is live. Write to contact@lawyard.org with the reference below and we will either refund
          or take the difference.
        </p>
        <p className="font-mono text-xs text-foreground">{reference}</p>
      </Shell>
    )
  }

  const supabase = createServiceRoleClient()
  const { data: ad, error } = await supabase
    .from('ad_slots')
    .select('id, placement, advertiser_name, advertiser_email, price_paid_ngn, payment_reference')
    .eq('id', metadata.adId)
    .maybeSingle()

  if (error || !ad) {
    return (
      <Shell title="Payment received, booking not found">
        <p>
          The creative behind this payment is missing. Write to contact@lawyard.org with the reference below
          and it will be rebuilt from the receipt.
        </p>
        <p className="font-mono text-xs text-foreground">{reference}</p>
      </Shell>
    )
  }

  const firstConfirmation = !ad.payment_reference
  if (firstConfirmation) {
    const { error: updateError } = await supabase
      .from('ad_slots')
      .update({
        payment_reference: reference,
        price_paid_ngn: amount,
        paid_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', ad.id)
      .is('payment_reference', null)

    if (updateError) {
      console.error('[ads] could not record payment:', updateError.message)
    }
  }

  if (firstConfirmation && ad.advertiser_email) {
    const placement = isAdPlacement(ad.placement) ? AD_PLACEMENT_SPECS[ad.placement] : null
    const h = await headers()
    const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'www.lawyard.org'
    const proto =
      h.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https')
    const reportUrl = `${proto}://${host}/advertise/report/${reference}`
    await sendAdBookingReceipt({
      email: ad.advertiser_email,
      name: ad.advertiser_name ?? 'there',
      reference,
      amount,
      placementLabel: placement?.label ?? ad.placement,
      size: placement ? `${placement.width} × ${placement.height} px` : '',
      reportUrl,
    }).catch((err) => console.error('[ads] receipt email failed:', err))
  }

  const placement = isAdPlacement(ad.placement) ? AD_PLACEMENT_SPECS[ad.placement] : null

  return (
    <Shell title={firstConfirmation ? 'Paid — now in review' : 'This booking is already paid'}>
      <p>
        {placement?.label ?? ad.placement}
        {placement ? `, ${placement.width} × ${placement.height} px` : ''} — ₦{amount.toLocaleString()}.
      </p>
      <p>
        We review every creative before it runs. Once it is approved, the 30-day flight starts that day, so
        the review time does not come out of your booking.
      </p>
      <p>
        Your receipt, with a private report link, is on its way to {ad.advertiser_email ?? 'your email'}.
      </p>
      <p className="font-mono text-xs text-foreground">{reference}</p>
      <Link href={`/advertise/report/${reference}`} className="inline-block font-semibold text-accent underline">
        Open the delivery report
      </Link>
    </Shell>
  )
}
