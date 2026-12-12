/**
 * Who is allowed to spend our compute.
 *
 * The project was paused on a Hobby fair-use hold ("fluidCpuDuration") after
 * roughly a million function invocations in a fortnight — 122,000 requests from
 * Alibaba and 26,000 from China Unicom in a single 24-hour window — against a few
 * thousand real page views. Caching is what makes those requests cheap; this is
 * what stops them being served at all.
 *
 * Two rules, and neither needs a database:
 *
 *  - a crawler we get nothing from does not get to crawl;
 *  - a country with no readers and a large share of the noise does not get a
 *    render.
 *
 * The list is deliberately about *feeding* bots, not about search. Googlebot,
 * Bingbot and Yandex are not here, because they send readers. Neither is any
 * bot that renders a link preview — `facebookexternalhit`, `Twitterbot`,
 * `Slackbot`, `WhatsApp`, `LinkedInBot` — because those are people sharing a
 * story.
 */

/** A user agent containing any of these, lowercased, is refused. */
export const SCRAPER_SIGNATURES = [
  // Aggressive AI training / answer-engine crawlers. None of them sends a
  // reader back; several re-fetch the same URL thousands of times a day.
  'bytespider', // ByteDance — the single largest source of this traffic
  'amazonbot',
  'gptbot',
  'chatgpt-user',
  'oai-searchbot',
  'ccbot', // Common Crawl, resold to everybody
  'anthropic-ai',
  'claudebot',
  'claude-web',
  'cohere-ai',
  'perplexitybot',
  'perplexity-user',
  'meta-externalagent',
  'facebookbot',
  'applebot-extended',
  'google-extended',
  'diffbot',
  'imagesiftbot',
  'timpibot',
  'omgili',
  'youbot',
  'petalbot', // Huawei
  'yisouspider', // Alibaba / UC
  'sogou web spider',
  '360spider',
  'blexbot',
  'dataforseo',
  'mj12bot',
  'ahrefsbot',
  'semrushbot',
  'barkrowler', // Semrush
  'dotbot',
  'megaindex',
  'scrapy',
  'puppeteer',
  'headlesschrome',
  'python-requests',
  'go-http-client',
  'java/1.',
  'axios/',
  'node-fetch',
  'curl/',
  'wget/',
  'libwww-perl',
  'zgrab',
  'masscan',
  'nikto',
];

/**
 * The same refusal, in robots.txt spelling: product names, no version strings.
 * This is the polite half — `guard()` is the enforcement.
 */
export const DISALLOWED_CRAWLERS = [
  'Bytespider',
  'Amazonbot',
  'GPTBot',
  'ChatGPT-User',
  'OAI-SearchBot',
  'CCBot',
  'ClaudeBot',
  'Claude-Web',
  'anthropic-ai',
  'PerplexityBot',
  'Perplexity-User',
  'meta-externalagent',
  'FacebookBot',
  'Applebot-Extended',
  'Google-Extended',
  'Diffbot',
  'ImagesiftBot',
  'PetalBot',
  'YisouSpider',
  'AhrefsBot',
  'SemrushBot',
  'MJ12bot',
  'Barkrowler',
  'DataForSeoBot',
];

/**
 * Networks that only ever appeared here as noise. ISO country codes, comma
 * separated in `EDGE_BLOCKED_COUNTRIES` so the list can grow without a code
 * change. Vercel sets `x-vercel-ip-country` on every request.
 */
export const DEFAULT_BLOCKED_COUNTRIES = ['CN'];

/**
 * Autonomous systems seen doing the bulk of the bad traffic, when the platform
 * tells us the number. Alibaba and China Unicom first; a request with no
 * country header still gets caught here.
 */
export const BLOCKED_ASNS = ['45102', '37963', '24429', '4837', '9929', '4808'];

export interface GuardInput {
  userAgent: string | null | undefined;
  country?: string | null;
  asn?: string | null;
  pathname: string;
  blockedCountries?: string[];
}

export type GuardVerdict = { block: false } | { block: true; reason: string };

/** Paths that must never be blocked: a health probe, and the map we want a bot to read. */
const EXEMPT_PATHS = [
  '/api/health',
  '/healthz',
  // A refused crawler should still be able to read the refusal. Serving
  // robots.txt and the sitemaps costs a cached file, not a render.
  '/robots.txt',
  '/robots-news.txt',
  '/sitemap.xml',
  '/sitemap-news.xml',
  '/ads.txt',
];

const allowed = (): GuardVerdict => ({ block: false });

export function guard(input: GuardInput): GuardVerdict {
  const { pathname } = input;
  if (EXEMPT_PATHS.includes(pathname)) return allowed();

  const ua = (input.userAgent ?? '').trim().toLowerCase();

  if (ua) {
    const hit = SCRAPER_SIGNATURES.find((signature) => ua.includes(signature));
    if (hit) return { block: true, reason: `ua:${hit}` };
  } else {
    // A request for a page with no user agent at all is a script, not a reader.
    return { block: true, reason: 'ua:empty' };
  }

  const country = (input.country ?? '').trim().toUpperCase();
  const blocked = (input.blockedCountries ?? DEFAULT_BLOCKED_COUNTRIES).map((code) =>
    code.trim().toUpperCase()
  );
  if (country && blocked.includes(country)) return { block: true, reason: `country:${country}` };

  const asn = (input.asn ?? '').trim();
  if (asn && BLOCKED_ASNS.includes(asn)) return { block: true, reason: `asn:${asn}` };

  return allowed();
}

/** The blocked-country list, overridable by environment. */
export function blockedCountriesFromEnv(value: string | undefined): string[] {
  const raw = (value ?? '').trim();
  if (!raw) return DEFAULT_BLOCKED_COUNTRIES;
  const codes = raw
    .split(',')
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean);
  return codes.length > 0 ? codes : DEFAULT_BLOCKED_COUNTRIES;
}
