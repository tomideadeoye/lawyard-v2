import { NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { BUCKET } from '@/lib/directory/attachments'

/**
 * Is the attachment feature actually usable in this environment?
 *
 * The code and the migration ship separately: a branch preview, a fresh
 * project, or production ahead of `supabase db push` can all have the UI
 * without the table or the bucket. Advertising an attach button that always
 * fails is worse than not offering it, so the forms ask first.
 *
 * Cheap on purpose: one bucket lookup, one head request. No file is touched.
 */

export const dynamic = 'force-dynamic'

export async function GET() {
  const admin = createServiceRoleClient()

  const bucket = await admin.storage.getBucket(BUCKET)
  if (bucket.error) {
    return NextResponse.json({ available: false, reason: 'storage' })
  }

  const table = await admin
    .from('chamber_inquiry_attachments')
    .select('id', { count: 'exact', head: true })
    .limit(1)

  if (table.error) {
    return NextResponse.json({ available: false, reason: 'schema' })
  }

  return NextResponse.json({ available: true })
}
