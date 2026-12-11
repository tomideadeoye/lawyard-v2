import type { SupabaseClient } from '@supabase/supabase-js'
import { isStaffRole } from '@/lib/auth/roles'

export interface ManagedFirm {
  id: string
  name: string
}

/**
 * Firms a user may act for: the ones they own, plus any they administer.
 *
 * The same person can appear in both tables (the owner is normally also an
 * admin), so results are de-duplicated by chamber id.
 */
export async function listManagedFirms(
  supabase: SupabaseClient,
  userId: string
): Promise<ManagedFirm[]> {
  const [{ data: owned, error: ownedError }, { data: adminRows, error: adminError }] =
    await Promise.all([
      supabase.from('chambers').select('id, name').eq('user_id', userId),
      supabase
        .from('chamber_admins')
        .select('chamber_id, chambers:chambers(id, name)')
        .eq('user_id', userId),
    ])

  if (ownedError) {
    console.error('[firms] owned firms lookup failed:', ownedError.message)
  }
  if (adminError) {
    console.error('[firms] firm admin lookup failed:', adminError.message)
  }

  const firms = new Map<string, ManagedFirm>()

  for (const firm of owned ?? []) {
    firms.set(firm.id, { id: firm.id, name: firm.name })
  }

  for (const row of adminRows ?? []) {
    const chamber = Array.isArray(row.chambers) ? row.chambers[0] : row.chambers
    if (chamber) {
      firms.set(chamber.id, { id: chamber.id, name: chamber.name })
    }
  }

  return [...firms.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export interface PublishFirm {
  chamberId: string | null
  firmName: string | null
  error?: string
}

/**
 * Resolve the firm a post should be filed under.
 *
 * An explicit choice is always checked against the firms the user actually
 * manages. Otherwise a non-staff user with exactly one firm gets that firm
 * automatically; platform staff and users with several firms stay unattached
 * unless they choose.
 */
export async function resolvePublishFirm(
  supabase: SupabaseClient,
  userId: string,
  requestedFirmId: string,
  profileRole: string | null | undefined
): Promise<PublishFirm> {
  const firms = await listManagedFirms(supabase, userId)

  if (requestedFirmId) {
    const firm = firms.find((item) => item.id === requestedFirmId)
    if (!firm) {
      return { chamberId: null, firmName: null, error: 'You do not manage that law firm.' }
    }
    return { chamberId: firm.id, firmName: firm.name }
  }

  // Staff write for the publication, never on behalf of a firm they happen to
  // administer. One firm and a non-staff account is the only automatic case.
  if (!isStaffRole(profileRole) && firms.length === 1) {
    return { chamberId: firms[0].id, firmName: firms[0].name }
  }

  return { chamberId: null, firmName: null }
}
