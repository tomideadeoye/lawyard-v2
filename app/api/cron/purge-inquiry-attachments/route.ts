import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { reportQuery } from '@/lib/supabase/report'
import { BUCKET } from '@/lib/directory/attachments'

/**
 * Keep the attachment bucket from becoming a dumping ground.
 *
 * Two kinds of rubbish accumulate:
 *
 *   1. Uploads that never became a message. The browser gets a signed URL, and
 *      then the person closes the tab. Nothing references the object, so it sits
 *      in a private bucket forever.
 *   2. Attachments on threads that went quiet long ago. A tenancy draft is a
 *      record while the matter is live; kept for years it is a liability.
 *
 * The first is deleted after a day; the second after a year of silence. Both are
 * counted and reported so a spike is visible.
 */

export const dynamic = 'force-dynamic'

const ORPHAN_AGE_HOURS = 24
const THREAD_RETENTION_DAYS = 365
const MAX_OBJECTS_PER_RUN = 500

async function listAll(prefix: string) {
  const admin = createServiceRoleClient()
  const { data, error } = await admin.storage.from(BUCKET).list(prefix, { limit: 100 })
  if (error) {
    console.error('[inquiry attachments purge] list failed:', prefix, error.message)
    return []
  }
  return data ?? []
}

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const admin = createServiceRoleClient()
  const now = Date.now()

  // ---------------------------------------------------------------------------
  // Expired threads
  // ---------------------------------------------------------------------------
  const cutoff = new Date(now - THREAD_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString()

  const staleThreadsResult = await admin
    .from('chamber_inquiries')
    .select('id, last_activity_at')
    .lt('last_activity_at', cutoff)
    .limit(200)
  reportQuery('inquiry attachments purge: stale threads', staleThreadsResult.error)
  const staleThreads = staleThreadsResult.data

  let expiredFiles = 0
  if (staleThreads && staleThreads.length > 0) {
    const threadIds = staleThreads.map((thread) => thread.id)
    const expiredResult = await admin
      .from('chamber_inquiry_attachments')
      .select('id, storage_path')
      .in('inquiry_id', threadIds)
    reportQuery('inquiry attachments purge: expired rows', expiredResult.error)
    const expiredRows = expiredResult.data

    if (expiredRows && expiredRows.length > 0) {
      const paths = expiredRows.map((row) => row.storage_path)
      const removeResult = await admin.storage.from(BUCKET).remove(paths)
      if (reportQuery('inquiry attachments purge: remove expired', removeResult.error)) {
        // leave the rows; the next run retries
      } else {
        await admin
          .from('chamber_inquiry_attachments')
          .delete()
          .in('id', expiredRows.map((row) => row.id))
        expiredFiles = paths.length
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Uploads that never became a message
  // ---------------------------------------------------------------------------
  const knownResult = await admin
    .from('chamber_inquiry_attachments')
    .select('storage_path')
    .limit(5000)
  reportQuery('inquiry attachments purge: known rows', knownResult.error)
  const referenced = new Set((knownResult.data ?? []).map((row) => row.storage_path))

  const orphanPaths: string[] = []
  let inspected = 0

  // The key carries the side since firm replies arrived: client/… and firm/…
  // Walking only the old inbox/ prefix would leave every orphan in place.
  outer: for (const side of ['client', 'firm'] as const) {
    for (const chamberFolder of await listAll(side)) {
      if (!chamberFolder.name) continue
      for (const batchFolder of await listAll(`${side}/${chamberFolder.name}`)) {
        if (!batchFolder.name) continue
        for (const object of await listAll(`${side}/${chamberFolder.name}/${batchFolder.name}`)) {
          if (!object.name) continue
          inspected += 1
          if (inspected > MAX_OBJECTS_PER_RUN) break outer

          const path = `${side}/${chamberFolder.name}/${batchFolder.name}/${object.name}`
          if (referenced.has(path)) continue

          const uploadedAt = new Date(object.created_at ?? object.updated_at ?? 0).getTime()
          if (!uploadedAt || now - uploadedAt > ORPHAN_AGE_HOURS * 60 * 60 * 1000) {
            orphanPaths.push(path)
          }
        }
      }
    }
  }

  if (orphanPaths.length > 0) {
    const orphanResult = await admin.storage.from(BUCKET).remove(orphanPaths)
    if (reportQuery('inquiry attachments purge: remove orphans', orphanResult.error)) {
      // nothing else to do; next run tries again
    } else {
      console.log(`[inquiry attachments purge] removed ${orphanPaths.length} orphan uploads`)
    }
  }

  // Rate-limit windows are only interesting for the hour they cover. Two days
  // is generous and keeps the table from growing without bound.
  const rateCleanup = await admin
    .from('rate_limit_hits')
    .delete()
    .lt('window_start', new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString())
  // A missing table (migration not yet applied) is not an error worth raising.
  if (rateCleanup.error && rateCleanup.error.code !== '42P01') {
    reportQuery('inquiry attachments purge: rate limit rows', rateCleanup.error)
  }

  return NextResponse.json({
    ok: true,
    expired_thread_files: expiredFiles,
    orphan_uploads: orphanPaths.length,
    inspected,
  })
}
