"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ProductTour, shouldShowTour } from "./tour";
import type { TourStep } from "./tour";

const SEEN_KEY = "lawyard.directory.tour.v1";

/**
 * The directory walkthrough. Targets live on the home page, so the tour is
 * silently absent everywhere else: steps whose element is not mounted are
 * dropped, and an empty list closes without marking the tour as seen.
 *
 * `/ ?tour=1` (linked from the footer) always plays it, so the walkthrough can
 * be re-opened or shared without clearing storage.
 */
const STEPS: TourStep[] = [
  {
    target: '[data-tour="search"]',
    title: "Start with a search",
    body: "Search by name, practice area or city. Results only include lawyers who have passed verification and firms that have published — a half-finished listing is never shown.",
  },
  {
    target: '[data-tour="audience"]',
    title: "Pick your side of the market",
    body: "The same page serves two audiences: people looking for counsel, and lawyers or firms building a practice. The tabs take you to each path.",
  },
  {
    target: '[data-tour="how"]',
    title: "Three ways to connect",
    body: "Find counsel, build a practice, or list a firm. Each path has its own dashboard once you sign in, so nothing here is a dead end.",
  },
  {
    target: '[data-tour="add-listing"]',
    title: "Add your listing",
    body: "Lawyers and firms create a listing from here. It goes live only after review — which is why every profile you browse is current.",
  },
];

export default function DirectoryTour() {
  const [open, setOpen] = useState(false);
  const tourRequested = useSearchParams().get("tour") === "1";

  useEffect(() => {
    if (tourRequested) {
      setOpen(true);
      return;
    }

    if (!shouldShowTour(SEEN_KEY)) return;
    if (!STEPS.some((step) => document.querySelector(step.target))) return;

    const timer = window.setTimeout(() => setOpen(true), 900);
    return () => window.clearTimeout(timer);
  }, [tourRequested]);

  if (!open) return null;

  return (
    <div className="lawyard-tour">
      <ProductTour steps={STEPS} seenKey={SEEN_KEY} onDone={() => setOpen(false)} />
    </div>
  );
}
