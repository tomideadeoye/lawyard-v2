/**
 * Class-name join for the tour module.
 *
 * Kept here rather than imported from `@merislabs/ui` so the module is self-contained: it is the
 * only consumer, and a UI dependency for six lines is a repo dependency for six lines.
 */
export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}
