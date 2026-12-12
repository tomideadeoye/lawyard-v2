import type { SupabaseClient } from '@supabase/supabase-js'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { reportQuery } from '@/lib/supabase/report'
import { createPublicClient } from '@/lib/supabase/public'

export interface ArticleWithAuthor {
  id: string
  title: string
  slug: string
  content?: string
  excerpt?: string | null
  featured_image?: string | null
  category?: string | null
  article_type?: string | null
  brand_name?: string | null
  tier?: string | null
  created_at: string
  updated_at?: string | null
  author: { full_name: string; avatar_url?: string | null }[] | null
}

export interface PodcastWithAuthor {
  id: string
  title: string
  slug: string
  description?: string | null
  media_url: string
  media_type: string
  duration?: string | null
  featured_image?: string | null
  created_at: string
  author: { full_name: string }[] | null
}

const articleFields = 'id, title, slug, excerpt, featured_image, category, article_type, brand_name, tier, created_at, author:profiles(full_name, avatar_url)'
const articleDetailFields = '*, author:profiles(full_name, avatar_url)'
const podcastFields = 'id, title, slug, description, media_url, media_type, duration, created_at, author:profiles(full_name)'

// articles.category is a TEXT[] built from whichever label the submitter picked,
// so the same concept is stored as "News" (WP import), "news" (slug) or
// "Corporate Post" (corporate-post flow). Filtering it with `.eq()` is a hard
// Postgres error — "malformed array literal" — which silently emptied every
// category page. Build the plausible spellings and match with `overlaps` (&&)
// instead, so old and new rows both resolve.
const SMALL_WORDS = new Set(['and', 'or', 'of', 'for', 'the', 'in', 'to', 'a', 'an'])

export function categoryCandidates(value: string): string[] {
  const base = value.trim()
  if (!base) return []

  const spaced = base.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim()
  const title = spaced
    .split(' ')
    .map((word, i) => {
      const lower = word.toLowerCase()
      if (i > 0 && SMALL_WORDS.has(lower)) return lower
      return lower.charAt(0).toUpperCase() + lower.slice(1)
    })
    .join(' ')

  return Array.from(new Set([base, spaced, title, title.toUpperCase(), spaced.toLowerCase(), base.toLowerCase()]))
}

export function formatDate(date: string, style: 'full' | 'short' = 'full'): string {
  const opts: Intl.DateTimeFormatOptions = style === 'full'
    ? { year: 'numeric', month: 'long', day: 'numeric' }
    : { day: 'numeric', month: 'short', year: 'numeric' }
  return new Date(date).toLocaleDateString('en-NG', opts)
}

export async function getPublishedArticles(
  supabase: SupabaseClient,
  opts?: { category?: string; articleType?: string; excludeType?: string | string[]; limit?: number }
): Promise<ArticleWithAuthor[]> {
  let query = supabase
    .from('articles')
    .select(articleFields)
    .eq('status', 'published')
    .order('created_at', { ascending: false })

  if (opts?.category) query = query.overlaps('category', categoryCandidates(opts.category))
  if (opts?.articleType) query = query.eq('article_type', opts.articleType)
  if (opts?.excludeType) {
    const types = Array.isArray(opts.excludeType) ? opts.excludeType : [opts.excludeType]
    query = query.not('article_type', 'in', `(${types.join(',')})`)
  }
  if (opts?.limit) query = query.limit(opts.limit)

  const { data, error } = await query
  if (error) {
    console.error('[articles] getPublishedArticles failed:', error.message, { category: opts?.category })
    return []
  }
  return (data || []) as unknown as ArticleWithAuthor[]
}

/**
 * The feed, cached across requests.
 *
 * `/insights` reads `searchParams` for its category filter, and a page that
 * reads `searchParams` is rendered per request no matter what — so the caching
 * has to sit on the query rather than on the route. A minute is short enough
 * that a new story shows on the next refresh and long enough that a crawler
 * sweeping the feed costs one query, not one per hit.
 */
export const getCachedPublishedArticles = unstable_cache(
  async (opts?: {
    category?: string
    articleType?: string
    excludeType?: string | string[]
    limit?: number
  }) => {
    const supabase = createPublicClient()
    return getPublishedArticles(supabase, opts)
  },
  ['published-articles'],
  { revalidate: 60 }
)

export async function getArticleBySlug(supabase: SupabaseClient, slug: string) {
  const { data, error } = await supabase
    .from('articles')
    .select(articleDetailFields)
    .eq('slug', slug)
    .single()
  // PGRST116 is "no row", which is a legitimate 404. Anything else means the
  // query is broken and the page would otherwise 404 for the wrong reason.
  if (error && error.code !== 'PGRST116') reportQuery('getArticleBySlug', error, { slug })
  return data as ArticleWithAuthor | null
}

/**
 * One published article, as the reader sees it.
 *
 * `cache()` matters more than it looks: `generateMetadata` and the page both ask
 * for the same slug, and without this the row is fetched twice on every render.
 * One call, one query, both consumers.
 */
export const getPublicArticle = cache(async (slug: string) => {
  const supabase = createPublicClient()
  return getArticleBySlug(supabase, slug)
})

export async function getRelatedArticles(
  supabase: SupabaseClient,
  currentId: string,
  category: string | null,
  limit = 3
) {
  let query = supabase
    .from('articles')
    .select('id, title, slug, featured_image, excerpt')
    .neq('id', currentId)
    .eq('status', 'published')
    .limit(limit)

  if (category) {
    const candidates = categoryCandidates(category)
    if (candidates.length > 0) query = query.overlaps('category', candidates)
  }

  const { data, error } = await query
  reportQuery('getRelatedArticles', error, { currentId })
  return data || []
}

export async function getPublishedPodcasts(
  supabase: SupabaseClient,
  opts?: { limit?: number }
): Promise<PodcastWithAuthor[]> {
  let query = supabase
    .from('podcasts')
    .select(podcastFields)
    .eq('status', 'published')
    .order('created_at', { ascending: false })

  if (opts?.limit) query = query.limit(opts.limit)

  const { data, error } = await query
  reportQuery('getPublishedPodcasts', error)
  return (data || []) as unknown as PodcastWithAuthor[]
}

export async function getPodcastBySlug(supabase: SupabaseClient, slug: string) {
  const { data, error } = await supabase
    .from('podcasts')
    .select('*, author:profiles(full_name)')
    .eq('slug', slug)
    .single()
  if (error && error.code !== 'PGRST116') reportQuery('getPodcastBySlug', error, { slug })
  return data as PodcastWithAuthor | null
}
