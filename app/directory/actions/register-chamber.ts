'use server'

import { revalidatePath } from 'next/cache'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'

export interface RegisterChamberInput {
  name: string
  location?: string
  focus?: string
  image_url?: string | null
}

/**
 * Register a firm from the public listing flow.
 *
 * The browser used to insert the chamber directly, which left two holes: the
 * row had no owner (so the firm could never be found again from a dashboard)
 * and the following writes were rejected by row-level security. This creates
 * the chamber with its owner and the owner's admin row in one place.
 *
 * The firm starts as a draft — `published_at` is null — and appears publicly
 * only after the dashboard form is complete (see `saveChamber`).
 */
export async function registerChamber(input: RegisterChamberInput) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return { error: 'Please sign in to register a firm' }

  const name = (input.name ?? '').trim()
  if (!name) return { error: 'Firm name is required' }

  const admin = createServiceRoleClient()

  // The dashboard looks a firm up by owner with `maybeSingle()`, so one owner
  // may hold exactly one firm.
  const { data: existing } = await admin
    .from('chambers')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle()

  if (existing?.id) {
    return { error: 'You already own a firm. Open your firm dashboard to complete it.', chamberId: existing.id as string }
  }

  const { data: chamber, error } = await admin
    .from('chambers')
    .insert({
      name,
      location: input.location?.trim() || null,
      focus: input.focus?.trim() || null,
      image_url: input.image_url || null,
      user_id: user.id,
    })
    .select('id')
    .single()

  if (error || !chamber) {
    console.error('[register-chamber] insert failed:', error?.message)
    return { error: 'Could not register the firm. Please try again.' }
  }

  const { error: adminError } = await admin
    .from('chamber_admins')
    .insert({ chamber_id: chamber.id, user_id: user.id, role: 'owner' })

  if (adminError) {
    // A chamber without an admin row cannot be managed, so do not leave one behind.
    await admin.from('chambers').delete().eq('id', chamber.id)
    console.error('[register-chamber] admin row failed:', adminError.message)
    return { error: 'Could not register the firm. Please try again.' }
  }

  revalidatePath('/dashboard/chamber')
  revalidatePath('/chamber')

  return { success: true, chamberId: chamber.id as string }
}
