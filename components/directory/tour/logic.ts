/**
 * Pure logic for the tour — no React, no DOM assumptions. Kept separate so it
 * can be unit-tested and reasoned about on its own.
 */

export function clampIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return Math.max(0, Math.min(index, length - 1));
}

export function nextIndex(index: number, length: number): number {
  return clampIndex(index + 1, length);
}

export function prevIndex(index: number, length: number): number {
  return clampIndex(index - 1, length);
}

export function isLastIndex(index: number, length: number): boolean {
  return length > 0 && index >= length - 1;
}

/**
 * Keep only the steps whose target actually exists in the DOM. This is what
 * lets the same step list work across views that mount different panels.
 */
export function resolveSteps<S extends { target: string }>(
  steps: readonly S[],
  hasTarget: (selector: string) => boolean,
): S[] {
  return steps.filter((step) => hasTarget(step.target));
}

export interface SeenStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStore(): SeenStore | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function hasSeen(key: string, store: SeenStore | null = defaultStore()): boolean {
  if (!store) return false;
  try {
    return store.getItem(key) === '1';
  } catch {
    return false;
  }
}

export function markSeen(key: string, store: SeenStore | null = defaultStore()): void {
  if (!store) return;
  try {
    store.setItem(key, '1');
  } catch {
    /* ignore — storage may be unavailable in private mode */
  }
}

export function clearSeen(key: string, store: SeenStore | null = defaultStore()): void {
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Convenience: should an auto-start tour run for this key? */
export function shouldShowTour(key: string, store: SeenStore | null = defaultStore()): boolean {
  return !hasSeen(key, store);
}
