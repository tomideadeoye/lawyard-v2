import type { Metadata } from 'next'
import ContactPage from '@/app/(main)/contact/page'

export const metadata: Metadata = {
  title: 'Contact Lawyard',
  description:
    'Questions about a listing, a plan, or the directory? Get in touch with the Lawyard team.',
}

/**
 * The directory has its own host, so a `/contact` link resolves here rather
 * than to the news site. Reusing the page keeps one form and one inbox.
 */
export default function DirectoryContactPage() {
  return <ContactPage />
}
