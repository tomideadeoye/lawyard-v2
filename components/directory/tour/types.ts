/**
 * Tour primitives — config-driven interaction layer.
 *
 * The whole point of this module is that it is *extractable*: nothing here
 * knows about any particular product. You pass an array of steps (a CSS
 * selector + title + body per step), mark real elements with `data-tour`
 * targets, and the components do the rest.
 */

export interface TourStep {
  /** CSS selector for the element to spotlight, e.g. `[data-tour="readiness"]`. */
  target: string;
  title: string;
  body: string;
}

export interface TourOptions {
  /**
   * localStorage key used to remember the tour was seen. Omit to never
   * auto-persist (the host controls when it shows).
   */
  seenKey?: string;
  /** How many times to retry resolving targets (panels often mount async). */
  resolveRetries?: number;
  /** Delay between target-resolution retries, in ms. */
  resolveIntervalMs?: number;
  /** Called when the tour closes via Done or Skip. */
  onDone?: () => void;
  /** Scroll each target into view before spotlighting it. Default: true. */
  autoScroll?: boolean;
}
