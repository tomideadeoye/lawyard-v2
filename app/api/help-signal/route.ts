import { NextResponse } from "next/server";

/**
 * Help-centre demand signal.
 *
 * The search box and the "Did this answer it?" buttons are the first thing that
 * tells us which questions the 25 guides do not cover. There is no events table
 * yet and the migration path needs credentials this repo does not carry, so the
 * payload goes to the function log as one structured line: queryable in Vercel
 * (and in a terminal during `next dev`), replaceable by an insert the day a
 * table exists.
 *
 * What is logged: the query text (truncated), or the article slug plus a
 * boolean. No IP, no user id, no user agent — enough to prioritise articles,
 * nothing to identify a person by. The route stays tolerant: a signal that
 * fails must never interrupt reading.
 */
export const runtime = "nodejs";

const MAX_PER_MINUTE = 30;
const seen = new Map<string, { count: number; resetAt: number }>();

function overBudget(key: string): boolean {
  const now = Date.now();
  const entry = seen.get(key);
  if (!entry || now > entry.resetAt) {
    seen.set(key, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_PER_MINUTE;
}

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

export async function POST(request: Request) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return new NextResponse(null, { status: 204 });
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (overBudget(ip)) return new NextResponse(null, { status: 204 });

  if (payload.kind === "search") {
    const query = text(payload.query, 160);
    if (query) {
      console.log(
        JSON.stringify({
          event: "help_search",
          query,
          results: typeof payload.results === "number" ? payload.results : null,
        })
      );
    }
  } else if (payload.kind === "feedback") {
    const slug = text(payload.slug, 120);
    if (slug) {
      console.log(
        JSON.stringify({
          event: "help_feedback",
          slug,
          helpful: payload.helpful === true,
        })
      );
    }
  }

  return new NextResponse(null, { status: 204 });
}
