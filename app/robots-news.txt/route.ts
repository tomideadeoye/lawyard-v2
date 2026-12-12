/**
 * The news site's robots.txt.
 *
 * `app/robots.ts` describes the directory, because that is the site whose
 * canonical origin is `directory.lawyard.org`. After promotion the reader is the
 * site on `www.lawyard.org`, and if it inherited that file the whole archive
 * would be advertised as a marketplace.
 *
 * A preview build is different again: `preview.lawyard.org` and the bare Vercel
 * hostnames exist to be looked at, never indexed, so they get a full disallow on
 * top of the `x-robots-tag` the middleware sets. Two independent refusals is the
 * right number for something that must not enter the index.
 */

import { headers } from "next/headers";

import { DISALLOWED_CRAWLERS } from "@/lib/edge-guard";

export const dynamic = "force-dynamic";

const NEWS = (process.env.NEXT_PUBLIC_NEWS_URL || "https://www.lawyard.org").trim().replace(/\/+$/, "");

export async function GET() {
  const store = await headers();
  const host = (store.get("host") || "").toLowerCase();
  const preview = host.startsWith("preview.") || host.endsWith(".vercel.app");

  const body = preview
    ? ["# Review copy. Not a public site.", "User-agent: *", "Disallow: /", ""].join("\n")
    : [
        "User-agent: *",
        "Allow: /",
        "",
        "# Account and transactional areas, and endpoints that answer JSON.",
        "Disallow: /admin",
        "Disallow: /dashboard",
        "Disallow: /api/",
        "Disallow: /checkout",
        "Disallow: /cart",
        "Disallow: /login",
        "Disallow: /signup",
        "Disallow: /search?",
        "",
        "# Training and answer-engine crawlers. They send no readers, and several",
        "# re-fetch the same URL thousands of times a day — this archive has eleven",
        "# thousand of them. The edge refuses them too (lib/edge-guard.ts).",
        ...DISALLOWED_CRAWLERS.flatMap((ua) => [`User-agent: ${ua}`]),
        "Disallow: /",
        "",
        `Host: ${NEWS}`,
        `Sitemap: ${NEWS}/sitemap.xml`,
        "",
      ].join("\n");

  return new Response(body, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
