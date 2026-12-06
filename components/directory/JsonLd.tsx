/**
 * Renders schema.org JSON-LD.
 *
 * `JSON.stringify` alone is not enough inside a `<script>`: a string ending in
 * `</script>` would close the tag early, so `<` is escaped to its unicode form.
 * That is still valid JSON and still parses as the same string.
 */
export default function JsonLd({ data }: { data: Record<string, unknown> | null | undefined }) {
  if (!data) return null;
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
