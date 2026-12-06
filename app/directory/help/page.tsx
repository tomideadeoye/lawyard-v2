import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BookOpen, HelpCircle, ArrowRight } from "lucide-react";
import JsonLd from "@/components/directory/JsonLd";
import HelpSearch from "@/components/directory/HelpSearch";
import { ARTICLES, KB_CATEGORIES } from "@/lib/help";
import { breadcrumbLd, itemListLd, plainText } from "@/lib/structured-data";

export const metadata: Metadata = {
  title: "Help Centre — Lawyard Directory",
  description:
    "Guides for clients, lawyers and law firms using the Lawyard Directory: searching, listing, verification, dashboards and inquiries.",
};

const total = Object.keys(ARTICLES).length;

export default async function HelpPage({
  searchParams,
}: {
  searchParams: Promise<{ article?: string }>;
}) {
  // The old help centre kept articles behind ?article=<slug>. Keep those links
  // working by sending them to the article's own address.
  const { article } = await searchParams;
  if (article) {
    redirect(article in ARTICLES ? `/help/${article}` : "/help");
  }

  return (
    <div className="max-w-6xl mx-auto px-6 py-16 lg:py-20">
      <JsonLd
        data={itemListLd(
          "Lawyard Directory help guides",
          KB_CATEGORIES.flatMap((category) =>
            category.articles.map((article) => ({
              name: article.title,
              path: `/help/${article.slug}`,
            }))
          )
        )}
      />
      <JsonLd data={breadcrumbLd([{ name: "Help Centre", path: "/help" }])} />
      <div className="max-w-2xl">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-accent/10 text-accent border border-accent/20 mb-4">
          <BookOpen className="h-3.5 w-3.5" />
          Help Centre
        </div>
        <h1 className="text-4xl md:text-5xl font-black leading-tight mb-4">
          How can we help you?
        </h1>
        <p className="text-lg text-muted-foreground mb-3">
          {total} guides on using the Lawyard Directory — written for the three
          people who use it: clients looking for counsel, lawyers building a
          practice, and firms managing theirs.
        </p>
        <p className="text-base text-muted-foreground">
          Start with your section below.
        </p>

        <HelpSearch
          articles={KB_CATEGORIES.flatMap((category) =>
            category.articles.map((article) => ({
              slug: article.slug,
              title: article.title,
              category: category.name,
              text: plainText(ARTICLES[article.slug]?.content.join(" ") ?? "").toLowerCase(),
            }))
          )}
        />
      </div>

      <div className="mt-12 max-w-4xl space-y-10">
        {KB_CATEGORIES.map((category) => (
          <section
            key={category.name}
            id={category.name.toLowerCase().replace(/[^a-z]+/g, "-")}
          >
            <h2 className="text-xl font-black mb-4 pb-2 border-b border-border/40">
              {category.name}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {category.articles.map((article) => (
                <Link
                  key={article.slug}
                  href={`/help/${article.slug}`}
                  className="group flex items-start justify-between gap-3 rounded-xl border border-border/40 bg-card/40 p-4 no-underline hover:border-accent/40 hover:bg-accent/5 transition-colors"
                >
                  <span className="text-sm font-semibold text-foreground group-hover:text-accent transition-colors">
                    {article.title}
                  </span>
                  <ArrowRight className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground group-hover:text-accent transition-colors" />
                </Link>
              ))}
            </div>
          </section>
        ))}

        <div className="flex items-start gap-3 p-5 rounded-xl bg-muted/30 border border-border/30">
          <HelpCircle className="h-5 w-5 text-accent shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold mb-1">Still stuck?</p>
            <p className="text-sm text-muted-foreground">
              Send us the page you were on and what you expected to happen —{" "}
              <Link href="/contact" className="text-accent hover:underline font-medium">
                contact support
              </Link>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
