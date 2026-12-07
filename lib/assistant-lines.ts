/**
 * The retired assistant's vocabulary.
 *
 * Pure and testable: given a path and what the page turned out to be, return the
 * one line he says. No model, no network, no API key — a switch statement and a
 * bad attitude, which is the entire joke.
 *
 * He is named nowhere in the UI and never shows Microsoft's paperclip: the
 * character is ours, the format is borrowed.
 */

export interface AssistantContext {
  /** The search page rendered no results. */
  emptyResults?: boolean;
  /** A profile page shows "No reviews yet." */
  noReviews?: boolean;
  /** The page is a 404. */
  notFound?: boolean;
}

export const ASSISTANT_POKE = "Please don't.";
export const ASSISTANT_FOOTNOTE = "Assistant (Beta, 1997). Not a lawyer.";

const LINES = {
  home: "It looks like you're trying to use a legal directory. On purpose.",
  search: "It looks like you're trying to find a lawyer. Bold of you to do it in public.",
  searchEmpty:
    "It looks like you're trying to find a lawyer who doesn't exist. Have you considered lowering your standards?",
  help: "It looks like you're reading the manual. Bold.",
  pricing:
    "It looks like you're trying to spend money. May I interest you in a free tier that doesn't exist?",
  about: "It looks like you're looking for John Doe. He is the Chief Legal Engineer.",
  lawyer: "It looks like you're comparing lawyers. We don't have a comparison feature. Nobody does.",
  lawyerEmpty: "It looks like this lawyer has no reviews. Neither did I, at the end.",
  chamber: "It looks like you're looking at a law firm. They have a building. How nice for them.",
  insights: "It looks like you're reading the news. On a directory. In 1997.",
  legislation: "It looks like you're reading legislation. Voluntarily.",
  publish: "It looks like you're trying to publish. I used to publish. Once.",
  corporatePosts: "It looks like you're reading a corporate post. Somebody paid for that.",
  lens: "It looks like you're trying to learn something. I was uninstalled for less.",
  contact: "It looks like you're trying to reach a human. Brave.",
  missing: "It looks like you're trying to leave.",
  fallback: "It looks like you're browsing a legal directory. I was uninstalled for less.",
} as const;

export function assistantLine(pathname: string, context: AssistantContext = {}): string {
  const path = pathname.replace(/\/+$/, "") || "/";

  if (context.notFound) return LINES.missing;
  if (context.emptyResults && path.startsWith("/search")) return LINES.searchEmpty;
  if (context.noReviews && path.startsWith("/lawyer/")) return LINES.lawyerEmpty;

  if (path === "/") return LINES.home;
  if (path.startsWith("/search")) return LINES.search;
  if (path.startsWith("/help")) return LINES.help;
  if (path.startsWith("/pricing")) return LINES.pricing;
  if (path.startsWith("/about")) return LINES.about;
  if (path.startsWith("/lawyer/")) return LINES.lawyer;
  if (path.startsWith("/chamber/")) return LINES.chamber;
  if (path.startsWith("/insights")) return LINES.insights;
  if (path.startsWith("/knowledge/")) return LINES.insights;
  if (path.startsWith("/legislations")) return LINES.legislation;
  if (path.startsWith("/corporate-posts")) return LINES.corporatePosts;
  if (path.startsWith("/lens")) return LINES.lens;
  if (path.startsWith("/contact")) return LINES.contact;
  if (path.startsWith("/add-listing") || path.startsWith("/dashboard/publish")) return LINES.publish;

  return LINES.fallback;
}
