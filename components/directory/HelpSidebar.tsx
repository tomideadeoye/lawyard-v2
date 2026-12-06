import Link from "next/link";
import { BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { KB_CATEGORIES } from "@/lib/help";

/** Server-rendered table of contents. Every category stays expanded so the
 * whole help corpus is one scroll (and one crawl) away from any article. */
export default function HelpSidebar({ activeSlug }: { activeSlug?: string }) {
  return (
    <aside className="w-full lg:w-72 lg:shrink-0 lg:border-r lg:border-border/40">
      <div className="lg:sticky lg:top-24 p-0 lg:p-5 lg:pr-2 space-y-6">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
            <BookOpen className="h-3.5 w-3.5" />
            Help Centre
          </h2>
          <nav className="space-y-5">
            {KB_CATEGORIES.map((category) => (
              <div key={category.name}>
                <p className="px-3 mb-1 text-[11px] font-bold uppercase tracking-wider text-foreground/70">
                  {category.name}
                </p>
                <ul className="space-y-0.5 border-l border-border/40 ml-3 pl-2">
                  {category.articles.map((article) => (
                    <li key={article.slug}>
                      <Link
                        href={`/help/${article.slug}`}
                        aria-current={activeSlug === article.slug ? "page" : undefined}
                        className={cn(
                          "block rounded-md px-3 py-1.5 text-sm no-underline transition-colors",
                          activeSlug === article.slug
                            ? "bg-accent/10 text-accent font-semibold"
                            : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                        )}
                      >
                        {article.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
      </div>
    </aside>
  );
}
