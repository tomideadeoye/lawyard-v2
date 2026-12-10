/**
 * The news site's sitemap.
 *
 * One deployment serves two publications. `/sitemap.xml` belongs to the
 * directory (`app/sitemap.ts`); the reader needs its own, and after promotion
 * `www.lawyard.org` is the address Google has known for fourteen years. Serving
 * the directory's sitemap there would tell it that eleven thousand articles had
 * been deleted.
 *
 * Written as a route handler rather than `sitemap.ts` because middleware
 * rewrites this host's `/sitemap.xml` here, and only one file may own that path.
 *
 * 11,404 articles is under the 50,000-URL ceiling, so it stays one document.
 * Rebuilt hourly: a new article being fifteen minutes late to the sitemap costs
 * nothing, and the crawl budget is already spent on the article itself.
 */

import { createClient } from "@supabase/supabase-js";

import { reportQuery } from "@/lib/supabase/report";

export const revalidate = 3600;

const NEWS = (process.env.NEXT_PUBLIC_NEWS_URL || "https://www.lawyard.org").trim().replace(/\/+$/, "");

interface ArticleRow {
  slug: string;
  updated_at: string | null;
  created_at: string | null;
}

function escape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL as string,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
    { auth: { persistSession: false } }
  );

  const articles: ArticleRow[] = [];
  for (let from = 0; from < 60_000; from += 1000) {
    const { data, error } = await supabase
      .from("articles")
      .select("slug,updated_at,created_at")
      .eq("status", "published")
      .eq("article_type", "editorial")
      .order("created_at", { ascending: false })
      .range(from, from + 999);
    if (reportQuery("sitemap-news:articles", error, { from })) break;
    if (!data?.length) break;
    articles.push(...(data as ArticleRow[]));
    if (data.length < 1000) break;
  }

  const podcasts: ArticleRow[] = [];
  {
    const { data, error } = await supabase
      .from("podcasts")
      .select("slug,updated_at,created_at")
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .limit(1000);
    reportQuery("sitemap-news:podcasts", error);
    podcasts.push(...((data ?? []) as ArticleRow[]));
  }

  const url = (path: string, lastModified: string | null, priority: string) =>
    `  <url>\n    <loc>${escape(NEWS + path)}</loc>` +
    (lastModified ? `\n    <lastmod>${new Date(lastModified).toISOString().slice(0, 10)}</lastmod>` : "") +
    `\n    <priority>${priority}</priority>\n  </url>`;

  const entries = [
    url("/", null, "1.0"),
    url("/insights", null, "0.9"),
    url("/legislations", null, "0.6"),
    url("/podcasts", null, "0.6"),
    url("/tv", null, "0.5"),
    url("/about", null, "0.3"),
    url("/contact", null, "0.3"),
    url("/advertise", null, "0.3"),
    ...articles.map((row) => url(`/insights/${encodeURIComponent(row.slug)}`, row.updated_at ?? row.created_at, "0.8")),
    ...podcasts.map((row) => url(`/podcasts/${encodeURIComponent(row.slug)}`, row.updated_at ?? row.created_at, "0.5")),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`;

  return new Response(xml, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
