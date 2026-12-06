"use client";

import { useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";

/**
 * "Did this answer it?" — the cheapest demand signal the help centre has.
 * Deliberately binary and unlabelled: a comment box here would collect essays
 * nobody reads, while a yes/no rate tells you which guide to rewrite.
 */
export default function HelpFeedback({ slug }: { slug: string }) {
  const [answer, setAnswer] = useState<boolean | null>(null);

  function send(helpful: boolean) {
    if (answer !== null) return;
    setAnswer(helpful);
    void fetch("/api/help-signal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({ kind: "feedback", slug, helpful }),
    }).catch(() => undefined);
  }

  return (
    <div className="mt-10 flex flex-wrap items-center gap-3 rounded-xl border border-border/40 bg-card/40 px-4 py-3">
      <p className="text-sm font-semibold text-foreground">Did this answer it?</p>
      {answer === null ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => send(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/50 px-3 py-1.5 text-sm font-medium text-foreground hover:border-accent/50 hover:bg-accent/5"
          >
            <ThumbsUp className="h-3.5 w-3.5" /> Yes
          </button>
          <button
            type="button"
            onClick={() => send(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/50 px-3 py-1.5 text-sm font-medium text-foreground hover:border-accent/50 hover:bg-accent/5"
          >
            <ThumbsDown className="h-3.5 w-3.5" /> Not quite
          </button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {answer
            ? "Good — thanks."
            : "Thanks. Tell us what was missing and it becomes an article."}
        </p>
      )}
    </div>
  );
}
