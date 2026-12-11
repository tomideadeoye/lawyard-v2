import { createClient } from './server'
import { redirect } from 'next/navigation'

/**
 * Resolve an operator session, or send the browser to the login screen.
 *
 * The role is read from `app_metadata` because that is the only place a user
 * cannot write it. `profiles.role` is editable by the account that owns the row
 * (the policy allows `UPDATE` on it), so treating it as a privilege source means
 * any client can promote themselves by sending one request to the REST API.
 * The profile row is still required to agree — a disagreement means the row was
 * edited outside this application, and that is a reason to stop, not to guess.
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

  if (profile?.role !== 'admin') {
    console.error(
      `Admin access refused for ${user.email}: auth metadata says admin, profile row says ${profile?.role ?? 'nothing'}.`
    )
    redirect('/admin/login')
  }

  return { supabase, user }
}

export async function requireAdmin() {
  const { supabase, user } = await getAdminClient()
  return { supabase, user }
}
