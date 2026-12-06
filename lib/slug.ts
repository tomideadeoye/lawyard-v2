/**
 * The one slug function.
 *
 * There were two: one in `lib/articles/ingest.ts` that normalises accents, and
 * a second in the corporate-post action that silently dropped them ("Café" →
 * "caf" vs "cafe"). Two implementations of the same decision drift, and this
 * one is now load-bearing for media keys too — an image is stored at
 * `articles/<slug>/…`, so the client that uploads the cover and the server that
 * saves the post must agree on the slug character for character.
 */

const MAX_SLUG = 180;

export function slugify(value: string): string {
  return (value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG)
    .replace(/-+$/g, '')
}
