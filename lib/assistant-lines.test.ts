import { describe, expect, it } from 'vitest'
import { assistantLine } from '@/lib/assistant-lines'

// The retired assistant is the only bot on the site, and he cannot be wrong
// because he is not making claims: every line is a joke about the page he is on.
// These tests pin the priority order (empty results beat the generic search
// line) and the paths that must still have something to say.

describe('assistantLine', () => {
  it('has a line for the home page', () => {
    expect(assistantLine('/')).toContain('legal directory')
  })

  it('prefers the empty-result line on search', () => {
    expect(assistantLine('/search', { emptyResults: true })).toContain("doesn't exist")
    expect(assistantLine('/search', { emptyResults: false })).toContain('Bold of you')
  })

  it('says only that you are leaving on a 404, whatever the URL looks like', () => {
    expect(assistantLine('/lawyer/abc', { notFound: true })).toContain('leave')
    expect(assistantLine('/search', { notFound: true, emptyResults: true })).toContain('leave')
  })

  it('prefers the no-reviews line on a profile', () => {
    expect(assistantLine('/lawyer/abc', { noReviews: true })).toContain('no reviews')
    expect(assistantLine('/lawyer/abc')).toContain('comparison feature')
  })

  it('does not confuse a lawyer profile with the rest of the directory', () => {
    expect(assistantLine('/chamber/abc')).toContain('law firm')
    expect(assistantLine('/chamber/abc')).not.toContain('comparison')
  })

  it('covers the money page without pretending a free tier exists', () => {
    expect(assistantLine('/pricing')).toContain("doesn't exist")
  })

  it('ignores a trailing slash', () => {
    expect(assistantLine('/help/')).toBe(assistantLine('/help'))
  })

  it('always returns something', () => {
    for (const path of ['/contact', '/insights', '/lens', '/legislations', '/corporate-posts', '/nonsense']) {
      expect(assistantLine(path).length).toBeGreaterThan(10)
    }
  })
})
