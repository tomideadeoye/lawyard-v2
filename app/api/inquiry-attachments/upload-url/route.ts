import { NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { reportQuery } from '@/lib/supabase/report'
import { BUCKET, ATTACHMENT_LIMITS, buildStoragePath, checkAttachments, type IncomingFile } from '@/lib/directory/attachments'

/**
 * Mint signed upload URLs for a guest sending attachments to a firm.
 *
 * The files cannot go through a server action: Vercel caps the request body at
 * 4.5MB and the per-file limit here is 5MB, so a scanned agreement would fail
 * at the edge before any of our code ran. Instead the browser uploads straight
 * to a private bucket with a URL we mint for one exact path, and the message
 * submit later verifies the object exists before it is referenced.
 *
 * What the caller gets is narrow on purpose: five paths inside
 * inbox/<chamber>/<batch>/, each expiring, each writable once. The bucket is
 * private and there is no storage policy for anon, so the signed URL is the only
 * way in.
 */

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const UPLOAD_TTL_SECONDS = 60 * 60

interface Body {
  chamberId?: string
  files?: IncomingFile[]
}

export async function POST(request: Request) {
  let body: Body
  try {
    body = (await request.json()) as Body
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const chamberId = (body.chamberId ?? '').trim()
  if (!UUID.test(chamberId)) {
    return NextResponse.json({ error: 'Unknown firm.' }, { status: 400 })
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

  const admin = createServiceRoleClient()

  // A listing must exist before anyone may put a file in its folder, even a
  // draft no one can see yet.
  const { data: chamber, error: chamberError } = await admin
    .from('chambers')
    .select('id')
    .eq('id', chamberId)
    .maybeSingle()
  if (reportQuery('inquiry attachments: chamber lookup', chamberError, { chamberId })) {
    return NextResponse.json({ error: 'Could not prepare the upload.' }, { status: 500 })
  }
  if (!chamber) return NextResponse.json({ error: 'Unknown firm.' }, { status: 404 })

  const batchId = crypto.randomUUID()
  const uploads: { path: string; token: string }[] = []

  for (const [index, file] of files.entries()) {
    const path = buildStoragePath(chamberId, batchId, index, file.name)
    const { data, error } = await admin.storage
      .from(BUCKET)
      .createSignedUploadUrl(path)

    if (error || !data?.token) {
      console.error('[inquiry attachments] could not sign upload:', error?.message)
      return NextResponse.json({ error: 'Could not prepare the upload.' }, { status: 500 })
    }

    uploads.push({ path: data.path ?? path, token: data.token })
  }

  return NextResponse.json({
    batchId,
    expiresIn: UPLOAD_TTL_SECONDS,
    uploads,
  })
}
