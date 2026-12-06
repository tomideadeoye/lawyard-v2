import { createServiceRoleClient } from '@/lib/supabase/server'
import { reportQuery } from '@/lib/supabase/report'
import {
  ATTACHMENT_LIMITS,
  BUCKET,
  ALLOWED_ATTACHMENTS,
  checkAttachments,
  cleanFileName,
  extensionOf,
  isAttachmentPathFor,
  megabytes,
  type IncomingFile,
} from './attachments'

/**
 * Turn the paths a browser sends back into attachment rows.
 *
 * The browser uploaded straight to the bucket, so between "signed" and
 * "submitted" the only truth is what storage says exists. Every claim is
 * checked against the bucket: the object must be there, in this chamber's
 * folder, with a size within the cap. Nothing the client says about its own
 * file is taken on faith — a 4.9MB limit is only a limit if the server counts.
 */

export interface SubmittedAttachment extends IncomingFile {
  path: string
}

export interface VerifiedAttachmentRow {
  file_name: string
  mime_type: string | null
  size_bytes: number
  storage_path: string
}

export type VerifyResult =
  | { ok: true; rows: VerifiedAttachmentRow[] }
  | { ok: false; error: string }

export async function verifySubmittedAttachments(
  chamberId: string,
  submitted: SubmittedAttachment[] | undefined
): Promise<VerifyResult> {
  if (!Array.isArray(submitted) || submitted.length === 0) return { ok: true, rows: [] }

  const check = checkAttachments(
    submitted.map((file) => ({ name: file.name, size: file.size, type: file.type }))
  )
  if (!check.ok) return { ok: false, error: check.error }

  for (const file of submitted) {
    if (!isAttachmentPathFor(chamberId, file.path)) {
      return { ok: false, error: 'An attachment was uploaded to the wrong place.' }
    }
  }

  const admin = createServiceRoleClient()

  // One listing per batch folder, not per file.
  const folders = [...new Set(submitted.map((file) => file.path.split('/').slice(0, 3).join('/')))]
  const sizes = new Map<string, number>()

  for (const folder of folders) {
    const { data: objects, error } = await admin.storage.from(BUCKET).list(folder, { limit: 100 })
    if (reportQuery('inquiry attachments: list folder', error, { folder })) {
      return { ok: false, error: 'The attachments could not be checked. Please try again.' }
    }
    for (const object of objects ?? []) {
      const size = (object.metadata as { size?: number } | null)?.size
      if (typeof size === 'number') sizes.set(`${folder}/${object.name}`, size)
    }
  }

  const rows: VerifiedAttachmentRow[] = []
  let total = 0

  for (const file of submitted) {
    const actual = sizes.get(file.path)
    if (actual === undefined) {
      return { ok: false, error: 'One of the attachments did not finish uploading. Please try again.' }
    }
    if (actual <= 0) return { ok: false, error: 'One of the attachments is empty.' }
    if (actual > ATTACHMENT_LIMITS.maxFileBytes) {
      return {
        ok: false,
        error: `One of the attachments is too large (${megabytes(actual)}). Each file can be up to ${megabytes(ATTACHMENT_LIMITS.maxFileBytes)}.`,
      }
    }

    total += actual
    if (total > ATTACHMENT_LIMITS.maxTotalBytes) {
      return {
        ok: false,
        error: `Those files add up to more than ${megabytes(ATTACHMENT_LIMITS.maxTotalBytes)}.`,
      }
    }

    const fileName = cleanFileName(file.name)
    rows.push({
      file_name: fileName,
      mime_type: ALLOWED_ATTACHMENTS[extensionOf(fileName)] ?? null,
      size_bytes: actual,
      storage_path: file.path,
    })
  }

  return { ok: true, rows }
}

/** Remove objects for a set of paths. Used when a save fails after upload. */
export async function removeUploadedObjects(paths: string[]): Promise<void> {
  if (paths.length === 0) return
  const admin = createServiceRoleClient()
  const result = await admin.storage.from(BUCKET).remove(paths)
  reportQuery('inquiry attachments: remove uploads', result.error)
}
