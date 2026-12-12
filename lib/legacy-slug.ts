/**
 * Reading a fourteen-year-old URL.
 *
 * WordPress stored a slug by percent-encoding whatever the editor typed, and the
 * import preserved that encoding inconsistently. The same article can therefore
 * be stored three ways:
 *
 *   serap-drags-cbn-to-court-over-6-23m-election-funds-and-%e2%82%a61-63tn…
 *   buratai-files-e282a61-billion-defamation-suit…
 *   court-summons-dino-melaye-over-alleged-multi‑year…
 *
 * The first keeps the escape, the second keeps the hex but lost the `%`, and the
 * third keeps the character. A reader following an old link sends the decoded
 * form (`₦`, `‑`), which matches none of them exactly — 6% of the archive, on the
 * sample that found this.
 *
 * So matching happens on a *key*: everything that is not a letter or a digit is
 * dropped, and the leaked hex sequences are dropped with it. `loosePattern`
 * builds the SQL side of the same idea — split on the odd character, join with a
 * wildcard — so the lookup still uses the slug index instead of scanning 11k rows.
 */

/** Characters that a WordPress slug may carry and a reader's URL will decode to. */
const ODD = /[₦£–—‘’“”\u2011\u00a0]/;

/** Percent escapes, and the hex that survived a decode (`%e2%82%a6` → `e282a6`). */
const ESCAPES = /%[0-9a-f]{2}/gi;
const LEAKED_HEX = /(?:e2(?:82a6|8091|8093|8094|8098|8099|80a6)|c2(?:a3|a0))/gi;

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** The comparable form: letters and digits only, with encoding noise removed. */
export function looseKey(value: string): string {
  return decode(value).toLowerCase().replace(ESCAPES, "").replace(LEAKED_HEX, "").replace(/[^a-z0-9]/g, "");
}

/**
 * A SQL `ilike` pattern for a slug that contains an odd character, or null when
 * the slug is plain ASCII and therefore needs no fuzzy pass.
 *
 * `serap-…-and-₦1-63tn` becomes `serap-…-and-%1-63tn`, which matches the stored
 * `…-and-%e2%82%a61-63tn` and `…-and-e282a61-63tn` alike.
 */
export function loosePattern(value: string): string | null {
  const decoded = decode(value);
  if (!ODD.test(decoded)) return null;
  const parts = decoded.split(ODD).filter(Boolean);
  if (parts.length < 2) return null;
  const pattern = parts.map((part) => part.replace(/%/g, "")).join("%");
  // A pattern that is mostly wildcard matches everything and helps nobody.
  return pattern.replace(/%/g, "").length >= 8 ? pattern : null;
}
