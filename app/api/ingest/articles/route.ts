import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { createServiceRoleClient } from '@/lib/supabase/server'
import {
  normaliseIngestBody,
  type NormalisedArticle,
} from '@/lib/articles/ingest'
import { reportQuery } from '@/lib/supabase/report'

/**
 * POST /api/ingest/articles — the app's own publishing endpoint.
 *
 * Until now the only way to publish was to send the article to WordPress and
 * then mark the local row published, which meant the old site owned the write
 * path and cutover would break approval. This endpoint makes the app the system
 * of record: the editorial automation (or our own Slack approval) posts here,
 * and WordPress is a mirror at most.
 *
 * Contract, auth and token creation: `docs/OPERATIONS.md` → "Article ingest".
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_BODY_BYTES = 1_000_000
const RATE_LIMIT = 120
const RATE_WINDOW_MS = 60_000
const NEWS_SITE_URL = (process.env.NEWS_SITE_URL || 'https://preview.lawyard.org').replace(/\/$/, '')

const buckets = new Map<string, { count: number; resetAt: number }>()

function rateLimited(tokenId: string): boolean {
  const now = Date.now()
  const bucket = buckets.get(tokenId)
  if (!bucket || now > bucket.resetAt) {
    buckets.set(tokenId, { count: 1, resetAt: now + RATE_WINDOW_MS })
    return false
  }
  bucket.count += 1
  return bucket.count > RATE_LIMIT
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

function fail(status: number, error: string, message: string, details?: unknown) {
  return NextResponse.json(
    { ok: false, error, message, ...(details ? { details } : {}) },
    { status }
  )
}

export async function POST(request: NextRequest) {
  const supabase = createServiceRoleClient()

  const header = request.headers.get('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token) {
    return fail(401, 'unauthorized', 'Send a Bearer token. Ask for one; do not reuse a service-role key.')
  }

  const { data: tokenRow, error: tokenError } = await supabase
    .from('article_ingest_tokens')
    .select('id, scopes, revoked_at')
    .eq('token_hash', hashToken(token))
    .maybeSingle()

  if (tokenError) {
    reportQuery('ingest:token', tokenError)
    await logFailure(supabase, 'Token lookup failed', 500)
    return fail(500, 'server_error', 'Could not verify the token.')
  }

  if (!tokenRow || tokenRow.revoked_at) {
    return fail(401, 'unauthorized', 'This token is unknown or revoked.')
  }

  if (!Array.isArray(tokenRow.scopes) || !tokenRow.scopes.includes('articles:write')) {
    return fail(403, 'forbidden', 'This token cannot create articles.')
  }

  if (rateLimited(tokenRow.id)) {
    return NextResponse.json(
      { ok: false, error: 'rate_limited', message: `At most ${RATE_LIMIT} requests a minute.` },
      { status: 429, headers: { 'Retry-After': '60' } }
    )
  }

  const declaredLength = Number(request.headers.get('content-length') || 0)
  if (declaredLength > MAX_BODY_BYTES) {
    return fail(413, 'too_large', 'The payload exceeds 1 MB.')
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fail(400, 'invalid_json', 'The body must be JSON.')
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return fail(400, 'invalid_body', 'The body must be a single JSON object.')
  }

  const parsed = normaliseIngestBody(body as Record<string, unknown>)
  if (!parsed.article) {
    return fail(422, 'validation_failed', 'Fix the fields below and retry.', parsed.errors)
  }

  const article = parsed.article
  const authorId = await resolveAuthorId(supabase, article.authorId)
  if (!authorId) {
    await logFailure(supabase, 'No author profile available for ingest', 500)
    return fail(500, 'server_error', 'No author profile is available for ingested articles.')
  }

  const existing = await findByIngestKey(supabase, article)
  if (existing.error) {
    await logFailure(supabase, existing.error, 500)
    return fail(500, 'server_error', 'Could not check for an existing article.')
  }

  const now = new Date().toISOString()

  if (existing.row) {
    const { error } = await supabase
      .from('articles')
      .update({
        title: article.title,
        content: article.content,
        excerpt: article.excerpt,
        featured_image: article.featuredImage,
        category: [article.category],
        status: article.status,
        scheduled_date: article.scheduledAt,
        updated_at: now,
      })
      .eq('id', existing.row.id)

    if (error) {
      reportQuery('ingest:update', error)
      await logFailure(supabase, error.message, 500)
      return fail(500, 'server_error', 'Could not update the article.')
    }

    return NextResponse.json({
      ok: true,
      created: false,
      id: existing.row.id,
      slug: existing.row.slug,
      status: article.status,
      url: `${NEWS_SITE_URL}/insights/${existing.row.slug}`,
      message: 'Updated the existing article for this source.',
    })
  }

  const slugOwner = await supabase
    .from('articles')
    .select('id')
    .eq('slug', article.slug)
    .maybeSingle()

  if (slugOwner.error) {
    reportQuery('ingest:slug', slugOwner.error)
    await logFailure(supabase, slugOwner.error.message, 500)
    return fail(500, 'server_error', 'Could not check the slug.')
  }

  if (slugOwner.data) {
    return fail(
      409,
      'slug_taken',
      'Another article already uses this slug. Send a different slug or the same source_id to update that article.',
      { existing_id: slugOwner.data.id }
    )
  }

  const { data: inserted, error: insertError } = await supabase
    .from('articles')
    .insert({
      title: article.title,
      slug: article.slug,
      content: article.content,
      excerpt: article.excerpt,
      featured_image: article.featuredImage,
      author_id: authorId,
      category: [article.category],
      status: article.status,
      scheduled_date: article.scheduledAt,
      article_type: 'editorial',
      ingest_key: article.ingestKey,
    })
    .select('id, slug')
    .single()

  if (insertError) {
    // A concurrent request may have inserted the same key between the read and
    // the write. Re-read and update that row rather than duplicating.
    if (insertError.code === '23505') {
      const retry = await findByIngestKey(supabase, article)
      if (retry.row) {
        return NextResponse.json({
          ok: true,
          created: false,
          id: retry.row.id,
          slug: retry.row.slug,
          status: article.status,
          url: `${NEWS_SITE_URL}/insights/${retry.row.slug}`,
          message: 'Updated the existing article for this source.',
        })
      }
    }

    reportQuery('ingest:insert', insertError)
    await logFailure(supabase, insertError.message, 500)
    return fail(500, 'server_error', 'Could not create the article.')
  }

  await supabase
    .from('article_ingest_tokens')
    .update({ last_used_at: now })
    .eq('id', tokenRow.id)

  return NextResponse.json(
    {
      ok: true,
      created: true,
      id: inserted.id,
      slug: inserted.slug,
      status: article.status,
      scheduled_at: article.scheduledAt,
      url: `${NEWS_SITE_URL}/insights/${inserted.slug}`,
    },
    { status: 201 }
  )
}

export async function GET() {
  return fail(405, 'method_not_allowed', 'Use POST.')
}

async function findByIngestKey(
  supabase: ReturnType<typeof createServiceRoleClient>,
  article: NormalisedArticle
): Promise<{ row?: { id: string; slug: string }; error?: string }> {
  const { data, error } = await supabase
    .from('articles')
    .select('id, slug')
    .eq('ingest_key', article.ingestKey)
    .maybeSingle()

  if (error) return { error: error.message }
  return { row: data ?? undefined }
}

async function resolveAuthorId(
  supabase: ReturnType<typeof createServiceRoleClient>,
  requested: string | null
): Promise<string | null> {
  if (requested) {
    const { data } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', requested)
      .maybeSingle()
    if (data) return data.id
  }

  // Imported articles are attributed to this profile; ingested posts use it
  // until an editor assigns a byline.
  const { data: team } = await supabase
    .from('profiles')
    .select('id')
    .eq('full_name', 'Lawyard Team')
    .maybeSingle()
  if (team) return team.id

  const { data: admin } = await supabase
    .from('profiles')
    .select('id')
    .eq('role', 'admin')
    .limit(1)
    .maybeSingle()

  return admin?.id ?? null
}

async function logFailure(
  supabase: ReturnType<typeof createServiceRoleClient>,
  message: string,
  status: number
) {
  await supabase
    .from('app_errors')
    .insert({
      level: 'error',
      source: 'server',
      message: message.slice(0, 2_000),
      path: '/api/ingest/articles',
      method: 'POST',
      status,
    })
    .then(() => undefined, () => undefined)
}
