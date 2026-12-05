import type { SupabaseClient } from '@supabase/supabase-js'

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
