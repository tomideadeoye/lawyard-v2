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
