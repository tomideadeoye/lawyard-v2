import { NextResponse } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { reportQuery } from '@/lib/supabase/report'
import { BUCKET } from '@/lib/directory/attachments'

/**
 * Download one inquiry attachment.
 *
 * Two ways in, and no third:
 *   * the firm — a signed-in owner or admin of the chamber the inquiry belongs to;
 *   * the client — the token from their emailed thread link, which is already
 *     sitting in the page URL they are reading.
 *
 * The bytes live in a private bucket, so this hands back a URL that expires in
 * two minutes. A copied link stops working; a guessed id is refused before any
 * lookup of the file.
 */

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const LINK_TTL_SECONDS = 120

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  if (!UUID.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const token = new URL(request.url).searchParams.get('t') ?? ''
  const admin = createServiceRoleClient()

  const { data: attachment, error: attachmentError } = await admin
    .from('chamber_inquiry_attachments')
    .select('id, inquiry_id, file_name, storage_path, chamber_inquiries(chamber_id, access_token)')
    .eq('id', id)
    .maybeSingle()

  if (reportQuery('inquiry attachments: load', attachmentError, { id })) {
    return NextResponse.json({ error: 'Could not prepare the download' }, { status: 500 })
  }
  if (!attachment) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const inquiry = Array.isArray(attachment.chamber_inquiries)
    ? attachment.chamber_inquiries[0]
    : attachment.chamber_inquiries

  if (!inquiry) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  let allowed = Boolean(token && inquiry.access_token && token === inquiry.access_token)

  if (!allowed) {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (user) {
      const { data: owned, error: ownedError } = await supabase
        .from('chambers')
        .select('id')
        .eq('id', inquiry.chamber_id)
        .eq('user_id', user.id)
        .maybeSingle()
      reportQuery('inquiry attachments: chamber owner', ownedError, { chamberId: inquiry.chamber_id })

      if (owned) {
        allowed = true
      } else {
        const { data: adminRow, error: adminError } = await supabase
          .from('chamber_admins')
          .select('chamber_id')
          .eq('chamber_id', inquiry.chamber_id)
          .eq('user_id', user.id)
          .maybeSingle()
        reportQuery('inquiry attachments: chamber admin', adminError, { chamberId: inquiry.chamber_id })
        allowed = Boolean(adminRow)
      }
    }
  }

  if (!allowed) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { data: signed, error } = await admin.storage
    .from(BUCKET)
    .createSignedUrl(attachment.storage_path, LINK_TTL_SECONDS, {
      download: attachment.file_name,
    })

  if (error || !signed?.signedUrl) {
    console.error('[inquiry attachments] signing failed:', error?.message)
    return NextResponse.json({ error: 'Could not prepare the download' }, { status: 500 })
  }

  const response = NextResponse.redirect(signed.signedUrl)
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  return response
}
