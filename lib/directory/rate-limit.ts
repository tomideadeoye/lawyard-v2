import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * A counter with a window, kept in the database so it survives a deploy and
 * holds across serverless instances.
 *
 * Deliberately small: one row per bucket per window, incremented in one
 * statement by `hit_rate_limit`, which returns whether the caller is still
 * under the limit. The table and function ship in the rate-limit migration.
 */

export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for') ?? ''
  const first = forwarded.split(',')[0]?.trim()
  if (first) return first
  return request.headers.get('x-real-ip')?.trim() ?? ''
}

/**
 * False only when the counter says the limit is passed. A missing table, a
 * database error, or no key at all all mean "allow": this guards storage, it
 * is not the authorisation boundary.
 */
export async function withinLimit(
  admin: SupabaseClient,
  bucket: string,
  windowSeconds: number,
  limit: number
): Promise<boolean> {
  const { data, error } = await admin.rpc('hit_rate_limit', {
    p_bucket: bucket,
    p_window_seconds: windowSeconds,
    p_limit: limit,
  })

  if (error) {
    // 42883 = function does not exist: the migration has not run yet.
    if (error.code !== '42883') {
      console.error('[rate limit] could not count:', error.message)
    }
    return true
  }

  return data !== false
}
