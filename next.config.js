import { createRequire } from "module";
const require = createRequire(import.meta.url);

/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
      // Sports Law was retired in the December review. Its indexed URL still
      // receives traffic, so send it to the archive rather than a 404.
      { source: '/category/sports-law', destination: '/insights', permanent: true },
      { source: '/category/sports-law/:path*', destination: '/insights', permanent: true },
      // The "Knowledge Base" index was an empty second help centre. Published
      // articles already have an index; only the article reader remains at
      // /knowledge/[slug], so the exact path redirects and the wildcard does not.
      { source: '/knowledge', destination: '/insights', permanent: true },

      // ── WordPress URL surface ────────────────────────────────────────────
      // Promotion moved the site from /news/<slug>/ to /insights/<slug>. The
      // per-article redirect is `app/news/[slug]/route.ts`, because it has to
      // resolve renames; these are the paths that never carried a slug.
      { source: '/news', destination: '/insights', permanent: true },
      // Before 2022 the same posts lived under /blog-articles/. Those URLs are
      // still in the index and in old links.
      { source: '/blog-articles', destination: '/insights', permanent: true },
      { source: '/blog-articles/:slug', destination: '/news/:slug', permanent: true },
      // The WordPress feed. The reader now publishes one feed at /feed.xml.
      { source: '/feed', destination: '/feed.xml', permanent: true },
      { source: '/rss', destination: '/feed.xml', permanent: true },
      { source: '/rss.xml', destination: '/feed.xml', permanent: true },
      { source: '/comments/feed', destination: '/feed.xml', permanent: true },
      // SEO plugins published several sitemap names over the years; every one of
      // them is in Search Console as a submitted sitemap.
      { source: '/sitemap_index.xml', destination: '/sitemap.xml', permanent: true },
      { source: '/wp-sitemap.xml', destination: '/sitemap.xml', permanent: true },
      { source: '/sitemap-index.xml', destination: '/sitemap.xml', permanent: true },
      // Author archives were a WordPress surface; the new site has no author
      // pages, and every one of these is a crawl trap once the content is gone.
      { source: '/author/:slug', destination: '/insights', permanent: true },
      { source: '/author/:slug/:path*', destination: '/insights', permanent: true },
      // Login and admin surfaces. Nothing should answer on the old routes, and a
      // 200 here would invite credential probes against a page that does not exist.
      { source: '/wp-login.php', destination: '/', permanent: true },
      { source: '/wp-admin', destination: '/', permanent: true },
      { source: '/wp-admin/:path*', destination: '/', permanent: true },
      { source: '/xmlrpc.php', destination: '/', permanent: true },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
      {
        protocol: 'https',
        hostname: 'jayjejqjswxtksvwoqxp.supabase.co',
      },
      // Public media origin (PD-025). Adding it before the migration means no
      // image has to fall back to a plain <img> when the covers move.
      {
        protocol: 'https',
        hostname: 'media.lawyard.org',
      },
    ],
  },
  ...(process.env.NODE_ENV === 'development' && {
    turbopack: {
      root: process.cwd(),
      rules: {
        "**/*.{tsx,jsx}": {
          loaders: [
            {
              loader: require.resolve("@locator/webpack-loader"),
              options: { env: "development" },
            },
          ],
        },
      },
    },
  }),
};

export default nextConfig;
