import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HelpCircle } from "lucide-react";
import HelpSidebar from "@/components/directory/HelpSidebar";
import HelpFeedback from "@/components/directory/HelpFeedback";
import JsonLd from "@/components/directory/JsonLd";
import { ARTICLES, KB_CATEGORIES } from "@/lib/help";
import { articleLd, breadcrumbLd } from "@/lib/structured-data";

interface Params {
  params: Promise<{ slug: string }>;
}

function categoryFor(slug: string): string | undefined {
  return KB_CATEGORIES.find((category) =>
    category.articles.some((article) => article.slug === slug)
  )?.name;
}

export function generateStaticParams() {
  return Object.keys(ARTICLES).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const article = ARTICLES[slug];
  if (!article) return { title: "Help Centre — Lawyard Directory" };
  return {
    title: `${article.title} — Lawyard Help Centre`,
    description: article.content[0],
  };
}

export default async function HelpArticlePage({ params }: Params) {
  const { slug } = await params;
  const article = ARTICLES[slug];
  if (!article) notFound();

  return (
    <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
      <JsonLd
        data={articleLd({
          title: article.title,
          description: article.content[0],
          path: `/help/${slug}`,
          body: article.content.join("\n\n"),
        })}
      />
      <JsonLd
        data={breadcrumbLd([
          { name: "Help Centre", path: "/help" },
          { name: article.title, path: `/help/${slug}` },
        ])}
      />
      <div className="flex flex-col lg:flex-row gap-10">
        <HelpSidebar activeSlug={slug} />

        <article className="flex-1 min-w-0 max-w-3xl">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-6">
            <Link href="/help" className="hover:text-foreground transition-colors no-underline">
              Help Centre
            </Link>
            <span aria-hidden>/</span>
            <span>{categoryFor(slug) ?? article.category}</span>
          </nav>

          <h1 className="text-3xl md:text-4xl font-black leading-tight mb-8">
            {article.title}
          </h1>

          <div className="space-y-5">
            {article.content.map((paragraph, i) => (
              <p key={i} className="text-base md:text-lg leading-relaxed text-muted-foreground">
                {paragraph}
              </p>
            ))}
          </div>

          <HelpFeedback slug={slug} />

          <div className="mt-12 pt-8 border-t border-border/40">
            <div className="flex items-start gap-3 p-4 rounded-xl bg-muted/30 border border-border/30">
              <HelpCircle className="h-5 w-5 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold mb-1">Need more help?</p>
                <p className="text-sm text-muted-foreground">
                  Browse another topic in the sidebar or{" "}
                  <Link href="/contact" className="text-accent hover:underline font-medium">
                    contact our support team
                  </Link>
                  .
                </p>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
