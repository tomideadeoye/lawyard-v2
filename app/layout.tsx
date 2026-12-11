import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { ThemeProvider } from "../components/theme-provider";
import { QueryProvider } from "../components/query-provider";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { ErrorReporter } from "@/components/observability/error-reporter";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://lawyard.org"),
  title: "Lawyard | Legal News, Opinions & Media Platform",
  description:
    "A premium legal media and services platform. Legal news, opinions, analysis, Lawyard Spotlight, Lawyard TV, podcasts, and a trusted legal directory.",
  keywords: [
    "Legal news",
    "Legal opinions",
    "Lawyard Spotlight",
    "Legal media",
    "Lawyard TV",
    "Lawyard Podcasts",
    "Legal analysis",
    "Legal directory",
    "Verified lawyers",
  ],
  authors: [{ name: "Lawyard", url: "https://www.lawyard.org" }],
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-48x48.png", sizes: "48x48", type: "image/png" },
      { url: "/favicon-300x300.png", sizes: "300x300", type: "image/png" },
    ],
    apple: [
      { url: "/favicon-180x180.png", sizes: "180x180", type: "image/png" },
    ],
  },
  // Absolute on purpose: the same layout serves two hosts, and a relative image
  // would resolve against whichever one rendered the page.
  openGraph: {
    title: "Lawyard | Legal News, Opinions & Media Platform",
    description:
      "A premium legal media and services platform: legal news, opinions, analysis, and a trusted directory of verified lawyers and firms.",
    type: "website",
    url: "https://www.lawyard.org",
    siteName: "Lawyard",
    images: [
      {
        url: "https://www.lawyard.org/og-image.png",
        width: 1200,
        height: 630,
        alt: "Lawyard - Legal News & Media",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@lawyardOrg",
    creator: "@lawyardOrg",
    images: ["https://www.lawyard.org/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={cn("font-sans", geist.variable)}>
      <head suppressHydrationWarning />
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}>
        <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: '<script src="/theme-init.js"></script>' }} />
        <ThemeProvider defaultTheme="system">
          <QueryProvider>
            {children}
          </QueryProvider>
          <Analytics />
          <SpeedInsights />
          <ErrorReporter />
        </ThemeProvider>
      </body>
    </html>
  );
}
