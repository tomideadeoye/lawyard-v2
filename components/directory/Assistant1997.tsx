"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { assistantLine, ASSISTANT_FOOTNOTE, ASSISTANT_POKE } from "@/lib/assistant-lines";

/**
 * A retired assistant, alive and slightly bitter.
 *
 * Opt-in only: `?clippy=1` switches him on and remembers it; `?clippy=0`
 * switches him off for good. He is never rendered in the dashboard, checkout or
 * auth flows — a joke in a paid workspace is a bug.
 *
 * He has no model, no key and no memory beyond localStorage. Everything he
 * "knows" is the pathname plus two greps over the page's own text.
 */
const STORAGE = {
  mode: "lawyard.assistant1997.mode",
  visits: "lawyard.assistant1997.visits",
  dismissedAt: "lawyard.assistant1997.dismissedAt",
};

const HIDDEN_PREFIXES = [
  "/dashboard",
  "/admin",
  "/checkout",
  "/inquiry/",
  "/login",
  "/signup",
  "/auth",
];

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private mode is allowed to forget him */
  }
}

export default function Assistant1997() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [silent, setSilent] = useState(false);
  const [poked, setPoked] = useState(false);
  const [context, setContext] = useState<{ emptyResults?: boolean; noReviews?: boolean; notFound?: boolean }>({});

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    if (params.get("clippy") === "0") {
      write(STORAGE.mode, "off");
      setVisible(false);
      return;
    }
    if (params.get("clippy") === "1") write(STORAGE.mode, "on");

    if (read(STORAGE.mode) !== "on") return;
    if (HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return;

    const visits = Number(read(STORAGE.visits) ?? "0") + 1;
    write(STORAGE.visits, String(visits));

    const dismissedAt = Number(read(STORAGE.dismissedAt) ?? "0");
    // He comes back on the third visit after being dismissed, and says nothing.
    const returning = dismissedAt > 0 && visits - dismissedAt >= 3;
    if (returning) write(STORAGE.dismissedAt, "0");

    setSilent(returning);
    setVisible(true);
  }, [pathname]);

  // "Grepping", literally: read the rendered page instead of knowing anything.
  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => {
      const text = document.body.innerText;
      setContext({
        notFound: /couldn't find that listing|page not found|404/i.test(text),
        emptyResults: pathname.startsWith("/search") && text.includes("No results"),
        noReviews: pathname.startsWith("/lawyer/") && text.includes("No reviews yet."),
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [visible, pathname]);

  const line = useMemo(() => assistantLine(pathname, context), [pathname, context]);

  if (!visible) return null;

  function dismiss() {
    write(STORAGE.dismissedAt, read(STORAGE.visits) ?? "1");
    setVisible(false);
  }

  return (
    <div className="fixed bottom-5 left-5 z-[60] flex items-end gap-2 print:hidden">
      {!silent && (
        <div
          role="status"
          className="relative mb-10 max-w-[16rem] rounded-xl border border-border/60 bg-card px-3.5 py-3 text-sm leading-snug text-foreground shadow-xl"
        >
          <button
            type="button"
            onClick={dismiss}
            aria-label="Make the assistant go away"
            className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-border/60 bg-background text-xs text-muted-foreground hover:text-foreground"
          >
            ×
          </button>
          <p>{poked ? ASSISTANT_POKE : line}</p>
          <p className="mt-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
            {ASSISTANT_FOOTNOTE}
          </p>
        </div>
      )}

      <button
        type="button"
        onClick={() => setPoked((value) => !value)}
        aria-label="The retired assistant"
        title={poked ? "Please don't." : "Assistant (Beta, 1997)"}
        className="flex h-12 w-12 items-center justify-center rounded-full border border-border/60 bg-card shadow-lg transition-transform duration-200 hover:-rotate-12 hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span aria-hidden className="text-2xl leading-none">📎</span>
      </button>
    </div>
  );
}
