'use server'

import crypto from 'node:crypto'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'

import {
  checkCreativeSpec,
  categorySlug,
  getAdPlacements,
  honoursCategory,
  isAdPlacement,
  safeDestination,
} from '@/lib/ads'
import { initializeTransaction } from '@/lib/api/paystack'
import { IngestError, ingestImage } from '@/lib/media/ingest'
import { publishObjects } from '@/lib/media/publish'
import { headObject, isConfigured, putObject } from '@/lib/media/r2'
import { createServiceRoleClient } from '@/lib/supabase/server'

async function origin(): Promise<string> {
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'lawyard.org'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https')
  return `${proto}://${host}`
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * An advertiser books a placement and pays for it.
 *
 * Order matters: the creative is validated against the slot's size *before* any
 * money is asked for, the row is written before the payment is initialised (the
 * creative is keyed by its id), and a payment that cannot be opened deletes the
 * row rather than leaving a booking nobody can pay for.
 *
 * The row lands unpaid, pending and inactive; the public policy will not serve
 * it. Approval is what turns it into an ad — and the 30-day flight starts there,
 * so time spent in review is not time the advertiser paid for and lost.
 */
export async function submitAdBooking(formData: FormData) {
  const placement = String(formData.get('placement') ?? '')
  const name = String(formData.get('name') ?? '').trim()
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const href = String(formData.get('href') ?? '').trim()
  const alt = String(formData.get('alt') ?? '').trim()
  const rawCategory = String(formData.get('category') ?? '').trim()
  const file = formData.get('creative')

  if (!isAdPlacement(placement)) redirect('/advertise?error=placement')
  if (formData.get('terms') === null) redirect(`/advertise?error=terms`)
  if (!name || name.length > 120 || !EMAIL.test(email) || email.length > 200) {
    redirect('/advertise?error=details')
  }
  const destination = safeDestination(href)
  if (!destination) redirect('/advertise?error=details')
  if (!(file instanceof File) || file.size === 0) redirect('/advertise?error=creative')
  if (!isConfigured()) redirect('/advertise?error=storage')

  const placements = await getAdPlacements()
  const spec = placements.find((p) => p.placement === placement)
  if (!spec) redirect('/advertise?error=placement')
  if (!spec.is_sellable || !spec.price_ngn) redirect('/advertise?error=unpriced')

  const id = crypto.randomUUID()
  const reference = `ad_${crypto.randomUUID()}`

  try {
    const { manifest, objects } = await ingestImage({
      bytes: Buffer.from(await file.arrayBuffer()),
      declaredType: file.type,
      alt,
      target: { kind: 'ad-creative', adId: id },
    })

    // Refuse the shape before taking money, not after.
    const fit = checkCreativeSpec(manifest.width, manifest.height, spec)
    if (!fit.ok) redirect('/advertise?error=spec')

    await publishObjects(objects, { head: headObject, put: putObject })
    const primary = manifest.variants[0]

    const supabase = createServiceRoleClient()
    const { error } = await supabase.from('ad_slots').insert({
      id,
      placement,
      label: 'Advertisement',
      image_url: primary.url,
      href: destination,
      alt: manifest.alt,
      image_width: primary.width,
      image_height: primary.height,
      weight: 0,
      is_active: false,
      review_status: 'pending',
      category: rawCategory && honoursCategory(placement) ? categorySlug(rawCategory) : null,
      advertiser_name: name,
      advertiser_email: email,
    })
    if (error) {
      console.error('[ads] booking insert failed:', error.message)
      redirect('/advertise?error=payment')
    }

    const base = await origin()
    const payment = await initializeTransaction({
      email,
      amount: spec.price_ngn,
      reference,
      callback_url: `${base}/advertise/callback`,
      metadata: { kind: 'ad-booking', adId: id, placement, reference, priceNgn: spec.price_ngn },
      currency: 'NGN',
    })

    const url = payment?.data?.authorization_url
    if (!payment?.status || !url) {
      // No checkout to send them to: remove the unpaid row so it cannot look
      // like a booking in the admin queue.
      await supabase.from('ad_slots').delete().eq('id', id)
      console.error('[ads] payment init failed:', JSON.stringify(payment).slice(0, 300))
      redirect('/advertise?error=payment')
    }

    redirect(url)
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'digest' in error) throw error
    if (error instanceof IngestError) redirect('/advertise?error=creative')
    console.error('[ads] booking failed:', error)
    redirect('/advertise?error=payment')
  }
}
