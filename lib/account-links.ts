/**
 * Account surfaces — login, dashboard, orders — live on the directory host.
 *
 * The news front end runs on a different origin, and cookies are scoped per
 * origin: a `/login` served from the news host would create a session the
 * directory can never see. So the news header links *across* to the directory
 * instead of pretending the route exists locally.
 *
 * `NEXT_PUBLIC_SITE_URL` is the canonical directory origin
 * (https://directory.lawyard.org). If the cutover ever merges the news site and
 * the directory onto one host, change that variable and these links follow.
 */
const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");

export function accountHref(path: string): string {
  return SITE ? `${SITE}${path}` : path;
}
