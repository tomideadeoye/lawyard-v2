/**
 * Image helpers for article covers.
 *
 * The WordPress migration produced a handful of values that are neither a URL
 * nor empty ("{}"), which render as a broken image icon. Every surface that
 * paints a cover goes through `coverUrl()` so a bad value degrades to the
 * designed placeholder instead of a broken box.
 *
 * Object keys for anything new are built by `lib/media-paths.ts` — this module
 * only decides how a stored value is painted. Do not hand-write a
 * `media.lawyard.org` path here.
 */
export { isMediaUrl, mediaUrl } from "./media-paths";

export function coverUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

/** Neutral cover placeholder — a grey wash, not a photo of something unrelated. */
export const COVER_PLACEHOLDER =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e7e5e4"/><stop offset="1" stop-color="#d6d3d1"/></linearGradient></defs><rect width="800" height="500" fill="url(#g)"/></svg>'
  );

export function coverSrc(value: unknown): string {
  return coverUrl(value) ?? COVER_PLACEHOLDER;
}

/**
 * Video rows store their source in `media_url`, sometimes twice separated by a
 * pipe ("url|url") because the WordPress import kept both the audio and the
 * video reference. There is no image column, so a thumbnail has to be derived
 * from the provider — YouTube is the only one in the archive.
 */
export function videoSourceUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const first = value.split("|")[0]?.trim();
  return first && /^https?:\/\//i.test(first) ? first : null;
}

export function youtubeId(value: unknown): string | null {
  const source = videoSourceUrl(value);
  if (!source) return null;
  const match =
    source.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/i) ??
    null;
  return match ? match[1] : null;
}

/** Cover for a video row: YouTube poster when derivable, designed placeholder otherwise. */
export function videoThumb(value: unknown): string {
  const id = youtubeId(value);
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : COVER_PLACEHOLDER;
}
