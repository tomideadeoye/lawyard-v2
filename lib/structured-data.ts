/**
 * schema.org builders.
 *
 * Why these exist: the directory has no structured data at all today, so the
 * only machine-readable statement about a lawyer is whatever an agent can
 * scrape. These builders turn the fields the page already renders into the
 * types crawlers and agents understand — `Attorney` for a person, `LegalService`
 * for a firm, `FAQPage` for the questions a listing already answers.
 *
 * Rules kept here, once:
 * - absolute URLs only (a relative `url` is ignored by most consumers);
 * - no reviews/ratings — they are sparse, and marking up your own figures is a
 *   rich-results penalty waiting to happen;
 * - contact details are NOT included by default. The Premium gate is the
 *   business model; JSON-LD must not leak what the page withholds.
 */

export type Ld = Record<string, unknown>;

const FALLBACK_ORIGIN = "https://directory.lawyard.org";

/** The directory host, without a trailing slash. */
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || FALLBACK_ORIGIN).replace(/\/+$/, "");
}

export function absoluteUrl(path: string): string {
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Strip tags and entities so JSON-LD text matches what a person reads. */
export function plainText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function postalAddress(location: string | null | undefined): Ld | undefined {
  const where = plainText(location);
  if (!where) return undefined;
  // Listings carry free text ("Lagos, Nigeria"); addressLocality is the only
  // sub-field we can claim without inventing the split.
  return { "@type": "PostalAddress", addressLocality: where };
}

export function organizationLd(): Ld {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${siteUrl()}/#organization`,
    name: "Lawyard",
    url: siteUrl(),
    logo: absoluteUrl("/logo-blue.png"),
    description:
      "Nigerian legal media and services company. The Lawyard Directory connects clients with verified lawyers and firms.",
  };
}

export function websiteLd(): Ld {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${siteUrl()}/#website`,
    url: siteUrl(),
    name: "Lawyard Directory",
    publisher: { "@id": `${siteUrl()}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${siteUrl()}/search?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function breadcrumbLd(items: { name: string; path: string }[]): Ld {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export interface AttorneyInput {
  id: string;
  name: string;
  role?: string | null;
  bio?: string | null;
  imageUrl?: string | null;
  location?: string | null;
  areas?: string[];
  sameAs?: string[];
  firm?: { name?: string | null; location?: string | null } | null;
  /** Contact details only when the page itself shows them (Premium gate). */
  contact?: { email?: string | null; phone?: string | null } | null;
}

export function attorneyLd(input: AttorneyInput): Ld {
  const ld: Ld = {
    "@context": "https://schema.org",
    "@type": "Attorney",
    "@id": `${absoluteUrl(`/lawyer/${input.id}`)}#attorney`,
    name: input.name,
    url: absoluteUrl(`/lawyer/${input.id}`),
  };

  const role = plainText(input.role);
  if (role) ld.jobTitle = role;
  const bio = plainText(input.bio);
  if (bio) ld.description = bio;
  if (input.imageUrl) ld.image = input.imageUrl;
  if (input.location) ld.address = postalAddress(input.location);
  if (input.areas?.length) ld.knowsAbout = input.areas;

  const firmName = plainText(input.firm?.name);
  if (firmName) {
    ld.worksFor = {
      "@type": "LegalService",
      name: firmName,
      ...(input.firm?.location ? { address: postalAddress(input.firm.location) } : {}),
    };
  }

  const sameAs = (input.sameAs ?? []).filter((url) => /^https?:\/\//i.test(url));
  if (sameAs.length) ld.sameAs = sameAs;

  if (input.contact?.email) ld.email = input.contact.email;
  if (input.contact?.phone) ld.telephone = input.contact.phone;

  return ld;
}

export interface LegalServiceInput {
  id: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  location?: string | null;
  areas?: string[];
  sameAs?: string[];
  contact?: { email?: string | null; phone?: string | null } | null;
}

export function legalServiceLd(input: LegalServiceInput): Ld {
  const ld: Ld = {
    "@context": "https://schema.org",
    "@type": "LegalService",
    "@id": `${absoluteUrl(`/chamber/${input.id}`)}#legalservice`,
    name: input.name,
    url: absoluteUrl(`/chamber/${input.id}`),
  };

  const description = plainText(input.description);
  if (description) ld.description = description;
  if (input.imageUrl) ld.image = input.imageUrl;
  if (input.location) ld.address = postalAddress(input.location);
  if (input.areas?.length) ld.knowsAbout = input.areas;

  const sameAs = (input.sameAs ?? []).filter((url) => /^https?:\/\//i.test(url));
  if (sameAs.length) ld.sameAs = sameAs;

  if (input.contact?.email) ld.email = input.contact.email;
  if (input.contact?.phone) ld.telephone = input.contact.phone;

  return ld;
}

export function faqPageLd(
  faqs: { question?: string | null; answer?: string | null }[] | null | undefined,
  pagePath: string
): Ld | null {
  const entries = (faqs ?? [])
    .map((faq) => ({
      question: plainText(faq.question),
      answer: plainText(faq.answer),
    }))
    .filter((faq) => faq.question && faq.answer);

  if (!entries.length) return null;

  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${absoluteUrl(pagePath)}#faq`,
    mainEntity: entries.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };
}

export function articleLd(input: {
  title: string;
  description?: string;
  path: string;
  body?: string;
}): Ld {
  const ld: Ld = {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${absoluteUrl(input.path)}#article`,
    headline: input.title,
    url: absoluteUrl(input.path),
    inLanguage: "en",
    isPartOf: { "@type": "WebSite", "@id": `${siteUrl()}/#website` },
    publisher: {
      "@type": "Organization",
      "@id": `${siteUrl()}/#organization`,
      name: "Lawyard",
      logo: { "@type": "ImageObject", url: absoluteUrl("/logo-blue.png") },
    },
  };

  const description = plainText(input.description);
  if (description) ld.description = description;
  const body = plainText(input.body);
  if (body) ld.articleBody = body;

  return ld;
}

export function itemListLd(
  name: string,
  items: { name: string; path: string; imageUrl?: string | null }[]
): Ld | null {
  if (!items.length) return null;

  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: absoluteUrl(item.path),
      name: item.name,
      ...(item.imageUrl ? { image: item.imageUrl } : {}),
    })),
  };
}
