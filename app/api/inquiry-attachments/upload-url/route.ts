import { NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { reportQuery } from '@/lib/supabase/report'
import { authoriseFirmInquiry } from '@/lib/directory/inquiry-server'
import { clientIp, withinLimit } from '@/lib/directory/rate-limit'
import {
  BUCKET,
  ATTACHMENT_LIMITS,
  buildStoragePath,
  checkAttachments,
  type IncomingFile,
} from '@/lib/directory/attachments'

/**
 * Mint signed upload URLs for an inquiry attachment.
 *
 * The files cannot go through a server action: Vercel caps the request body at
 * 4.5MB and the per-file limit here is 5MB, so a scanned agreement would fail
 * at the edge before any of our code ran. Instead the browser uploads straight
 * to a private bucket with a URL we mint for one exact path, and the message
 * submit later verifies the object exists, is the right size, and is not a
 * weaponised document.
 *
 * Two callers, two ways in:
 *   * a guest sending the first message — the chamber id must exist;
 *   * a firm replying — the signed-in caller must own or administer the chamber
 *     the inquiry belongs to.
 *
 * What comes back is narrow on purpose: up to five paths under
 * <side>/<chamber>/<batch>/, each expiring, each writable once. The bucket is
 * private and has no storage policy for anon, so the signed URL is the only way
 * in.
 */

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface Body {
  chamberId?: string
  inquiryId?: string
  side?: 'client' | 'firm'
  files?: IncomingFile[]
}

export async function POST(request: Request) {
  let body: Body
  try {
    body = (await request.json()) as Body
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const files = Array.isArray(body.files) ? body.files : []
  if (files.length === 0) return NextResponse.json({ error: 'No files to upload.' }, { status: 400 })
  if (files.length > ATTACHMENT_LIMITS.maxFiles) {
    return NextResponse.json(
      { error: `You can attach up to ${ATTACHMENT_LIMITS.maxFiles} files.` },
      { status: 400 }
    )
  }

  const check = checkAttachments(files)
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 })

  const side = body.side === 'firm' ? 'firm' : 'client'
  let chamberId = (body.chamberId ?? '').trim()

  if (side === 'firm') {
    const inquiryId = (body.inquiryId ?? '').trim()
    if (!UUID.test(inquiryId)) return NextResponse.json({ error: 'Unknown enquiry.' }, { status: 400 })

    const authorised = await authoriseFirmInquiry(inquiryId)
    if (!authorised) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    chamberId = authorised.chamber.id
  } else {
    if (!UUID.test(chamberId)) return NextResponse.json({ error: 'Unknown firm.' }, { status: 400 })

    const admin = createServiceRoleClient()
    const { data: chamber, error: chamberError } = await admin
      .from('chambers')
      .select('id')
      .eq('id', chamberId)
      .maybeSingle()
    if (reportQuery('inquiry attachments: chamber lookup', chamberError, { chamberId })) {
      return NextResponse.json({ error: 'Could not prepare the upload.' }, { status: 500 })
    }
    if (!chamber) return NextResponse.json({ error: 'Unknown firm.' }, { status: 404 })
  }

  const admin = createServiceRoleClient()

  // The bucket is created by a migration, which may land after this deploy.
  // Say so plainly instead of failing at the last step with a generic error.
  const bucket = await admin.storage.getBucket(BUCKET)
  if (bucket.error) {
    return NextResponse.json({ error: 'Attachments are not available yet.' }, { status: 503 })
  }

  // A guest can ask for this without an account, so there is a ceiling: per
  // connection and per firm. Twenty batches an hour is far more than a person
  // sends and far less than a loop needs to fill the bucket. If the limiter
  // itself is unavailable, the upload proceeds — the inspection at submit is
  // the real gate, and a broken counter must not stop a client with a document.
  const ip = clientIp(request)
  if (ip && !(await withinLimit(admin, `upload:ip:${ip}`, 3600, 20))) {
    return NextResponse.json(
      { error: 'Too many uploads from this connection. Please try again in an hour.' },
      { status: 429 }
    )
  }
  if (!(await withinLimit(admin, `upload:chamber:${chamberId}`, 3600, 60))) {
    return NextResponse.json(
      { error: 'This firm is receiving an unusual number of files. Please try again later.' },
      { status: 429 }
    )
  }

  const batchId = crypto.randomUUID()
  const uploads: { path: string; token: string }[] = []

  for (const [index, file] of files.entries()) {
    const path = buildStoragePath(side, chamberId, batchId, index, file.name)
    const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path)

    if (error || !data?.token) {
      console.error('[inquiry attachments] could not sign upload:', error?.message)
      return NextResponse.json({ error: 'Could not prepare the upload.' }, { status: 500 })
    }

    uploads.push({ path: data.path ?? path, token: data.token })
  }

  return NextResponse.json({ batchId, uploads })
}
