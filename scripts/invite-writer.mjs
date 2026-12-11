#!/usr/bin/env node
/**
 * Create or repair a newsroom account.
 *
 * A writer is invited, never self-registered: nobody can sign up and award
 * themselves the role. The role is written to auth `app_metadata`, which only
 * the service role can change — the profile row is left alone, because its
 * owner can edit it and a role the user can grant themselves is not a role.
 *
 *   node scripts/invite-writer.mjs writer@lawyard.org --name "Ada Obi"
 *   node scripts/invite-writer.mjs director@lawyard.org --name "Ada Obi" --role admin
 *   node scripts/invite-writer.mjs writer@lawyard.org --resend
 *   node scripts/invite-writer.mjs --list
 *   node scripts/invite-writer.mjs writer@lawyard.org --revoke
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and
 * NEXT_PUBLIC_SITE_URL in the environment (.env.local is read automatically).
 */
import { readFileSync, existsSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

for (const file of ['.env.local', '.env']) {
  if (!existsSync(file)) continue
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.includes('=') || line.trim().startsWith('#')) continue
    const i = line.indexOf('=')
    const key = line.slice(0, i).trim()
    const value = line.slice(i + 1).trim().replace(/^["']|["']$/g, '')
    if (!process.env[key]) process.env[key] = value
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://directory.lawyard.org').replace(/\/+$/, '')

if (!url || !serviceKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.')
  process.exit(1)
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const args = process.argv.slice(2)
const flags = new Set(args.filter((a) => a.startsWith('--')))
const emails = args.filter((a) => !a.startsWith('--') && a.includes('@')).map((a) => a.toLowerCase())
const email = emails[0]
const nameIndex = args.indexOf('--name')
const fullName = nameIndex >= 0 ? args[nameIndex + 1] : null
const roleIndex = args.indexOf('--role')
const requestedRole = roleIndex >= 0 ? args[roleIndex + 1] : 'writer'
if (!['writer', 'admin'].includes(requestedRole)) {
  console.error('--role accepts "writer" or "admin".')
  process.exit(1)
}

async function findUser(target) {
  let page = 1
  while (page <= 20) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    const hit = data.users.find((u) => (u.email || '').toLowerCase() === target)
    if (hit) return hit
    if (data.users.length < 200) return null
    page += 1
  }
  return null
}

/** The role lives in auth metadata; the profile row keeps its display name. */
async function setRole(user, role) {
  const existing = user.app_metadata || {}
  const { error: metaError } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: { ...existing, role },
  })
  if (metaError) throw metaError

  // Never touch profiles.role here. That column decides which dashboard the
  // person sees (a listing, a firm, the directory), not what they may do. The
  // director keeps his lawyer row and gains the admin screens by metadata alone.
  if (fullName) {
    const { error: profileError } = await admin
      .from('profiles')
      .update({ full_name: fullName })
      .eq('id', user.id)
    if (profileError) throw profileError
  }
}

async function list() {
  let page = 1
  const staff = []
  while (page <= 20) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    for (const u of data.users) {
      const role = u.app_metadata?.role
      if (role === 'admin' || role === 'writer') {
        staff.push(`${role.padEnd(7)} ${(u.user_metadata?.full_name || u.email || '').padEnd(32)} ${u.id}`)
      }
    }
    if (data.users.length < 200) break
    page += 1
  }
  console.log(staff.length ? staff.join('\n') : 'No newsroom accounts yet.')
}

async function grant(target, { resend, role }) {
  const existing = await findUser(target)

  if (existing) {
    await setRole(existing, role)
    if (resend) {
      const { error } = await admin.auth.resetPasswordForEmail(target, {
        redirectTo: `${siteUrl}/auth/callback?next=/dashboard/publish`,
      })
      if (error) throw error
      console.log(`${role.padEnd(7)} ${target}  (already existed) — sign-in link sent`)
    } else {
      console.log(`${role.padEnd(7)} ${target}  (already existed) — no email sent, add --resend`)
    }
    return
  }

  // No role in the signup metadata: the profile trigger would copy it into a
  // column that does not accept it, and the invite would fail with an opaque
  // database error. The role is applied to auth metadata immediately after.
  const { data, error } = await admin.auth.admin.inviteUserByEmail(target, {
    redirectTo: `${siteUrl}/auth/callback?next=/dashboard/publish`,
    data: { full_name: fullName || undefined },
  })
  if (error) throw error

  await setRole(data.user, role)
  console.log(`${role.padEnd(7)} ${target}  — invited`)
}

async function main() {
  if (flags.has('--list')) return list()

  if (!emails.length) {
    console.error('Usage: node scripts/invite-writer.mjs <email> [<email> ...] [--name "Full Name"] [--role writer|admin] [--resend] [--revoke] [--list]')
    process.exit(1)
  }

  if (flags.has('--revoke')) {
    for (const target of emails) {
      const existing = await findUser(target)
      if (!existing) {
        console.error(`${target} has no account — nothing to revoke.`)
        continue
      }
      await setRole(existing, 'client')
      console.log(`${target} is no longer a writer. The account still exists as a directory account.`)
    }
    return
  }

  for (const target of emails) {
    await grant(target, { resend: flags.has('--resend'), role: requestedRole })
  }
}

main().catch((error) => {
  console.error(error.message || error)
  process.exit(1)
})
