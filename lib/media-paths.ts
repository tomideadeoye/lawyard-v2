/**
 * The media path convention.
 *
 * One place, because an object key cannot be refactored cheaply once it is in a
 * stored URL, a cached HTML page or somebody else's bookmark. Everything public
 * lives in a single Cloudflare R2 bucket behind `MEDIA_ORIGIN`; paid and
 * entitlement-gated files stay in Supabase private buckets and do not use these
 * helpers.
 *
 * Keys are lower-case, slash-separated, and never a bare UUID. The owner and
 * the content hash are in the path so an object can be traced back to its row
 * and a duplicate recognised without opening it.
 *
 *   articles/<slug>/hero-1600.webp      article cover, wide
 *   articles/<slug>/card-800.webp       article cover, card
 *   articles/<slug>/thumb-400.webp      article cover, thumbnail
 *   articles/<slug>/inline-<sha1>.webp  image inside the body
 *   ads/<ad-id>/creative-<sha1>.webp    ad creative
 *   profiles/<user-id>/avatar-320.webp  user avatar
 *   firms/<firm-id>/gallery-<sha1>.webp firm gallery image
 *
 * Two rules that are easy to break and expensive to undo:
 *
 * 1. **A slug must never be reused for a different article.** Renaming a slug
 *    orphans its objects, which is cheap; reusing one makes the old cover serve
 *    for the new article, which is a silent content error nobody will notice.
 * 2. **The extension describes the bytes.** Everything new is WebP. A key that
 *    says `.webp` must contain WebP — the WordPress-era `.jpg` keys are the only
 *    exception and they are read-only leftovers.
 */

export const MEDIA_ORIGIN = "https://media.lawyard.org";

/** Fixed cover widths. The name encodes the width so a key is self-describing. */
export const COVER_VARIANTS = {
  hero: 1600,
  card: 800,
  thumb: 400,
} as const;

export type CoverVariant = keyof typeof COVER_VARIANTS;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA1_PATTERN = /^[0-9a-f]{40}$/;

export class MediaKeyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaKeyError";
  }
}

function requireSlug(value: string, what: string): string {
  const normalised = (value ?? "").trim().toLowerCase();
  if (!SLUG_PATTERN.test(normalised)) {
    throw new MediaKeyError(`${what} must be a lower-case hyphenated slug, got ${JSON.stringify(value)}`);
  }
  return normalised;
}

function requireUuid(value: string, what: string): string {
  const normalised = (value ?? "").trim().toLowerCase();
  if (!UUID_PATTERN.test(normalised)) {
    throw new MediaKeyError(`${what} must be a UUID, got ${JSON.stringify(value)}`);
  }
  return normalised;
}

function requireSha1(value: string, what: string): string {
  const normalised = (value ?? "").trim().toLowerCase();
  if (!SHA1_PATTERN.test(normalised)) {
    throw new MediaKeyError(`${what} must be a 40-character hex SHA-1, got ${JSON.stringify(value)}`);
  }
  return normalised;
}

/** `articles/<slug>/card-800.webp` */
export function articleCoverKey(slug: string, variant: CoverVariant): string {
  if (!(variant in COVER_VARIANTS)) {
    throw new MediaKeyError(`unknown cover variant ${JSON.stringify(variant)}`);
  }
  return `articles/${requireSlug(slug, "article slug")}/${variant}-${COVER_VARIANTS[variant]}.webp`;
}

/** `articles/<slug>/inline-<sha1>.webp` — content-addressed so the same body image is stored once. */
export function articleInlineKey(slug: string, sha1: string): string {
  return `articles/${requireSlug(slug, "article slug")}/inline-${requireSha1(sha1, "inline image hash")}.webp`;
}

/** `ads/<ad-id>/creative-<sha1>.webp` — keyed by the slot, so replacing a creative never collides with the old one. */
export function adCreativeKey(adId: string, sha1: string): string {
  return `ads/${requireUuid(adId, "ad id")}/creative-${requireSha1(sha1, "ad creative hash")}.webp`;
}

/** `profiles/<user-id>/avatar-320.webp` — one avatar per user, overwritten in place. */
export function profileAvatarKey(userId: string): string {
  return `profiles/${requireUuid(userId, "user id")}/avatar-320.webp`;
}

/** `firms/<firm-id>/gallery-<sha1>.webp` — a firm has many gallery images. */
export function firmGalleryKey(firmId: string, sha1: string): string {
  return `firms/${requireUuid(firmId, "firm id")}/gallery-${requireSha1(sha1, "gallery image hash")}.webp`;
}

/**
 * `documents/<sha1>.<ext>` — an attachment linked from an article body: a PDF, a
 * Word document, an MP4. Content-addressed because the same file is often linked
 * from several articles, and a document is never transformed the way an image is,
 * so the hash alone identifies it.
 */
export function documentKey(sha1: string, extension: string): string {
  const ext = (extension ?? "").trim().toLowerCase().replace(/^\./, "");
  if (!/^[a-z0-9]{1,8}$/.test(ext)) {
    throw new MediaKeyError(`document extension must be 1-8 alphanumeric characters, got ${JSON.stringify(extension)}`);
  }
  return `documents/${requireSha1(sha1, "document hash")}.${ext}`;
}

/** Public URL for a key. Encodes each path segment; keys never contain reserved characters. */
export function mediaUrl(key: string): string {
  const clean = (key ?? "").replace(/^\/+/, "");
  if (!clean) throw new MediaKeyError("media key is empty");
  return `${MEDIA_ORIGIN}/${clean.split("/").map(encodeURIComponent).join("/")}`;
}

/** Inverse of `mediaUrl` for keys served from our own origin; null for anything else. */
export function keyFromMediaUrl(url: string): string | null {
  if (typeof url !== "string") return null;
  const prefix = `${MEDIA_ORIGIN}/`;
  if (!url.startsWith(prefix)) return null;
  const key = url.slice(prefix.length).split("?")[0].split("#")[0];
  return key ? decodeURIComponent(key) : null;
}

/** True when a value already points at the media origin — the zero-reference gate relies on this. */
export function isMediaUrl(value: unknown): boolean {
  return typeof value === "string" && value.startsWith(`${MEDIA_ORIGIN}/`);
}
