"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";

export interface HelpSearchItem {
  slug: string;
  title: string;
  category: string;
  text: string;
}

/**
 * Local search over the help corpus. No model, no network: the 25 guides are
 * small enough to filter in the browser, and a query that matches nothing is a
 * signal in itself.
 *
 * Each settled query is logged once (debounced) so the questions people
 * actually ask shape the next article — that is the measurement, not a vanity
 * metric.
 */
export default function HelpSearch({ articles }: { articles: HelpSearchItem[] }) {
  const [query, setQuery] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  const trimmed = query.trim();

  const results = useMemo(() => {
    if (trimmed.length < 2) return null;
    const terms = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
    return articles
      .map((article) => {
        const title = article.title.toLowerCase();
        const haystack = `${title} ${article.text}`.toLowerCase();
        const score = terms.reduce((n, term) => (haystack.includes(term) ? n + 1 : n), 0);
        return { article, score, titleHit: terms.every((term) => title.includes(term)) };
      })
      .filter((row) => row.score === terms.length)
      .sort((a, b) => Number(b.titleHit) - Number(a.titleHit))
      .slice(0, 8)
      .map((row) => row.article);
  }, [trimmed, articles]);

  useEffect(() => {
    if (trimmed.length < 3 || results === null) return;
    if (sent === trimmed) return;

    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setSent(trimmed);
      void fetch("/api/help-signal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({ kind: "search", query: trimmed, results: results.length }),
      }).catch(() => undefined);
    }, 900);

    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [trimmed, results, sent]);

  return (
    <div className="mt-8">
      <label htmlFor="help-search" className="sr-only">
        Search the help centre
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          id="help-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Describe what you are trying to do — e.g. claim my listing"
          autoComplete="off"
          className="w-full rounded-xl border border-border/60 bg-card py-3.5 pl-11 pr-11 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {results !== null && (
        <div className="mt-3 rounded-xl border border-border/40 bg-card/60 p-2">
          {results.length === 0 ? (
            <p className="px-3 py-3 text-sm text-muted-foreground">
              No guide matches “{trimmed}”.{" "}
              <Link href="/contact" className="font-medium text-accent hover:underline">
                Tell us what you needed
              </Link>{" "}
              and it becomes an article.
            </p>
          ) : (
            <ul className="divide-y divide-border/30">
              {results.map((article) => (
                <li key={article.slug}>
                  <Link
                    href={`/help/${article.slug}`}
                    className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm no-underline hover:bg-accent/5"
                  >
                    <span className="font-semibold text-foreground">{article.title}</span>
                    <span className="shrink-0 text-[11px] uppercase tracking-wider text-muted-foreground">
                      {article.category}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
