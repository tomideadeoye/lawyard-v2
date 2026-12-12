import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The reader used to be uncacheable, and it cost a million function runs in a
 * fortnight: every page built a Supabase client from `cookies()`, which takes a
 * route off the static path, so each crawl of the eleven thousand indexed URLs
 * was a full render with four database round trips.
 *
 * Nothing breaks loudly if that comes back — the site still works, it just bills
 * by the visit. So this is the tripwire: public pages may not touch the
 * session-reading client, and they must declare how long their output is good
 * for.
 */

const at = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

/** Comments explain the decision and may name what the code must not do. */
const code = (path: string) =>
  at(path)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

/** Pages a visitor and a crawler see the same way. */
const PUBLIC_ROUTES = [
  "app/(main)/page.tsx",
  "app/(main)/insights/page.tsx",
  "app/(main)/insights/[slug]/page.tsx",
  "app/(main)/category/[slug]/page.tsx",
  "app/(main)/podcasts/page.tsx",
  "app/(main)/podcasts/[slug]/page.tsx",
  "app/(main)/tv/page.tsx",
  "app/(main)/tv/[slug]/page.tsx",
];

describe("the public reader stays cacheable", () => {
  it("never reads the session from a public page", () => {
    for (const route of PUBLIC_ROUTES) {
      expect(code(route), `${route} imports the cookie-reading client`).not.toContain(
        "@/lib/supabase/server"
      );
    }
  });

  it("declares a revalidate window on every reader route but the query-driven feed", () => {
    for (const route of PUBLIC_ROUTES) {
      if (route === "app/(main)/insights/page.tsx") continue; // reads searchParams
      expect(code(route), `${route} has no revalidate`).toMatch(/export const revalidate = \d+/);
      expect(code(route), `${route} forces dynamic rendering`).not.toContain("force-dynamic");
    }
  });

  it("keeps the feed's query cached even though the route cannot be", () => {
    const feed = code("app/(main)/insights/page.tsx");
    expect(feed).toContain("getCachedPublishedArticles");
    expect(feed).not.toContain("export const dynamic");
  });

  it("keeps the legacy redirect out of the render path", () => {
    const legacy = code("app/news/[slug]/route.ts");
    expect(legacy).not.toContain("force-dynamic");
    expect(legacy).not.toContain("@/lib/supabase/server");
    expect(legacy).toContain("s-maxage");
  });

  it("keeps the public client free of request state", () => {
    const client = code("lib/supabase/public.ts");
    expect(client).not.toContain("next/headers");
    expect(client).not.toContain("cookies");
  });
});
