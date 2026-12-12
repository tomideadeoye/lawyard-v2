/**
 * Liveness, for a load balancer.
 *
 * Deliberately does not touch the database: a health check that queries Postgres
 * turns a database wobble into a restart loop, and it makes every probe a billable
 * query. This answers one question — is this process serving HTTP — and the
 * `/api/health` path is exempt from the edge guard so a platform probe is never
 * refused as a crawler.
 */

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { ok: true, service: "lawyard-v2" },
    { headers: { "cache-control": "no-store" } }
  );
}
