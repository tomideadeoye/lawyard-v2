import { createClient } from './server'
import { redirect } from 'next/navigation'

/**
 * Resolve an operator session, or send the browser to the login screen.
 *
 * Privilege is decided by `app_metadata.role`, because that is the only place a
 * user cannot write it. `profiles.role` is editable by the account that owns the
 * row (the policy allows `UPDATE` on it), so treating it as a privilege source
 * means any client can promote themselves with one request to the REST API —
 * which is exactly what happened on 11 Dec 2026.
 *
 * The profile row is not required to say 'admin'. For the director it says
 * 'lawyer', because that row also decides which dashboard he sees; using it as
 * a second gate would take his listing away to give him the admin screen. A
 * disagreement is logged so that an unexpected one is visible, not silent.
 */
export async function getAdminClient() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    redirect('/admin/login')
  }

  if (user.app_metadata?.role !== 'admin') {
    redirect('/admin/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile && profile.role !== 'admin') {
    console.info(
      `Admin access for ${user.email}: auth metadata says admin, profile row says ${profile.role}. Metadata decides; the row is a dashboard setting.`
    )
  }

  return { supabase, user }
}

export async function requireAdmin() {
  const { supabase, user } = await getAdminClient()
  return { supabase, user }
}
