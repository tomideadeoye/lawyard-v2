import type { Metadata } from "next"
import { Suspense } from "react"
import { TERMS } from "@/lib/constants"

export const metadata: Metadata = {
  // The directory is served from its own host, so relative canonicals must
  // resolve there rather than to the news site's origin.
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "https://directory.lawyard.org"
  ),
  title: "Lawyard Directory | Legal Marketplace",
  description: `Your trusted legal directory — find ${TERMS.lawyer.lowerPlural}, ${TERMS.firm.lowerPlural}, and legal services by specialty, location, and budget.`,
}

import Header from "@/components/directory/Header";
import FooterWrapper from "@/components/directory/dashboard/FooterWrapper";
import DirectoryTour from "@/components/directory/DirectoryTour";
import Assistant1997 from "@/components/directory/Assistant1997";
import JsonLd from "@/components/directory/JsonLd";
import { organizationLd, websiteLd } from "@/lib/structured-data";
import "@/components/directory/tour/tour.css";
import "@/components/directory/tour/lawyard-tour.css";

export default function DirectoryLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="flex flex-col min-h-screen w-full">
      <JsonLd data={organizationLd()} />
      <JsonLd data={websiteLd()} />
      <Header />
      <main className="flex-1 w-full">{children}</main>
      <Suspense fallback={null}>
        <DirectoryTour />
      </Suspense>
      <Assistant1997 />
      <FooterWrapper />
    </div>
  );
}
