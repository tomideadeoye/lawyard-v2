import { describe, expect, it } from 'vitest'

import { blockedCountriesFromEnv, guard } from './edge-guard'

const ARTICLE = '/insights/ekiti-court-remands-24-year-old-graduate'

describe('the edge guard', () => {
  it('refuses the crawlers that cost the project its quota', () => {
    for (const ua of [
      'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15 (compatible; Amazonbot/0.1; +https://developer.amazon.com/support/amazonbot)',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
      'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',
    ]) {
      const verdict = guard({ userAgent: ua, country: 'US', pathname: ARTICLE })
      expect(verdict.block, ua).toBe(true)
    }
  })

  it('still lets a search engine and a reader in', () => {
    for (const ua of [
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      // Something shared a story on WhatsApp, Slack, Facebook or LinkedIn: the
      // preview is the reason the link gets clicked.
      'WhatsApp/2.23.20.0',
      'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
      'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
      'Twitterbot/1.0',
      'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
    ]) {
      expect(guard({ userAgent: ua, country: 'NG', pathname: ARTICLE }).block, ua).toBe(false)
    }
  })

  it('refuses a request with no user agent at all', () => {
    expect(guard({ userAgent: '', country: 'NG', pathname: ARTICLE }).block).toBe(true)
    expect(guard({ userAgent: null, country: 'NG', pathname: ARTICLE }).block).toBe(true)
  })

  it('refuses the noisy networks without refusing the reader', () => {
    const chrome =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    expect(guard({ userAgent: chrome, country: 'CN', pathname: ARTICLE }).block).toBe(true)
    expect(guard({ userAgent: chrome, country: 'NG', pathname: ARTICLE }).block).toBe(false)
    expect(guard({ userAgent: chrome, country: 'GB', asn: '45102', pathname: ARTICLE }).block).toBe(
      true
    )
  })

  it('leaves a health probe alone', () => {
    expect(guard({ userAgent: '', pathname: '/api/health' }).block).toBe(false)
  })

  it('still serves the refusal itself', () => {
    for (const pathname of ['/robots.txt', '/robots-news.txt', '/sitemap.xml', '/ads.txt']) {
      expect(
        guard({ userAgent: 'Mozilla/5.0 (compatible; Bytespider)', pathname }).block,
        pathname
      ).toBe(false)
    }
  })

  it('takes the country list from the environment, and falls back when it is empty', () => {
    expect(blockedCountriesFromEnv('cn, ru')).toEqual(['CN', 'RU'])
    expect(blockedCountriesFromEnv('')).toEqual(['CN'])
    expect(blockedCountriesFromEnv(' , ')).toEqual(['CN'])
    const chrome = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/131.0.0.0 Safari/537.36'
    expect(
      guard({ userAgent: chrome, country: 'RU', pathname: ARTICLE, blockedCountries: ['RU'] }).block
    ).toBe(true)
  })
})
