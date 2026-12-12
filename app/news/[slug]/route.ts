/**
 * `/news/<slug>` — the single most important URL on the old site.
 *
 * WordPress served every article at `https://www.lawyard.org/news/<slug>/` and
 * that is what eleven thousand posts are indexed under and what every inbound
 * link points at. The reader lives at `/insights/<slug>`. Without this handler,
 * promotion is an SEO event: every one of those URLs returns 404 and the entire
 * backlink profile lands on nothing.
 *
 * It resolves in five steps and answers with one permanent redirect:
 *
 *   1. the slug exactly as stored (that is the 99% case — the import kept them);
 *   2. the slug when the stored row is a draft: the archive often holds the same
 *      story twice, one draft and one published under a suffixed slug, and the
 *      reader should land on the published one;
 *   3. the slug normalised the way media keys are (`%e2%82%a6` Naira slugs, D28);
 *   4. a recorded rename, so a URL that WordPress itself moved still lands;
 *   5. a loose match for slugs whose encoding did not survive the import
 *      (`lib/legacy-slug.ts`).
 *
 * Unknown slugs get a 404, not a redirect to the homepage: a soft 404 teaches
 * Google to keep re-crawling a URL that will never exist again.
 */

import { NextResponse } from "next/server";

import { createPublicClient } from "@/lib/supabase/public";
import { looseKey, loosePattern } from "@/lib/legacy-slug";
import { slugify } from "@/lib/slug";

/**
 * No `force-dynamic`, and no cookie-reading client: the answer for a given slug
 * is a fixed 301, and it already carries the Cache-Control that lets the edge
 * hold it for a day. Eleven thousand indexed URLs are read far more by crawlers
 * than by people, so each one should cost a redirect lookup, not a render.
 */

const ONE_DAY = 60 * 60 * 24;

function legacy(slug: string): string {
  // The path segment arrives percent-decoded by Next; keep it exact for step 1
  // and fall back to the normaliser only when the exact form misses.
  try {
    return decodeURIComponent(slug || "").trim().replace(/^\/+|\/+$/g, "");
  } catch {
    return (slug || "").trim().replace(/^\/+|\/+$/g, "");
  }
}

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const wanted = legacy(slug);
  if (!wanted) return NextResponse.redirect(new URL("/insights", request.url), 301);

  const supabase = createPublicClient();

  const { data: exact } = await supabase
    .from("articles")
    .select("slug,status")
    .eq("slug", wanted)
    .maybeSingle();

  if (exact?.slug && exact.status === "published") return permanent(request, exact.slug);

  // The slug is not a published row — usually because the archive holds the same
  // story twice, one draft and one published under `<slug>-2`. The lookup cannot
  // tell "draft" from "absent" here: drafts are invisible to the reader's client
  // under RLS, so the sibling is always worth asking for.
  const twin = await publishedSibling(supabase, wanted);
  if (twin) return permanent(request, twin);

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

  // Last: slugs whose encoding was mangled by the import (`₦`, `‑`).
  const pattern = loosePattern(wanted);
  if (pattern) {
    const { data: candidates } = await supabase
      .from("articles")
      .select("slug,status")
      .ilike("slug", pattern)
      .eq("status", "published")
      .limit(10);
    const key = looseKey(wanted);
    const rows = candidates ?? [];
    const same = rows.find((row) => looseKey(row.slug) === key);
    if (same?.slug) return permanent(request, same.slug);
    if (rows.length === 1 && rows[0].slug) return permanent(request, rows[0].slug);
  }

  return NextResponse.json({ error: "Not found" }, { status: 404 });
}

type Client = ReturnType<typeof createPublicClient>;

async function publishedSibling(supabase: Client, wanted: string): Promise<string | null> {
  const { data } = await supabase
    .from("articles")
    .select("slug")
    .ilike("slug", `${wanted}%`)
    .eq("status", "published")
    .limit(10);
  // Only `<slug>-<n>`. A prefix match alone would send `/news/court-grants` to
  // an unrelated `court-grants-injunction`, which is worse than a 404.
  const suffix = new RegExp(`^${wanted.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-\\d+$`);
  const rows = (data ?? []).filter((row) => typeof row.slug === "string" && suffix.test(row.slug));
  if (!rows.length) return null;
  return rows.sort((a, b) => a.slug.length - b.slug.length)[0].slug;
}

function permanent(request: Request, slug: string) {
  const target = new URL(`/insights/${encodeURIComponent(slug)}`, request.url);
  const response = NextResponse.redirect(target, 301);
  response.headers.set("cache-control", `public, s-maxage=${ONE_DAY}, stale-while-revalidate=${ONE_DAY * 7}`);
  return response;
}
