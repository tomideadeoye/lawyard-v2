import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { cache } from 'react'

/**
 * The read-only client for anything a visitor can see without signing in.
 *
 * `lib/supabase/server.ts` reads `cookies()` to pick up a session, and Next
 * treats any use of `cookies()` as "this route depends on the request" — which
 * takes the whole route off the static/ISR path. That is fine for a dashboard
 * and wrong for a published article: the rows are identical for Googlebot and
 * for a reader. Public reads use this client, which touches no request state,
 * so the pages that use it can be rendered once and served from the edge.
 *
 * Wrapped in `cache()` so a render builds one client, not one per query.
 *
 * Anything that must know *who* is asking — an inquiry, a plan, a saved
 * favourite — still belongs on `createClient()` from `./server`.
 */
export const createPublicClient = cache((): SupabaseClient =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      // Public reads are cached by the route above them; a per-request fetch
      // cache would only add work.
      global: { headers: { 'x-client-info': 'lawyard-reader' } },
    }
  )
)
