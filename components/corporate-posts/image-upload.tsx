'use client'

import { useState, useRef } from 'react'
import { Upload, X } from 'lucide-react'

interface ImageUploadProps {
  onUpload: (url: string) => void
  /** Slug the object will be stored under. Empty until the post has a title. */
  slug: string
  currentUrl?: string
  defaultAlt?: string
}

/**
 * Cover upload. The server decides whether the bytes are an image, strips
 * metadata and builds the WebP derivatives; this component only collects the
 * file and the alt text it refuses to let you skip.
 */
export function ImageUpload({ onUpload, slug, currentUrl, defaultAlt }: ImageUploadProps) {
  const [preview, setPreview] = useState<string | null>(currentUrl || null)
  const [alt, setAlt] = useState(defaultAlt ?? '')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const ready = slug.trim().length > 0

  async function handleFile(file: File) {
    if (!ready) {
      setError('Add a title first — the image is stored under the post slug')
      return
    }
    if (!alt.trim()) {
      setError('Describe the image first. Alt text is required.')
      return
    }

    setError(null)
    setUploading(true)

    const formData = new FormData()
    formData.set('image', file)
    formData.set('alt', alt.trim())
    formData.set('kind', 'article-cover')
    formData.set('slug', slug)

    try {
      const res = await fetch('/api/upload/corporate-posts', { method: 'POST', body: formData })
      const data = await res.json()

      if (!res.ok || data.error) {
        setError(data.error ?? 'Upload failed. Try again.')
        return
      }

      setPreview(data.url)
      onUpload(data.url)
    } catch {
      setError('Upload failed. Try again.')
    } finally {
      setUploading(false)
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }

  function remove() {
    setPreview(null)
    onUpload('')
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <div>
      <label className="block text-sm font-bold mb-1.5">Featured Image</label>
      <p className="text-xs text-muted-foreground mb-3">
        JPG, PNG, WebP or AVIF, up to 10MB. Converted to WebP and resized automatically.
      </p>

      <div className="mb-3">
        <label htmlFor="image_alt" className="block text-xs font-medium text-muted-foreground mb-1">
          Image description (alt text) *
        </label>
        <input
          id="image_alt"
          value={alt}
          onChange={(e) => setAlt(e.target.value)}
          maxLength={300}
          placeholder="What the image shows, for screen readers and search"
          className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-accent"
        />
      </div>

      {preview ? (
        <div className="relative rounded-xl overflow-hidden border border-border">
          <img src={preview} alt={alt || 'Featured'} className="w-full h-48 object-cover" />
          <button
            type="button"
            onClick={remove}
            className="absolute top-2 right-2 bg-black/60 text-white p-1.5 rounded-full hover:bg-black/80 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <label
          onDrop={handleDrop}
          onDragOver={(e) => e.preventDefault()}
          className={`relative rounded-xl border-2 border-dashed bg-muted/30 p-8 text-center transition-all group block ${
            ready ? 'border-border cursor-pointer hover:border-accent/50 hover:bg-accent/5' : 'border-border/60 cursor-not-allowed opacity-60'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/avif"
            disabled={!ready}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) handleFile(file)
            }}
          />
          <div className="flex flex-col items-center gap-2 pointer-events-none">
            {uploading ? (
              <div className="h-10 w-10 rounded-full border-2 border-accent border-t-transparent animate-spin" />
            ) : (
              <>
                <div className="p-3 rounded-full bg-muted group-hover:bg-accent/10 transition-colors">
                  <Upload className="h-6 w-6 text-muted-foreground group-hover:text-accent transition-colors" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    <span className="text-accent">{ready ? 'Click to upload' : 'Add a title first'}</span>
                    {ready ? ' or drag and drop' : ''}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">JPG, PNG, WebP or AVIF (max 10MB)</p>
                </div>
              </>
            )}
          </div>
        </label>
      )}

      {error && <p className="text-xs text-destructive mt-2">{error}</p>}
    </div>
  )
}
