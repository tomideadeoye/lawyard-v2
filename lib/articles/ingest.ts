/**
 * Article ingest — normalisation and validation for `POST /api/ingest/articles`.
 *
 * The publishing automation outside this app sends one article at a time. This
 * module is the part that decides what the app will accept, independent of the
 * database: category labels, status words, idempotency keys and the shape of a
 * usable payload.
 *
 * Two rules shape it:
 *
 *   - **Fail loudly.** A category id from WordPress does not map to the new
 *     taxonomy, and filing an unknown category under News hides the mistake
 *     forever. Unknown values are rejected with the list of accepted ones.
 *   - **Be idempotent.** A re-run of the automation must update a row, not
 *     duplicate it. Every article gets a key, even when the caller sends none.
 */

import { slugify } from '../slug'

export const ACCEPTED_CATEGORIES = [
  'News',
  'Opinions',
  'Lawyard Spotlight',
  'Judgements',
  'Corporate Posts',
  'Regulatory Updates',
] as const

export type IngestCategory = (typeof ACCEPTED_CATEGORIES)[number]

export type IngestStatus =
  | 'draft'
  | 'pending_review'
  | 'published'
  | 'scheduled'

export interface IngestPayload {
  title?: unknown
  slug?: unknown
  content?: unknown
  excerpt?: unknown
  category?: unknown
  status?: unknown
  scheduled_at?: unknown
  featured_image?: unknown
  author_id?: unknown
  source_id?: unknown
  source_url?: unknown
}

export interface NormalisedArticle {
  title: string
  slug: string
  content: string
  excerpt: string | null
  category: IngestCategory
  status: IngestStatus
  scheduledAt: string | null
  featuredImage: string | null
  authorId: string | null
  ingestKey: string
}

export interface FieldError {
  field: string
  message: string
}

export const LIMITS = {
  title: 300,
  slug: 180,
  content: 200_000,
  excerpt: 1_000,
  sourceKey: 500,
  imageUrl: 2_000,
} as const

/** Accepted input per category, including the labels already in the archive. */
const CATEGORY_ALIASES: Record<string, IngestCategory> = {
  news: 'News',
  opinion: 'Opinions',
  opinions: 'Opinions',
  spotlight: 'Lawyard Spotlight',
  spotlights: 'Lawyard Spotlight',
  'lawyard-spotlight': 'Lawyard Spotlight',
  'lawyard spotlight': 'Lawyard Spotlight',
  judgment: 'Judgements',
  judgments: 'Judgements',
  judgement: 'Judgements',
  judgements: 'Judgements',
  'corporate-post': 'Corporate Posts',
  'corporate-posts': 'Corporate Posts',
  'corporate post': 'Corporate Posts',
  'corporate posts': 'Corporate Posts',
  'regulatory-update': 'Regulatory Updates',
  'regulatory-updates': 'Regulatory Updates',
  'regulatory updates': 'Regulatory Updates',
  regulatory: 'Regulatory Updates',
}

const STATUS_ALIASES: Record<string, IngestStatus> = {
  draft: 'draft',
  review: 'pending_review',
  pending: 'pending_review',
  pending_review: 'pending_review',
  publish: 'published',
  published: 'published',
  scheduled: 'scheduled',
  future: 'scheduled',
}

/**
 * Slugs are generated in one place (`lib/slug.ts`) because media keys embed
 * them — the browser that uploads a cover and the server that saves the post
 * have to produce the same string. Re-exported here for existing callers.
 */
export { slugify };

/**
 * Map a slug or a label to the canonical label stored in `articles.category`.
 *
 * `articles.category` is a TEXT[] of whatever label was submitted, so old rows
 * say "Judgements", "Lawyard Spotlight" and "Corporate Post" inconsistently.
 * New rows use one spelling; the readers already match aliases.
 */
export function normaliseCategory(value: unknown): {
  category?: IngestCategory
  error?: string
} {
  if (typeof value !== 'string' || !value.trim()) {
    return { error: 'category is required' }
  }

  const key = value.trim().toLowerCase().replace(/\s+/g, ' ')

  if (key === 'sports-law' || key === 'sports law' || key === 'sport') {
    return {
      error:
        'Sports Law is retired. Send one of: ' + ACCEPTED_CATEGORIES.join(', '),
    }
  }

  const alias = CATEGORY_ALIASES[key]
  if (alias) return { category: alias }

  // Accept the canonical label itself, whatever its case.
  const exact = ACCEPTED_CATEGORIES.find((c) => c.toLowerCase() === key)
  if (exact) return { category: exact }

  return {
    error: `Unknown category "${value}". Send one of: ${ACCEPTED_CATEGORIES.join(', ')}`,
  }
}

export function normaliseStatus(value: unknown): {
  status?: IngestStatus
  error?: string
} {
  if (value === undefined || value === null || value === '') {
    return { status: 'draft' }
  }
  if (typeof value !== 'string') return { error: 'status must be a string' }

  const status = STATUS_ALIASES[value.trim().toLowerCase()]
  if (!status) {
    return {
      error:
        'Unknown status. Send one of: draft, review, publish, scheduled, future',
    }
  }
  return { status }
}

/**
 * One stable key per source item.
 *
 * The caller should send `source_id` (the row id in the old system) or
 * `source_url`. Without either, the slug is the key — still idempotent, but an
 * edited slug would create a second article, so prefer a source id.
 */
export function buildIngestKey(payload: {
  source_id?: unknown
  source_url?: unknown
  slug: string
}): { key?: string; error?: string } {
  const sourceId = clean(payload.source_id)
  const sourceUrl = clean(payload.source_url)

  if (sourceId) {
    if (sourceId.length > LIMITS.sourceKey) {
      return { error: `source_id is longer than ${LIMITS.sourceKey} characters` }
    }
    return { key: `src:${sourceId}` }
  }

  if (sourceUrl) {
    if (sourceUrl.length > LIMITS.sourceKey) {
      return { error: `source_url is longer than ${LIMITS.sourceKey} characters` }
    }
    if (!isHttpUrl(sourceUrl)) {
      return { error: 'source_url must be an http(s) URL' }
    }
    return { key: `url:${sourceUrl}` }
  }

  return { key: `slug:${payload.slug}` }
}

export function validateIngest(
  payload: IngestPayload,
  now: Date = new Date()
): { article?: NormalisedArticle; errors: FieldError[] } {
  const errors: FieldError[] = []

  const title = clean(payload.title)?.replace(/\s+/g, ' ')
  if (!title) errors.push({ field: 'title', message: 'title is required' })
  else if (title.length > LIMITS.title) {
    errors.push({
      field: 'title',
      message: `title is longer than ${LIMITS.title} characters`,
    })
  }

  const content = typeof payload.content === 'string' ? payload.content.trim() : ''
  if (!content) errors.push({ field: 'content', message: 'content is required' })
  else if (content.length > LIMITS.content) {
    errors.push({
      field: 'content',
      message: `content is longer than ${LIMITS.content} characters`,
    })
  }

  const rawSlug = clean(payload.slug)
  const slug = slugify(rawSlug || title || '')
  if (!slug) {
    errors.push({
      field: 'slug',
      message: 'slug is required when the title has no letters or numbers',
    })
  }

  const { category, error: categoryError } = normaliseCategory(payload.category)
  if (categoryError) errors.push({ field: 'category', message: categoryError })

  const { status, error: statusError } = normaliseStatus(payload.status)
  if (statusError) errors.push({ field: 'status', message: statusError })

  let scheduledAt: string | null = null
  const rawScheduled = clean(payload.scheduled_at)
  if (status === 'scheduled') {
    if (!rawScheduled) {
      errors.push({
        field: 'scheduled_at',
        message: 'scheduled_at is required when status is scheduled',
      })
    } else {
      const date = new Date(rawScheduled)
      if (Number.isNaN(date.getTime())) {
        errors.push({
          field: 'scheduled_at',
          message: 'scheduled_at must be an ISO 8601 date',
        })
      } else if (date.getTime() <= now.getTime()) {
        errors.push({
          field: 'scheduled_at',
          message: 'scheduled_at must be in the future',
        })
      } else {
        scheduledAt = date.toISOString()
      }
    }
  } else if (rawScheduled) {
    errors.push({
      field: 'scheduled_at',
      message: 'scheduled_at is only valid when status is scheduled',
    })
  }

  const excerpt = clean(payload.excerpt)
  if (excerpt && excerpt.length > LIMITS.excerpt) {
    errors.push({
      field: 'excerpt',
      message: `excerpt is longer than ${LIMITS.excerpt} characters`,
    })
  }

  const featuredImage = clean(payload.featured_image)
  if (featuredImage) {
    if (!isHttpUrl(featuredImage)) {
      errors.push({
        field: 'featured_image',
        message: 'featured_image must be an http(s) URL',
      })
    } else if (featuredImage.length > LIMITS.imageUrl) {
      errors.push({
        field: 'featured_image',
        message: `featured_image is longer than ${LIMITS.imageUrl} characters`,
      })
    }
  }

  const authorId = clean(payload.author_id)
  if (authorId && !isUuid(authorId)) {
    errors.push({ field: 'author_id', message: 'author_id must be a UUID' })
  }

  const ingestKey = slug ? buildIngestKey({ ...payload, slug }) : { key: undefined }
  if (ingestKey.error) {
    errors.push({ field: 'source_id', message: ingestKey.error })
  }

  if (errors.length > 0 || !slug || !title || !content || !category || !status || !ingestKey.key) {
    return { errors }
  }

  return {
    article: {
      title,
      slug,
      content,
      excerpt: excerpt || null,
      category,
      status,
      scheduledAt,
      featuredImage: featuredImage || null,
      authorId: authorId || null,
      ingestKey: ingestKey.key,
    },
    errors: [],
  }
}

/** Fields the endpoint understands. Anything else is rejected, never dropped. */
export const ACCEPTED_FIELDS = new Set([
  'title',
  'slug',
  'content',
  'excerpt',
  'category',
  'status',
  'scheduled_at',
  'featured_image',
  'author_id',
  'source_id',
  'source_url',
])

export function unknownFields(payload: Record<string, unknown>): string[] {
  return Object.keys(payload).filter((key) => !ACCEPTED_FIELDS.has(key))
}

/**
 * Entry point for the HTTP handler: refuse fields the endpoint does not store,
 * then validate the rest. Silently dropping a field is how an automation ends
 * up believing it published a cover image that never arrived.
 */
export function normaliseIngestBody(payload: Record<string, unknown>): {
  article?: NormalisedArticle
  errors: FieldError[]
} {
  const unknown = unknownFields(payload)
  if (unknown.length > 0) {
    return {
      errors: unknown.map((field) => ({
        field,
        message: `Not supported. Accepted fields: ${[...ACCEPTED_FIELDS].join(', ')}`,
      })),
    }
  }
  return validateIngest(payload)
}

function clean(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  )
}
