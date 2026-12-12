import { createPublicClient } from '@/lib/supabase/public'
import { getPublishedPodcasts } from '@/lib/api/articles'
import TVPageClient from './TVPageClient'

/** A published video list is the same for every visitor: build it on a timer. */
export const revalidate = 300

export const metadata = {
  title: 'Lawyard TV – Lawyard',
  description: 'Legal video content covering news, opinions, and analysis from a premium legal media platform.',
}

export default async function TVPage() {
  const supabase = createPublicClient()
  const allPodcasts = await getPublishedPodcasts(supabase, { limit: 50 })
  const videos = allPodcasts.filter(p => p.media_type === 'video')

  return <TVPageClient initialVideos={videos} />
}
