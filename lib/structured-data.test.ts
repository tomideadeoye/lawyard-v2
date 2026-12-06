import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  absoluteUrl,
  attorneyLd,
  faqPageLd,
  itemListLd,
  legalServiceLd,
  plainText,
  siteUrl,
} from '@/lib/structured-data'

// Structured data is read by machines, not reviewed by a person. The cases
// worth testing are the ones that would leak money or trust: contact details
// behind the Premium gate, a draft firm being announced to crawlers, and markup
// that claims a rating nobody earned.

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('siteUrl', () => {
  it('strips a trailing slash so paths never double up', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://example.test/')
    expect(siteUrl()).toBe('https://example.test')
    expect(absoluteUrl('/lawyer/1')).toBe('https://example.test/lawyer/1')
    expect(absoluteUrl('lawyer/1')).toBe('https://example.test/lawyer/1')
  })

  it('falls back to the directory host', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
    expect(siteUrl()).toBe('https://directory.lawyard.org')
  })
})

describe('attorneyLd', () => {
  const base = { id: 'abc', name: 'Ada Obi', role: 'Legal Practitioner' }

  it('never emits contact details unless they are passed in', () => {
    const ld = attorneyLd(base) as Record<string, unknown>
    expect(ld.email).toBeUndefined()
    expect(ld.telephone).toBeUndefined()
  })

  it('emits contact details when the page shows them', () => {
    const ld = attorneyLd({ ...base, contact: { email: 'ada@example.test', phone: '+2348000000000' } })
    expect(ld.email).toBe('ada@example.test')
    expect(ld.telephone).toBe('+2348000000000')
  })

  it('keeps only absolute social links', () => {
    const ld = attorneyLd({ ...base, sameAs: ['https://linkedin.com/in/ada', 'javascript:alert(1)', '/relative'] })
    expect(ld.sameAs).toEqual(['https://linkedin.com/in/ada'])
  })

  it('carries the firm as worksFor with its own address', () => {
    const ld = attorneyLd({ ...base, firm: { name: 'Obi & Co', location: 'Lagos, Nigeria' } })
    expect(ld.worksFor).toMatchObject({
      '@type': 'LegalService',
      name: 'Obi & Co',
      address: { '@type': 'PostalAddress', addressLocality: 'Lagos, Nigeria' },
    })
  })

  it('does not invent a rating', () => {
    const ld = attorneyLd({ ...base }) as Record<string, unknown>
    expect(ld.aggregateRating).toBeUndefined()
  })
})

describe('legalServiceLd', () => {
  it('treats an empty description as absent', () => {
    const ld = legalServiceLd({ id: 'x', name: 'Firm', description: '   ' })
    expect(ld.description).toBeUndefined()
  })
})

describe('faqPageLd', () => {
  it('returns null when nothing survives cleanup', () => {
    expect(faqPageLd(null, '/lawyer/1')).toBeNull()
    expect(faqPageLd([{ question: '', answer: '' }], '/lawyer/1')).toBeNull()
    expect(faqPageLd([{ question: 'Q', answer: '   ' }], '/lawyer/1')).toBeNull()
  })

  it('strips markup from the answer text', () => {
    const ld = faqPageLd([{ question: 'Do you do <b>family</b> law?', answer: '<p>Yes &amp; often.</p>' }], '/lawyer/1')
    const entity = (ld?.mainEntity as Array<Record<string, unknown>>)[0]
    expect(entity.name).toBe('Do you do family law?')
    expect((entity.acceptedAnswer as Record<string, unknown>).text).toBe('Yes & often.')
  })
})

describe('itemListLd', () => {
  it('returns null for an empty list rather than an empty ItemList', () => {
    expect(itemListLd('Results', [])).toBeNull()
  })

  it('numbers items from one and resolves paths', () => {
    const ld = itemListLd('Results', [{ name: 'Ada', path: '/lawyer/1' }])
    expect(ld?.numberOfItems).toBe(1)
    expect((ld?.itemListElement as Array<Record<string, unknown>>)[0]).toMatchObject({
      position: 1,
      url: 'https://directory.lawyard.org/lawyer/1',
    })
  })
})

describe('plainText', () => {
  it('collapses entities and whitespace', () => {
    expect(plainText('  <p>Hello&nbsp; <b>world</b> &amp; co</p> ')).toBe('Hello world & co')
  })
})
