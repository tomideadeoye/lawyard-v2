import { describe, expect, it } from 'vitest'
import {
  buildIngestKey,
  normaliseCategory,
  normaliseIngestBody,
  normaliseStatus,
  slugify,
  validateIngest,
} from './ingest'

const now = new Date('2026-12-06T12:00:00.000Z')

const valid = {
  title: 'A New Regulatory Decision',
  content: '<p>The commission has issued a decision.</p>',
  category: 'regulatory-updates',
  status: 'publish',
}

describe('normaliseCategory', () => {
  it('accepts slugs and labels', () => {
    expect(normaliseCategory('news').category).toBe('News')
    expect(normaliseCategory('Regulatory Updates').category).toBe('Regulatory Updates')
    expect(normaliseCategory('judgements').category).toBe('Judgements')
    expect(normaliseCategory('lawyard-spotlight').category).toBe('Lawyard Spotlight')
  })

  it('rejects Sports Law with the list of live categories', () => {
    const result = normaliseCategory('sports-law')
    expect(result.category).toBeUndefined()
    expect(result.error).toContain('retired')
    expect(result.error).toContain('Regulatory Updates')
  })

  it('rejects an unknown category instead of defaulting to News', () => {
    expect(normaliseCategory('blog').error).toContain('Unknown category')
    expect(normaliseCategory('').error).toBe('category is required')
  })
})

describe('normaliseStatus', () => {
  it('maps the words a publisher is likely to send', () => {
    expect(normaliseStatus('publish').status).toBe('published')
    expect(normaliseStatus('draft').status).toBe('draft')
    expect(normaliseStatus('future').status).toBe('scheduled')
    expect(normaliseStatus('review').status).toBe('pending_review')
  })

  it('defaults to draft', () => {
    expect(normaliseStatus(undefined).status).toBe('draft')
  })

  it('rejects unknown statuses', () => {
    expect(normaliseStatus('live').error).toContain('Unknown status')
  })
})

describe('validateIngest', () => {
  it('normalises a complete article', () => {
    const result = validateIngest(
      { ...valid, source_id: 'wp-991', category: 'regulatory-updates' },
      now
    )
    expect(result.errors).toEqual([])
    expect(result.article).toMatchObject({
      title: valid.title,
      slug: 'a-new-regulatory-decision',
      category: 'Regulatory Updates',
      status: 'published',
      ingestKey: 'src:wp-991',
    })
  })

  it('accepts a scheduled article in the future', () => {
    const result = validateIngest(
      { ...valid, status: 'scheduled', scheduled_at: '2026-12-07T09:00:00.000Z' },
      now
    )
    expect(result.errors).toEqual([])
    expect(result.article?.status).toBe('scheduled')
    expect(result.article?.scheduledAt).toBe('2026-12-07T09:00:00.000Z')
  })

  it('rejects a schedule in the past and a scheduled article without a time', () => {
    expect(
      validateIngest(
        { ...valid, status: 'scheduled', scheduled_at: '2026-12-05T09:00:00.000Z' },
        now
      ).errors.map((e) => e.field)
    ).toContain('scheduled_at')

    expect(
      validateIngest({ ...valid, status: 'scheduled' }, now).errors.map((e) => e.field)
    ).toContain('scheduled_at')
  })

  it('rejects a scheduled_at without scheduled status', () => {
    const result = validateIngest(
      { ...valid, scheduled_at: '2026-12-07T09:00:00.000Z' },
      now
    )
    expect(result.errors.map((e) => e.field)).toContain('scheduled_at')
  })

  it('rejects a non-http image URL', () => {
    const result = validateIngest({ ...valid, featured_image: 'javascript:alert(1)' }, now)
    expect(result.errors.map((e) => e.field)).toContain('featured_image')
  })

  it('reports every missing required field at once', () => {
    const result = validateIngest({}, now)
    expect(result.errors.map((e) => e.field)).toEqual(
      expect.arrayContaining(['title', 'content', 'category'])
    )
  })
})

describe('buildIngestKey', () => {
  it('prefers source_id, then URL, then slug', () => {
    expect(buildIngestKey({ source_id: '42', slug: 'a' }).key).toBe('src:42')
    expect(
      buildIngestKey({ source_url: 'https://example.com/a', slug: 'a' }).key
    ).toBe('url:https://example.com/a')
    expect(buildIngestKey({ slug: 'a' }).key).toBe('slug:a')
  })

  it('rejects a non-http source URL', () => {
    expect(buildIngestKey({ source_url: 'ftp://example.com/a', slug: 'a' }).error).toContain(
      'http'
    )
  })
})

describe('normaliseIngestBody', () => {
  it('refuses fields the endpoint cannot store', () => {
    const result = normaliseIngestBody({ ...valid, tags: ['energy'] })
    expect(result.article).toBeUndefined()
    expect(result.errors[0].field).toBe('tags')
    expect(result.errors[0].message).toContain('Accepted fields')
  })

  it('passes a clean payload through', () => {
    const result = normaliseIngestBody({ ...valid, source_id: 'wp-1' })
    expect(result.errors).toEqual([])
    expect(result.article?.ingestKey).toBe('src:wp-1')
  })
})

describe('slugify', () => {
  it('strips diacritics and punctuation', () => {
    expect(slugify('Délégation & the “Rule of Law”')).toBe(
      'delegation-the-rule-of-law'
    )
  })
})
