'use server'

import { revalidatePath } from 'next/cache'
import { getAdminClient } from '@/lib/supabase/admin-auth'

/**
 * Save one line of site copy.
 *
 * Admin-only, and deliberately boring: find the key, set the value, revalidate
 * the layout so the next request renders the new sentence. An empty value is
 * refused rather than written — a blank paragraph is a worse failure than a
 * stale one, and the page falls back to its default if the row is missing.
 */
export async function saveSiteText(formData: FormData) {
  const key = String(formData.get('key') ?? '').trim()
  const value = String(formData.get('value') ?? '').trim()

  if (!key) return
  const { supabase, user } = await getAdminClient()
  if (!value) return

  const { error } = await supabase
    .from('site_text')
    .update({ value, updated_at: new Date().toISOString(), updated_by: user.id })
    .eq('key', key)

  if (error) {
    console.error('[site-text] save failed', key, error.message)
    return
  }

  revalidatePath('/', 'layout')
}

/**
 * Add a key. It changes nothing until a page reads it — the form says so, and
 * this action does not pretend otherwise.
 */
export async function createSiteText(formData: FormData) {
  const key = String(formData.get('key') ?? '').trim()
  const value = String(formData.get('value') ?? '').trim()
  const label = String(formData.get('label') ?? '').trim()
  const area = String(formData.get('area') ?? 'general').trim() || 'general'

  if (!key || !value || !label) return
  // Keys are identifiers, not prose.
  if (!/^[a-z0-9]+(\.[a-z0-9]+)+$/i.test(key)) return

  const { supabase } = await getAdminClient()

  const { error } = await supabase
    .from('site_text')
    .insert({ key, value, label, area })

  if (error) {
    console.error('[site-text] create failed', key, error.message)
    return
  }

  revalidatePath('/', 'layout')
  revalidatePath('/admin/site-text')
}

/** Remove an override so the page falls back to its built-in default. */
export async function resetSiteText(formData: FormData) {
  const key = String(formData.get('key') ?? '').trim()
  if (!key) return

  const { supabase } = await getAdminClient()
  const { error } = await supabase.from('site_text').delete().eq('key', key)

  if (error) {
    console.error('[site-text] reset failed', key, error.message)
    return
  }

  revalidatePath('/', 'layout')
  revalidatePath('/admin/site-text')
}
