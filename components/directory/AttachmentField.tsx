'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_LIMITS,
  checkAttachments,
  fileSize,
} from '@/lib/directory/attachments';

/**
 * The file picker shared by all three composers (first message, firm reply,
 * client reply), so the caps and the wording cannot drift apart.
 *
 * It renders nothing until the server confirms the feature is usable — table
 * and bucket both present. A deploy that lands ahead of its migration should
 * look like a form without attachments, not a button that always errors.
 */
export default function AttachmentField({
  files,
  onChange,
  error,
  onError,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  error: string | null;
  onError: (error: string | null) => void;
}) {
  const [available, setAvailable] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/inquiry-attachments/status')
      .then((response) => (response.ok ? response.json() : { available: false }))
      .then((body: { available?: boolean }) => {
        if (!cancelled) setAvailable(Boolean(body.available));
      })
      .catch(() => {
        if (!cancelled) setAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!available) return null;

  const add = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    const next = [...files, ...Array.from(incoming)].slice(0, ATTACHMENT_LIMITS.maxFiles);
    const check = checkAttachments(
      next.map((file) => ({ name: file.name, size: file.size, type: file.type }))
    );
    onError(check.ok ? null : check.error);
    onChange(next);
    if (inputRef.current) inputRef.current.value = '';
  };

  const remove = (index: number) => {
    onChange(files.filter((_, i) => i !== index));
    onError(null);
  };

  return (
    <div>
      {files.length > 0 && (
        <ul className="mb-2 space-y-1.5">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex items-center justify-between gap-2 rounded-lg border border-border/40 bg-muted/20 px-2.5 py-1.5"
            >
              <span className="min-w-0 truncate text-[11px] text-foreground/80">{file.name}</span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="text-[10px] text-muted-foreground">{fileSize(file.size)}</span>
                <button
                  type="button"
                  onClick={() => remove(index)}
                  aria-label={`Remove ${file.name}`}
                  className="text-[11px] text-muted-foreground hover:text-destructive"
                >
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ATTACHMENT_ACCEPT}
        className="hidden"
        onChange={(e) => add(e.target.files)}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={files.length >= ATTACHMENT_LIMITS.maxFiles}
        className="text-[11px] font-semibold text-[#a77c5c] hover:underline disabled:opacity-50"
      >
        + Attach a document
      </button>
      <span className="ml-2 text-[10px] text-muted-foreground">
        {files.length}/{ATTACHMENT_LIMITS.maxFiles}
      </span>
      <p className="mt-1 text-[10px] text-muted-foreground/70">
        PDF, Word, Excel, text or an image — up to {ATTACHMENT_LIMITS.maxFiles} files,{' '}
        {fileSize(ATTACHMENT_LIMITS.maxFileBytes)} each,{' '}
        {fileSize(ATTACHMENT_LIMITS.maxTotalBytes)} in total.
      </p>
      {error && <p className="mt-1 text-[11px] font-medium text-destructive">{error}</p>}
    </div>
  );
}
