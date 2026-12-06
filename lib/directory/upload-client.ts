'use client'

import { createClient } from '@/lib/supabase/client'
import { BUCKET, mimeForName } from './attachments'

export interface UploadTarget {
  /** First message from a guest. */
  chamberId?: string
  /** A firm replying inside an existing thread. */
  inquiryId?: string
  side: 'client' | 'firm'
}

export interface UploadedFile {
  path: string
  name: string
  size: number
  type: string
}

/**
 * Ask the server for signed paths, then push the files straight into the
 * private bucket. The server never sees the bytes — Vercel would refuse a body
 * over 4.5MB — so it re-reads them from storage at submit and inspects them
 * there. Any failure aborts the send: a message that mentions an attachment
 * nobody can open is worse than no message.
 */
export async function uploadInquiryFiles(
  target: UploadTarget,
  files: File[],
  report: (message: string | null) => void = () => {}
): Promise<UploadedFile[]> {
  if (files.length === 0) return []

  const response = await fetch('/api/inquiry-attachments/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...target,
      files: files.map((file) => ({ name: file.name, size: file.size, type: file.type })),
    }),
  })

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(body?.error || 'The attachments could not be uploaded.')
  }

  const { uploads } = (await response.json()) as { uploads: { path: string; token: string }[] }
  const supabase = createClient()

  for (const [index, file] of files.entries()) {
    const signed = uploads[index]
    if (!signed) throw new Error('The attachments could not be uploaded.')

    report(`Uploading ${index + 1} of ${files.length}…`)
    const result = await supabase.storage
      .from(BUCKET)
      .uploadToSignedUrl(signed.path, signed.token, file, {
        contentType: file.type || mimeForName(file.name) || undefined,
      })

    if (result.error) {
      throw new Error(`"${file.name}" could not be uploaded. Please try again.`)
    }
  }

  // The bytes are in the bucket; the server has not looked at them yet. Say so,
  // because the inspection is a real second of work and silence reads as a hang.
  report(files.length > 1 ? 'Checking your files…' : 'Checking your file…')

  return files.map((file, index) => ({
    path: uploads[index].path,
    name: file.name,
    size: file.size,
    type: file.type,
  }))
}
