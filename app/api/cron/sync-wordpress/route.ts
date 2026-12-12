import { NextRequest, NextResponse } from 'next/server'
import { syncWordPress } from '@/lib/wordpress-sync'

/**
 * Pull newly published WordPress articles into `articles`.
 *
 * WordPress stays the editorial source until the news routes take over, and
 * the site renders from this table — so when this job stops, the public site
 * quietly freezes at the last import. That is not hypothetical: the front page
 * served nothing newer than 4 December 2026 for six days because nothing called
 * this code.
 *
 * Additive and idempotent. A post already present by slug is skipped, and an
 * edited post is never overwritten.
 *
 * Scheduling note: Vercel's Hobby plan allows two cron entries and both are
 * already taken, so this is triggered from `.github/workflows/wordpress-sync.yml`
 * rather than `vercel.json`.
 *
 * The WordPress origin answers `/wp-json` directly even though the Vercel edge
 * denies it, so set `WP_ORIGIN_IP` in the deployment environment to reach it.
 * Without that variable the request goes through `www.lawyard.org` and is
 * refused at the edge.
 */

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const startedAt = Date.now()

  try {
    const result = await syncWordPress({ limit: 300 })
    return NextResponse.json({
      ok: true,
      ...result,
      durationMs: Date.now() - startedAt,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown error'
    console.error('[wordpress sync] failed:', message)
    // 502, not 200: a failed fetch is not an empty window, and the caller must
    // be able to tell the difference.
    return NextResponse.json({ ok: false, error: message }, { status: 502 })
  }
}
