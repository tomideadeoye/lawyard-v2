/**
 * Supabase reads fail in a way that looks like success.
 *
 * PostgREST returns `{ data: null, error: {...} }` for a bad column, a broken
 * filter or an RLS denial — and a destructure of `data` alone turns that into
 * `[]`, which renders as "no content" instead of an error. Three production
 * bugs came from exactly this shape: the TV playlist vanished, the homepage
 * lost every cover, the sitemap emitted broken URLs. The symptom was never
 * "something failed"; it was "there is nothing here".
 *
 * So: always destructure `error` and pass it here. It costs one line and it is
 * the difference between a 404 in the logs and a silent empty page.
 */
export function reportQuery(
  scope: string,
  error: { message: string; code?: string; details?: string | null } | null | undefined,
  context?: Record<string, unknown>
): boolean {
  if (!error) return false;
  console.error(`[supabase] ${scope}: ${error.message}`, {
    code: error.code,
    ...(context ?? {}),
  });
  return true;
}
