/**
 * Turning an uploaded file into published objects.
 *
 * The pipeline is deliberately linear and total: nothing downstream of this
 * function has to re-check whether the bytes were an image, whether metadata was
 * stripped, or whether the path followed the convention. If it returns, the
 * objects are ready to write and the manifest is what the database should store.
 *
 * Pure by design — no network. `publishObjects()` does the writing, which keeps
 * this testable with plain buffers and no bucket.
 */

import crypto from "node:crypto";
/**
 * sharp is a native module: its binary and the libvips shared object it loads
 * are platform-specific, and importing it eagerly means every server entry that
 * touches this file pays for that load — including pages that only re-export an
 * upload action. A missing binary then turns a marketing page into a 500.
 *
 * Loading it on first use keeps that failure where it belongs: at upload time,
 * with a message about the file, not about the platform.
 */
type Sharp = typeof import("sharp").default;
let sharpInstance: Sharp | null = null;

async function loadSharp(): Promise<Sharp> {
  if (!sharpInstance) {
    const loaded = await import("sharp");
    sharpInstance = (loaded.default ?? loaded) as Sharp;
  }
  return sharpInstance;
}

import { detectFormat, describeNonImage, mimeFor, type MediaFormat } from "./detect";
import {
  COVER_VARIANTS,
  adCreativeKey,
  articleCoverKey,
  articleInlineKey,
  firmGalleryKey,
  mediaUrl,
  profileAvatarKey,
  type CoverVariant,
} from "../media-paths";

/** Originals may be large; derivatives are bounded by their own widths. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Derivative width ceilings for the single-object kinds. */
const SINGLE_WIDTH = { "article-inline": 1600, "ad-creative": 2000, "profile-avatar": 320, "firm-gallery": 1600 } as const;

const WEBP = { quality: 82, effort: 4 } as const;

export type IngestTarget =
  | { kind: "article-cover"; slug: string }
  | { kind: "article-inline"; slug: string }
  | { kind: "ad-creative"; adId: string }
  | { kind: "profile-avatar"; userId: string }
  | { kind: "firm-gallery"; firmId: string };

export interface IngestRequest {
  bytes: Buffer;
  /** The type the client claimed. Used only to catch a mismatch, never trusted. */
  declaredType?: string | null;
  alt: string;
  target: IngestTarget;
  /**
   * How strict the decoder is. `error` (the default) refuses a source libvips
   * considers damaged; `none` accepts it, which is what a browser does. The
   * migration needs the lenient setting for 22 covers whose JPEGs on the old
   * host end before their end-of-image marker — they render today, and moving
   * them must not be the moment they disappear.
   */
  failOn?: "error" | "none";
}

export interface MediaVariant {
  /** `hero` / `card` / `thumb` for covers, otherwise the kind itself. */
  variant: string;
  key: string;
  url: string;
  width: number;
  height: number;
  bytes: number;
  contentType: string;
}

export interface MediaManifest {
  sha1: string;
  sourceFormat: MediaFormat;
  sourceBytes: number;
  width: number;
  height: number;
  alt: string;
  variants: MediaVariant[];
}

export interface IngestObject {
  key: string;
  body: Buffer;
  contentType: string;
}

export interface IngestResult {
  manifest: MediaManifest;
  objects: IngestObject[];
  /** Every successful upload also gets the pre-encoded manifest for the caller to persist. */
}

export type IngestErrorCode =
  | "empty"
  | "too-large"
  | "not-an-image"
  | "type-mismatch"
  | "missing-alt"
  | "alt-too-long"
  | "unreadable"
  | "unavailable";

export class IngestError extends Error {
  readonly code: IngestErrorCode;
  readonly status: number;

  constructor(code: IngestErrorCode, message: string, status = 400) {
    super(message);
    this.name = "IngestError";
    this.code = code;
    this.status = status;
  }
}

function requireAlt(alt: unknown): string {
  const value = typeof alt === "string" ? alt.trim() : "";
  if (!value) {
    throw new IngestError("missing-alt", "Alt text is required — an image without one is an accessibility and SEO defect no later pass can invent");
  }
  if (value.length > 300) {
    throw new IngestError("alt-too-long", "Alt text must be 300 characters or fewer");
  }
  return value;
}

/**
 * Encode one derivative. `rotate()` with no argument applies the EXIF orientation
 * and then discards it; sharp drops all other metadata unless `withMetadata()`
 * is called, so the output carries no camera, GPS or software tags.
 */
async function encode(
  source: Buffer,
  width: number,
  failOn: "error" | "none"
): Promise<{ body: Buffer; width: number; height: number }> {
  const { data, info } = await (await loadSharp())(source, { failOn })
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .webp(WEBP)
    .toBuffer({ resolveWithObject: true });
  return { body: data, width: info.width, height: info.height };
}

export async function ingestImage(request: IngestRequest): Promise<IngestResult> {
  const { bytes } = request;
  const failOn = request.failOn ?? "error";

  if (!bytes || bytes.length === 0) throw new IngestError("empty", "No file provided");
  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new IngestError("too-large", `File is too large (max ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)}MB)`);
  }

  const detected = detectFormat(bytes);
  if (!detected) {
    const what = describeNonImage(bytes);
    throw new IngestError(
      "not-an-image",
      what
        ? `That file is ${what}, not a JPEG, PNG, WebP, AVIF, GIF or BMP image`
        : "That file is not a JPEG, PNG, WebP, AVIF, GIF or BMP image"
    );
  }

  // A declared type is optional, but when present it must agree with the bytes.
  const declared = (request.declaredType ?? "").toLowerCase();
  if (declared && declared !== "application/octet-stream" && declared !== detected.mime) {
    throw new IngestError("type-mismatch", `The file says ${declared} but its bytes are ${detected.mime}`);
  }

  const alt = requireAlt(request.alt);

  let sourceMeta: { width?: number; height?: number };
  let decoder: Sharp;
  try {
    decoder = await loadSharp();
  } catch (error) {
    // A missing native binary is an infrastructure fault, not a bad file. Saying
    // "the image could not be decoded" here would send whoever reads the error
    // hunting for a corrupt upload that does not exist.
    throw new IngestError(
      "unavailable",
      `The image service is unavailable on this deployment: ${error instanceof Error ? error.message : String(error)}`,
      503
    );
  }
  try {
    sourceMeta = await decoder(bytes, { failOn }).metadata();
  } catch {
    throw new IngestError("unreadable", "The image could not be decoded");
  }
  if (!sourceMeta.width || !sourceMeta.height) throw new IngestError("unreadable", "The image has no readable dimensions");

  const sha1 = crypto.createHash("sha1").update(bytes).digest("hex");
  const objects: IngestObject[] = [];
  const variants: MediaVariant[] = [];

  const push = (variant: string, key: string, encoded: { body: Buffer; width: number; height: number }) => {
    objects.push({ key, body: encoded.body, contentType: "image/webp" });
    variants.push({
      variant,
      key,
      url: mediaUrl(key),
      width: encoded.width,
      height: encoded.height,
      bytes: encoded.body.length,
      contentType: "image/webp",
    });
  };

  switch (request.target.kind) {
    case "article-cover": {
      for (const variant of Object.keys(COVER_VARIANTS) as CoverVariant[]) {
        const encoded = await encode(bytes, COVER_VARIANTS[variant], failOn);
        push(variant, articleCoverKey(request.target.slug, variant), encoded);
      }
      break;
    }
    case "article-inline": {
      const encoded = await encode(bytes, SINGLE_WIDTH["article-inline"], failOn);
      push("inline", articleInlineKey(request.target.slug, sha1), encoded);
      break;
    }
    case "ad-creative": {
      const encoded = await encode(bytes, SINGLE_WIDTH["ad-creative"], failOn);
      push("creative", adCreativeKey(request.target.adId, sha1), encoded);
      break;
    }
    case "profile-avatar": {
      const encoded = await encode(bytes, SINGLE_WIDTH["profile-avatar"], failOn);
      push("avatar", profileAvatarKey(request.target.userId), encoded);
      break;
    }
    case "firm-gallery": {
      const encoded = await encode(bytes, SINGLE_WIDTH["firm-gallery"], failOn);
      push("gallery", firmGalleryKey(request.target.firmId, sha1), encoded);
      break;
    }
  }

  return {
    manifest: {
      sha1,
      sourceFormat: detected.format,
      sourceBytes: bytes.length,
      width: sourceMeta.width,
      height: sourceMeta.height,
      alt,
      variants,
    },
    objects,
  };
}

/** Re-exported so a caller does not have to reach for the mime table itself. */
export { mimeFor };
