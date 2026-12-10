/**
 * Attachments: the PDFs, Word documents and videos that articles link to.
 *
 * Images get converted and resized; a document is moved as-is. The only thing
 * worth checking is that the bytes are the kind of file the URL claims, because
 * these come from an old site and a wrong content type turns "download the
 * judgment" into "the browser opened a text file".
 *
 * Content-addressed, so a circular linked from six articles is stored once.
 */

import crypto from "node:crypto";

import { detectFormat } from "./detect";
import { documentKey, mediaUrl } from "../media-paths";

export class DocumentError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = "DocumentError";
    this.code = code;
  }
}

/** Bigger than any image we accept: a scanned judgment can be tens of megabytes. */
export const MAX_DOCUMENT_BYTES = 40 * 1024 * 1024;

export interface IngestDocumentRequest {
  bytes: Buffer;
  /** The source URL, used only to learn the claimed extension. */
  sourceUrl: string;
}

export interface IngestedDocument {
  key: string;
  url: string;
  sha1: string;
  bytes: number;
  extension: string;
  contentType: string;
  /** The format actually found in the bytes, which may differ from the extension. */
  detected: string;
}

const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip",
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function extensionOf(sourceUrl: string): string {
  const path = sourceUrl.split("?")[0].split("#")[0];
  const match = path.match(/\.([A-Za-z0-9]{1,8})$/);
  return (match?.[1] ?? "").toLowerCase();
}

function startsWith(bytes: Buffer, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

function ascii(bytes: Buffer, offset: number, length: number): string {
  if (bytes.length < offset + length) return "";
  return bytes.subarray(offset, offset + length).toString("latin1");
}

/**
 * What the bytes are, independent of the suffix. Only the containers we expect
 * from the archive are recognised: anything else is refused rather than served
 * from our origin with a guessed content type.
 */
function detectKind(bytes: Buffer): { kind: string; extension: string } | null {
  if (ascii(bytes, 0, 5) === "%PDF-") return { kind: "pdf", extension: "pdf" };

  // OLE2 compound file: legacy .doc/.xls/.ppt.
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    return { kind: "ole2", extension: "doc" };
  }

  // ZIP container: .docx/.xlsx/.pptx are zips with a different inner structure.
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return { kind: "zip", extension: "zip" };

  // ISO base media (MP4/M4V): `ftyp` box at offset 4.
  if (ascii(bytes, 4, 4) === "ftyp") return { kind: "mp4", extension: "mp4" };

  const image = detectFormat(bytes);
  if (image) return { kind: image.format, extension: image.format === "jpeg" ? "jpg" : image.format };

  return null;
}

export function ingestDocument(request: IngestDocumentRequest): IngestedDocument {
  const { bytes, sourceUrl } = request;

  if (!bytes || bytes.length === 0) throw new DocumentError("No file provided", "empty");
  if (bytes.length > MAX_DOCUMENT_BYTES) {
    throw new DocumentError(`File is too large (max ${Math.round(MAX_DOCUMENT_BYTES / 1024 / 1024)}MB)`, "too-large");
  }

  const claimed = extensionOf(sourceUrl);
  const detected = detectKind(bytes);
  if (!detected) {
    throw new DocumentError("That file is not a PDF, Office document, video or image", "not-a-document");
  }

  // A .docx is a ZIP; a .zip is also a ZIP. Prefer the claimed extension when it
  // is consistent with the container, so the content type matches the link text.
  const extension =
    detected.kind === "zip" && ["docx", "xlsx", "pptx", "zip"].includes(claimed)
      ? claimed
      : detected.kind === "ole2" && ["doc", "xls", "ppt"].includes(claimed)
        ? claimed
        : detected.kind === "mp4" && ["mp4", "m4v"].includes(claimed)
          ? claimed
          : detected.extension;

  const contentType = CONTENT_TYPES[extension] ?? "application/octet-stream";
  const sha1 = crypto.createHash("sha1").update(bytes).digest("hex");
  const key = documentKey(sha1, extension);

  return {
    key,
    url: mediaUrl(key),
    sha1,
    bytes: bytes.length,
    extension,
    contentType,
    detected: detected.kind,
  };
}
