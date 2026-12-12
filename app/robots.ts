import type { MetadataRoute } from "next";
import { DISALLOWED_CRAWLERS } from "@/lib/edge-guard";

// This app is the directory, so its canonical public origin is the directory
// host — not www.lawyard.org, which is still WordPress. Hardcoding www here
// advertised the WordPress sitemap from the directory's robots.txt, which
// points crawlers at the wrong archive.
//
// When the cutover puts the news site on www, this needs to become host-aware
// (middleware serving /robots.txt per host) rather than one build-time value.
const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://directory.lawyard.org")
  .trim()
  .replace(/\/+$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Private and transactional areas.
        disallow: ["/admin", "/dashboard", "/api/", "/checkout", "/cart", "/login", "/signup"],
      },
      // Training and answer-engine crawlers. They are also refused at the edge
      // (`lib/edge-guard.ts`); this asks politely first, so a well-behaved one
      // never generates the request the edge has to refuse.
      {
        userAgent: DISALLOWED_CRAWLERS,
        disallow: "/",
      },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
