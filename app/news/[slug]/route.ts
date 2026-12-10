/**
 * `/news/<slug>` — the single most important URL on the old site.
 *
 * WordPress served every article at `https://www.lawyard.org/news/<slug>/` and
 * that is what eleven thousand posts are indexed under and what every inbound
 * link points at. The reader lives at `/insights/<slug>`. Without this handler,
 * promotion is an SEO event: every one of those URLs returns 404 and the entire
 * backlink profile lands on nothing.
 *
 * It resolves in three steps and answers with one permanent redirect:
 *
 *   1. the slug exactly as stored (that is the 99% case — the import kept them);
 *   2. the slug normalised the way media keys are (`%e2%82%a6` Naira slugs, D28);
 *   3. a recorded rename, so a URL that WordPress itself moved still lands.
 *
 * Unknown slugs get a 404, not a redirect to the homepage: a soft 404 teaches
 * Google to keep re-crawling a URL that will never exist again.
 */

import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/slug";

export const dynamic = "force-dynamic";

const ONE_DAY = 60 * 60 * 24;

function legacy(slug: string): string {
  // The path segment arrives percent-decoded by Next; keep it exact for step 1
  // and fall back to the normaliser only when the exact form misses.
  return decodeURIComponent(slug || "").trim().replace(/^\/+|\/+$/g, "");
}

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const wanted = legacy(slug);
  if (!wanted) return NextResponse.redirect(new URL("/insights", request.url), 301);

  const supabase = await createClient();

  const { data: exact } = await supabase
    .from("articles")
    .select("slug")
    .eq("slug", wanted)
    .eq("status", "published")
    .maybeSingle();

  if (exact?.slug) return permanent(request, exact.slug);

  const normalised = slugify(wanted);
  if (normalised && normalised !== wanted) {
    const { data: near } = await supabase
      .from("articles")
      .select("slug")
      .eq("slug", normalised)
      .eq("status", "published")
      .maybeSingle();
    if (near?.slug) return permanent(request, near.slug);
  }

  // A URL that WordPress itself rewrote (`_wp_old_slug`) still has traffic.
  const { data: alias } = await supabase
    .from("article_slug_aliases")
    .select("to_slug")
    .eq("from_slug", wanted)
    .maybeSingle();
  if (alias?.to_slug) return permanent(request, alias.to_slug);

  return NextResponse.json({ error: "Not found" }, { status: 404 });
}

function permanent(request: Request, slug: string) {
  const target = new URL(`/insights/${encodeURIComponent(slug)}`, request.url);
  const response = NextResponse.redirect(target, 301);
  response.headers.set("cache-control", `public, s-maxage=${ONE_DAY}, stale-while-revalidate=${ONE_DAY * 7}`);
  return response;
}
