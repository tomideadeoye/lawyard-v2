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
      // The WooCommerce statute shop. `/product/<slug>` is handled per slug by
      // `app/product/[slug]/route.ts`; these are the shop's own pages.
      { source: '/product-category/:slug', destination: '/legislations', permanent: true },
      { source: '/product-tag/:slug', destination: '/legislations', permanent: true },
      // WordPress tag archives. The reader has no tag pages, and leaving eleven
      // thousand of them to 404 wastes crawl budget on URLs that never had
      // content of their own.
      { source: '/tag/:slug', destination: '/insights', permanent: true },
      { source: '/tag/:slug/:path*', destination: '/insights', permanent: true },
      // Categories that existed on WordPress and no longer exist here.
      { source: '/category/lawyard-tv', destination: '/tv', permanent: true },
      { source: '/category/lawyard-journal', destination: '/insights', permanent: true },
      { source: '/category/sports-law-2', destination: '/insights', permanent: true },
      // ── WordPress pages ──────────────────────────────────────────────────
      // The old site's static pages, mapped to where that content lives now.
      { source: '/lawyard-tv', destination: '/tv', permanent: true },
      { source: '/lawyard-podcasts', destination: '/podcasts', permanent: true },
      { source: '/lawyard-spotlight', destination: '/insights', permanent: true },
      { source: '/cases', destination: '/insights', permanent: true },
      { source: '/contact-us', destination: '/contact', permanent: true },
      { source: '/faq', destination: '/contact', permanent: true },
      { source: '/pages', destination: '/', permanent: true },
      { source: '/article-top-widget', destination: '/', permanent: true },
      { source: '/download-instructions', destination: '/legislations', permanent: true },
      // Accounts, memberships and the old user dashboard. Everything that signs
      // a person in now belongs to the directory host, and `/login` forwards
      // there; these are the names the old site used for the same door.
      { source: '/register', destination: '/login', permanent: true },
      { source: '/my-account', destination: '/login', permanent: true },
      { source: '/account', destination: '/login', permanent: true },
      { source: '/password-reset', destination: '/login', permanent: true },
      { source: '/membership-account', destination: '/login', permanent: true },
      { source: '/membership-account/:path*', destination: '/login', permanent: true },
      // Policies. The site's terms and privacy notice are published on the
      // directory, which is where accounts, payments and personal data live now.
      { source: '/privacy-policy', destination: 'https://directory.lawyard.org/privacy', permanent: true },
      { source: '/terms-and-conditions', destination: 'https://directory.lawyard.org/terms', permanent: true },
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
  // sharp is a native module: a `.node` binary plus the libvips shared object it
  // links against, shipped as separate platform packages. The tracer follows the
  // `.node` but not the sibling package's `.so`, so the function ships broken and
  // every upload fails at runtime with `ERR_DLOPEN_FAILED`. Naming the pair
  // explicitly puts them inside the bundle. Both layouts are listed because the
  // install may hoist (npm) or keep the pnpm store.
  serverExternalPackages: ['sharp'],
  outputFileTracingIncludes: {
    '/**/*': [
      './node_modules/@img/sharp-linux-x64/**/*',
      './node_modules/@img/sharp-libvips-linux-x64/**/*',
      './node_modules/.pnpm/@img+sharp-linux-x64*/node_modules/@img/sharp-linux-x64/**/*',
      './node_modules/.pnpm/@img+sharp-libvips-linux-x64*/node_modules/@img/sharp-libvips-linux-x64/**/*',
    ],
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
