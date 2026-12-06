/**
 * Structural inspection for an uploaded document.
 *
 * This is not antivirus. It is the layer that stops the obvious weaponised file
 * before it reaches a firm's inbox, and it is honest about what it cannot see:
 *
 *   * a PDF carrying JavaScript, an auto-action, an embedded file or a launch
 *     instruction is refused — those are the mechanics of a malicious PDF, and
 *     a genuine draft agreement has no use for any of them;
 *   * an Office file carrying a macro project is refused — the macro is the
 *     payload, and a document sent to a law firm to be read does not need one;
 *   * a file whose bytes contradict its extension is refused, which is what a
 *     renamed executable looks like.
 *
 * When a scanning service is configured (CLOUDMERSIVE_API_KEY, or a ClamAV HTTP
 * endpoint in CLAMAV_SCAN_URL) the file is sent to it as well, and a scanner
 * that fails closed rejects the upload rather than letting it through. Without
 * one, only the structural checks run, and that is stated in the log so nobody
 * mistakes this for a virus scan.
 */

// Deliberately narrow: /OpenAction and /AA are ordinary in benign files (an
// initial view, a form field action), and anything they can trigger still needs
// /JS or /Launch, which are caught. Blocking the carriers instead of the
// payload would reject half the scans that come off a phone.
const PDF_DANGER = [
  /\/JavaScript\b/,
  /\/JS\b/,
  /\/Launch\b/,
  /\/EmbeddedFile\b/,
  /\/RichMedia\b/,
  /\/XFA\b/,
]

const OFFICE_MACRO = [
  /vbaProject\.bin/i,
  /vbaData\.xml/i,
  /\/Macros\b/i,
  // OLE container stream names are UTF-16LE: "Macros", "VBA", "_VBA_PROJECT".
  /M\x00a\x00c\x00r\x00o\x00s\x00/i,
  /V\x00B\x00A\x00/i,
]

export type ScanResult = { ok: true } | { ok: false; reason: string }

/** Bytes that must be present for each extension family. */
function magicMatches(ext: string, bytes: Buffer): boolean {
  const startsWith = (...sig: number[]) => sig.every((value, index) => bytes[index] === value)

  switch (ext) {
    case 'pdf':
      return bytes.subarray(0, 5).toString('latin1') === '%PDF-'
    case 'doc':
    case 'xls':
      // OLE compound file
      return startsWith(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)
    case 'docx':
    case 'xlsx':
      return startsWith(0x50, 0x4b, 0x03, 0x04)
    case 'jpg':
    case 'jpeg':
      return startsWith(0xff, 0xd8, 0xff)
    case 'png':
      return startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
    case 'webp':
      return (
        bytes.subarray(0, 4).toString('latin1') === 'RIFF' &&
        bytes.subarray(8, 12).toString('latin1') === 'WEBP'
      )
    case 'txt':
      // No magic. A text file with null bytes is not text.
      return !bytes.subarray(0, 1024).includes(0)
    default:
      return false
  }
}

/**
 * Does this file look like what it claims to be, and does it carry the
 * mechanisms used by weaponised documents?
 */
export function inspectAttachment(bytes: Buffer, extension: string): ScanResult {
  const ext = extension.toLowerCase()

  if (bytes.length === 0) return { ok: false, reason: 'The file is empty.' }
  if (!magicMatches(ext, bytes)) {
    return { ok: false, reason: 'The file contents do not match its name.' }
  }

  if (ext === 'pdf') {
    // Only a header check above; the dangerous names can be anywhere, so scan
    // the whole file as latin1. Object streams are compressed, which is why a
    // clean scan is evidence of nothing — the AV hook is the real guarantee.
    const body = bytes.toString('latin1')
    for (const pattern of PDF_DANGER) {
      if (pattern.test(body)) {
        return { ok: false, reason: 'This PDF contains scripts or embedded actions, which we do not accept.' }
      }
    }
  }

  if (ext === 'doc' || ext === 'xls' || ext === 'docx' || ext === 'xlsx') {
    // Entry names live in plain text in the zip/OLE directory, so a macro
    // project is visible without unpacking anything.
    const body = bytes.toString('latin1')
    for (const pattern of OFFICE_MACRO) {
      if (pattern.test(body)) {
        return { ok: false, reason: 'This document contains macros, which we do not accept.' }
      }
    }
  }

  return { ok: true }
}

/**
 * Optional external scanner. Returns null when none is configured, so the
 * caller can record that only the structural pass ran.
 */
export async function scanWithService(bytes: Buffer, fileName: string): Promise<ScanResult | null> {
  const cloudmersive = process.env.CLOUDMERSIVE_API_KEY
  if (cloudmersive) {
    try {
      const form = new FormData()
      form.append('inputFile', new Blob([new Uint8Array(bytes)]), fileName)
      const response = await fetch('https://api.cloudmersive.com/virus/scan/file', {
        method: 'POST',
        headers: { Apikey: cloudmersive },
        body: form,
      })
      if (!response.ok) {
        console.error('[attachment scan] Cloudmersive responded', response.status)
        return { ok: false, reason: 'The file could not be scanned. Please try again.' }
      }
      const result = (await response.json()) as { CleanResult?: boolean; FoundViruses?: unknown[] }
      if (result.CleanResult === false) {
        return { ok: false, reason: 'This file was flagged by the scanner.' }
      }
      return { ok: true }
    } catch (error) {
      console.error('[attachment scan] Cloudmersive failed:', error)
      return { ok: false, reason: 'The file could not be scanned. Please try again.' }
    }
  }

  const clamav = process.env.CLAMAV_SCAN_URL
  if (clamav) {
    try {
      const response = await fetch(clamav, { method: 'POST', body: new Uint8Array(bytes) })
      const verdict = await response.text()
      if (!response.ok || /FOUND/i.test(verdict)) {
        return { ok: false, reason: 'This file was flagged by the scanner.' }
      }
      return { ok: true }
    } catch (error) {
      console.error('[attachment scan] ClamAV failed:', error)
      return { ok: false, reason: 'The file could not be scanned. Please try again.' }
    }
  }

  return null
}
