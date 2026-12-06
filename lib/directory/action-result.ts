/**
 * The shape every directory action returns when it can fail for a reason the
 * person in front of the form needs to read.
 *
 * A thrown error does not survive the trip in a production build: Next.js
 * replaces the message with a digest, so "this PDF contains scripts" reaches
 * the sender as "something went wrong". Rejections that are part of normal use
 * — a blocked phone number, a bad file, a stale link — are returned instead,
 * and the caller shows them.
 */

export type ActionResult = { ok: true } | { ok: false; message: string };

export function failure(message: string): ActionResult {
  return { ok: false, message };
}

/**
 * Turn an action result back into an exception for the caller's local catch,
 * so a form keeps one error state instead of two.
 */
export function unwrap(result: ActionResult) {
  if (!result.ok) throw new Error(result.message);
  return result;
}

export function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
