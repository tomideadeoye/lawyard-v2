// Attachment rules for a firm inquiry, kept out of the server actions and route
// handlers so the same checks run on both sides and can be tested without a
// database or a bucket.
//
// The client validates so the person is told immediately; the server validates
// again because the client is not trusted, and Supabase Storage enforces size
// and mime a third time at the bucket. Three checks for one rule is deliberate:
// this is the only place a stranger can put a file on Lawyard.

export const ATTACHMENT_LIMITS = {
  /** Files per message. Enough for a draft, a title document and a photo of an ID. */
  maxFiles: 5,
  /** Per file. A scanned agreement is ~1–3MB; 5MB leaves room without inviting video. */
  maxFileBytes: 5 * 1024 * 1024,
  /** Per message, so five large files cannot become 25MB of the free plan. */
  maxTotalBytes: 15 * 1024 * 1024,
  /** File name shown to the firm; long enough for a real document title. */
  maxNameLength: 160,
} as const

export const BUCKET = 'inquiry-attachments'

/**
 * What a firm may receive. Documents and images of documents — not archives,
 * not executables, not anything that needs a viewer to be safe.
 */
export const ALLOWED_ATTACHMENTS: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
}

/** Shown in the form: "PDF, Word, Excel, text or an image (JPG, PNG, WEBP)". */
export const ATTACHMENT_ACCEPT = Object.keys(ALLOWED_ATTACHMENTS)
  .map((ext) => `.${ext}`)
  .join(',')

export interface IncomingFile {
  name: string
  size: number
  /** The browser's declared type. Checked against the extension, never trusted alone. */
  type?: string
}

export type AttachmentCheck = { ok: true } | { ok: false; error: string }

export function fileSize(bytes: number): string {
  // A 37-byte text file is not "0.0MB": anything under a megabyte is reported
  // in KB so a real file never looks empty.
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`
  const mb = bytes / (1024 * 1024)
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)}MB`
}

export function extensionOf(name: string): string {
  const match = /\.([a-z0-9]{1,8})$/i.exec(name.trim())
  return match ? match[1].toLowerCase() : ''
}

/** The type to store when the browser sends none (common for Office files). */
export function mimeForName(name: string): string | null {
  return ALLOWED_ATTACHMENTS[extensionOf(name)] ?? null
}

/**
 * A name safe to show and to put in a storage path: keeps letters, digits,
 * spaces, dots, dashes and underscores, collapses the rest.
 */
export function cleanFileName(name: string): string {
  const base = (name.split(/[\\/]/).pop() ?? '').trim()
  const cleaned = base.replace(/[^\p{L}\p{N}._ -]+/gu, '_').replace(/\s+/g, ' ').slice(0, ATTACHMENT_LIMITS.maxNameLength)
  return cleaned || 'attachment'
}

/** Storage object name: readable, but never taken from the client verbatim. */
export function storageName(index: number, name: string): string {
  const cleaned = cleanFileName(name)
  const ext = extensionOf(cleaned)
  const stem = (ext ? cleaned.slice(0, -(ext.length + 1)) : cleaned)
    .replace(/[^\p{L}\p{N}._ -]+/gu, '')
    .replace(/\s+/g, '-')
    .slice(0, 60) || 'file'
  return `${index + 1}-${stem}${ext ? `.${ext}` : ''}`
}

export type AttachmentSide = 'client' | 'firm'

/**
 * Storage layout: `<side>/<chamber>/<batch>/<n>-name.ext`.
 *
 * The side is in the path, not just in the database, so a client's signed
 * upload cannot be pointed at a firm's folder and the other way round. A batch
 * id is a UUID minted by the server, which is what stops one thread's file from
 * being referenced by another inquiry in the same firm.
 */
export function buildStoragePath(
  side: AttachmentSide,
  chamberId: string,
  batchId: string,
  index: number,
  name: string
): string {
  return `${side}/${chamberId}/${batchId}/${storageName(index, name)}`
}

/**
 * Every path a caller hands back must sit in the folder the server minted for
 * this side and chamber. Without this a caller could point at another firm's
 * file, or at the other side of its own conversation.
 */
export function isAttachmentPathFor(side: AttachmentSide, chamberId: string, path: string): boolean {
  if (typeof path !== 'string') return false
  const parts = path.split('/')
  if (parts.length !== 4) return false
  const [pathSide, pathChamber, pathBatch, file] = parts
  if (pathSide !== side || pathChamber !== chamberId) return false
  if (!/^[0-9a-f-]{36}$/i.test(pathBatch)) return false
  return file.length > 0 && !file.includes('..')
}

/** Validate one file's name, extension and declared type. */
export function checkFile(file: IncomingFile): AttachmentCheck {
  const name = cleanFileName(file.name)
  const ext = extensionOf(name)
  if (!ext) return { ok: false, error: `"${name}" has no file extension.` }

  const expected = ALLOWED_ATTACHMENTS[ext]
  if (!expected) {
    return {
      ok: false,
      error: `"${name}" is not a document or image we accept (PDF, Word, Excel, text, JPG, PNG, WEBP).`,
    }
  }

  const declared = (file.type ?? '').toLowerCase()
  // Some browsers send an empty type or a generic one for Office files.
  if (declared && declared !== expected && declared !== 'application/octet-stream') {
    return { ok: false, error: `"${name}" does not look like a ${ext.toUpperCase()} file.` }
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: `"${name}" is empty.` }
  }
  if (file.size > ATTACHMENT_LIMITS.maxFileBytes) {
    return {
      ok: false,
      error: `"${name}" is too large (${fileSize(file.size)}). Each file can be up to ${fileSize(ATTACHMENT_LIMITS.maxFileBytes)}.`,
    }
  }

  return { ok: true }
}

/** The whole message's files, in one place. */
export function checkAttachments(files: IncomingFile[]): AttachmentCheck {
  if (!Array.isArray(files) || files.length === 0) return { ok: true }
  if (files.length > ATTACHMENT_LIMITS.maxFiles) {
    return { ok: false, error: `You can attach up to ${ATTACHMENT_LIMITS.maxFiles} files.` }
  }

  let total = 0
  for (const file of files) {
    const result = checkFile(file)
    if (!result.ok) return result
    total += file.size
  }

  if (total > ATTACHMENT_LIMITS.maxTotalBytes) {
    return {
      ok: false,
      error: `Those files add up to ${fileSize(total)}. Keep attachments under ${fileSize(ATTACHMENT_LIMITS.maxTotalBytes)} per message.`,
    }
  }

  return { ok: true }
}
