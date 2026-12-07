/**
 * What the bytes actually are.
 *
 * `File.type` is a string the client chose. A file renamed `report.exe` sent as
 * `image/jpeg` would sail through a `startsWith('image/')` check and land in a
 * public bucket. The only trustworthy signal is the first few bytes, so this is
 * the single gate every upload passes before anything else looks at it.
 */

export type MediaFormat = "jpeg" | "png" | "webp" | "avif" | "gif" | "bmp";

export interface DetectedFormat {
  format: MediaFormat;
  mime: string;
}

const MIME: Record<MediaFormat, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
  bmp: "image/bmp",
};

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  if (bytes.length < offset + length) return "";
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}

/**
 * Identify an image from its leading bytes. Returns null for anything else,
 * including SVG (a script-carrying XML document, not a picture).
 *
 * GIF and BMP are accepted because the archive contains them — 65 covers are
 * GIF and one is BMP. Both are raster formats a decoder flattens to pixels; the
 * derivatives are WebP, so an animated GIF becomes its first frame. What the
 * gate refuses is anything that can carry executable behaviour: SVG, HTML,
 * PDF, archives and binaries.
 */
export function detectFormat(bytes: Uint8Array): DetectedFormat | null {
  if (!bytes || bytes.length < 12) return null;

  // JPEG: SOI then a marker byte.
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { format: "jpeg", mime: MIME.jpeg };

  // PNG: exact 8-byte signature.
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { format: "png", mime: MIME.png };
  }

  // WebP: RIFF container with a WEBP form type.
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    return { format: "webp", mime: MIME.webp };
  }

  // AVIF: ISO-BMFF, box type `ftyp` at offset 4, brand `avif` or `avis`.
  if (ascii(bytes, 4, 4) === "ftyp") {
    const brand = ascii(bytes, 8, 4);
    if (brand === "avif" || brand === "avis") return { format: "avif", mime: MIME.avif };
  }

  // GIF: `GIF87a` or `GIF89a`.
  const gifHeader = ascii(bytes, 0, 6);
  if (gifHeader === "GIF87a" || gifHeader === "GIF89a") return { format: "gif", mime: MIME.gif };

  // BMP: `BM`, then four zero bytes of reserved space. Two bytes alone are too
  // weak a signature, so the reserved field has to be empty as well.
  if (ascii(bytes, 0, 2) === "BM" && startsWith(bytes, [0, 0, 0, 0], 6)) {
    return { format: "bmp", mime: MIME.bmp };
  }

  return null;
}

/** Executable and archive signatures, only used to give the rejection a useful reason. */
export function describeNonImage(bytes: Uint8Array): string | null {
  if (startsWith(bytes, [0x4d, 0x5a])) return "a Windows executable";
  if (startsWith(bytes, [0x7f, 0x45, 0x4c, 0x46])) return "an ELF binary";
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return "a ZIP archive";
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return "a PDF";
  const head = ascii(bytes, 0, 5).toLowerCase();
  if (head.startsWith("<?xml") || head.startsWith("<svg")) return "an SVG document";
  return null;
}

export function isAcceptedMime(mime: string | undefined | null): boolean {
  return Object.values(MIME).includes((mime ?? "").toLowerCase());
}

export function mimeFor(format: MediaFormat): string {
  return MIME[format];
}
