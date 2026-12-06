'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { uploadAdCreative } from '@/app/admin/actions'

/**
 * Replace a creative without touching a URL field.
 *
 * The upload is the only path that guarantees the file is an image, carries no
 * metadata, and lives on the media origin — a pasted `wp-content` URL is refused
 * by the action behind this button.
 */
export function AdCreativeUpload({ adId, defaultAlt }: { adId: string; defaultAlt?: string | null }) {
  const router = useRouter()
  const [alt, setAlt] = useState(defaultAlt ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fileInput = form.elements.namedItem('image') as HTMLInputElement | null
    if (!fileInput?.files?.length) {
      setError('Choose an image first')
      return
    }
    if (!alt.trim()) {
      setError('Alt text is required')
      return
    }

    setError(null)
    setBusy(true)
    setDone(false)

    const data = new FormData()
    data.set('id', adId)
    data.set('alt', alt.trim())
    data.set('image', fileInput.files[0])

    try {
      const result = await uploadAdCreative(data)
      if (!result.ok) {
        setError(result.error ?? 'Upload failed')
        return
      }
      setDone(true)
      form.reset()
      router.refresh()
    } catch {
      setError('Upload failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-3 rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-2">
        Replace creative — upload converts to WebP and sets the size
      </p>
      <div className="flex flex-col gap-2 md:flex-row md:items-end">
        <div className="flex-1">
          <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1" htmlFor={`alt-${adId}`}>
            Alt text
          </label>
          <input
            id={`alt-${adId}`}
            value={alt}
            onChange={(event) => setAlt(event.target.value)}
            maxLength={300}
            placeholder="What the banner shows"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1" htmlFor={`file-${adId}`}>
            Image
          </label>
          <input
            id={`file-${adId}`}
            name="image"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/avif"
            className="block w-full text-xs text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-slate-900 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-slate-900 text-white text-xs font-semibold px-3 py-2 disabled:opacity-50"
        >
          {busy ? 'Uploading…' : 'Upload'}
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      {done && <p className="mt-2 text-xs text-emerald-700">Creative replaced.</p>}
    </form>
  )
}
