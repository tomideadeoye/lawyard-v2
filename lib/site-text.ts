import { cache } from 'react'
import { createPublicClient } from '@/lib/supabase/public'

/**
 * Editable site copy.
 *
 * The defaults live here, not in the database, so a missing row or a failed
 * query renders the site as it was — never blank. A row overrides a default;
 * an empty row is ignored rather than used to delete a sentence.
 *
 * `cache()` keeps this to one query per request no matter how many components
 * ask for it.
 */

export const SITE_TEXT_DEFAULTS: Record<string, string> = {
  'directory.hero.subtitle':
    'Your trusted legal directory. Find verified lawyers, distinguished law firms, and trusted counsel across every practice area.',
  'about.intro':
    'Lawyard is a legal media and services platform. We publish legal news, analysis and interviews, and we run a directory where clients can find lawyers and law firms.',
  'footer.about':
    'Lawyard is a legal media and services platform that provides enlightenment and access to legal services to members of the public (individuals and businesses) while also assisting lawyers with information on new trends and resources in various areas of practice.',
  'newsletter.title': 'Subscribe to Lawyard Newsletter',
  'newsletter.subtitle': 'Receive a weekly brief on legal, regulatory and policy developments.',
}

export type SiteText = Record<string, string>

export const getSiteText = cache(async (): Promise<SiteText> => {
  const map: SiteText = { ...SITE_TEXT_DEFAULTS }

  try {
    const supabase = createPublicClient()
    const { data, error } = await supabase.from('site_text').select('key, value')
    if (error) return map

    for (const row of data ?? []) {
      const value = typeof row.value === 'string' ? row.value.trim() : ''
      if (row.key && value) map[row.key] = value
    }
  } catch {
    // A copy table must never be able to take the page down.
  }

  return map
})

/** One string, with its default as the fallback. */
export async function t(key: keyof typeof SITE_TEXT_DEFAULTS): Promise<string> {
  const map = await getSiteText()
  return map[key] ?? SITE_TEXT_DEFAULTS[key]
}
