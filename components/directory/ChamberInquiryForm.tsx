'use client';

import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { submitChamberInquiry } from '@/app/directory/actions/chamber-inquiries';
import { createClient } from '@/lib/supabase/client';
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_LIMITS,
  BUCKET,
  checkAttachments,
  megabytes,
  mimeForName,
} from '@/lib/directory/attachments';

// Guest-open on purpose: a firm page can be live with no email, phone or
// website, and this form is then the only way to reach the firm. Requiring an
// account here would put a signup wall in front of the page's one action.
//
// Files upload straight to a private bucket with a one-path signed URL minted
// by the server, then the message is submitted with those paths. Vercel caps a
// server action body at 4.5MB, so a scanned agreement cannot come through here
// as a normal multipart post.

export default function ChamberInquiryForm({
  chamberId,
  firmName,
}: {
  chamberId: string;
  firmName: string;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [company, setCompany] = useState(''); // honeypot
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      const attachments = await uploadAttachments(chamberId, files, setProgress);
      return submitChamberInquiry({
        chamberId,
        name,
        email,
        phone: phone || undefined,
        message,
        company: company || undefined,
        attachments,
      });
    },
    onSettled: () => setProgress(null),
  });

  const addFiles = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    const next = [...files, ...Array.from(incoming)].slice(0, ATTACHMENT_LIMITS.maxFiles);
    const check = checkAttachments(next.map((file) => ({ name: file.name, size: file.size, type: file.type })));
    setFileError(check.ok ? null : check.error);
    setFiles(next);
    if (inputRef.current) inputRef.current.value = '';
  };

  const removeFile = (index: number) => {
    const next = files.filter((_, i) => i !== index);
    setFiles(next);
    setFileError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    if (fileError) return;
    mutation.mutate();
  };

  if (mutation.isSuccess) {
    return (
      <div className="text-center py-6 space-y-2">
        <div className="text-2xl">✓</div>
        <p className="text-sm font-semibold text-emerald-600">Message sent</p>
        <p className="text-xs text-muted-foreground">We&rsquo;ve passed it to {firmName}.</p>
      </div>
    );
  }

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <input
        type="text"
        placeholder="Your name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        autoComplete="name"
        className={inputClass}
      />
      <input
        type="email"
        placeholder="Your email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        autoComplete="email"
        className={inputClass}
      />
      <input
        type="tel"
        placeholder="Phone (optional)"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        autoComplete="tel"
        className={inputClass}
      />
      <textarea
        placeholder="What do you need help with?"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        required
        rows={4}
        maxLength={2000}
        className={`${inputClass} resize-none`}
      />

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
                  <span className="text-[10px] text-muted-foreground">{megabytes(file.size)}</span>
                  <button
                    type="button"
                    onClick={() => removeFile(index)}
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
          onChange={(e) => addFiles(e.target.files)}
        />
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={files.length >= ATTACHMENT_LIMITS.maxFiles}
            className="text-[11px] font-semibold text-[#a77c5c] hover:underline disabled:opacity-50"
          >
            + Attach a document
          </button>
          <span className="text-[10px] text-muted-foreground">
            {files.length}/{ATTACHMENT_LIMITS.maxFiles}
            {totalBytes > 0 && ` · ${megabytes(totalBytes)}`}
          </span>
        </div>
        <p className="mt-1 text-[10px] text-muted-foreground/70">
          PDF, Word, Excel, text or an image. Up to {ATTACHMENT_LIMITS.maxFiles} files,{' '}
          {megabytes(ATTACHMENT_LIMITS.maxFileBytes)} each.
        </p>
        {fileError && <p className="mt-1 text-[11px] font-medium text-destructive">{fileError}</p>}
      </div>

      {/* Honeypot: visually hidden and not focusable, so only bots fill it. */}
      <div className="hidden" aria-hidden="true">
        <label>
          Company
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
          />
        </label>
      </div>

      {(mutation.isError || fileError) && (
        <p className="text-xs text-destructive font-medium">
          {mutation.isError
            ? mutation.error instanceof Error
              ? mutation.error.message
              : 'Failed to send. Try again.'
            : null}
        </p>
      )}

      <button
        type="submit"
        disabled={mutation.isPending || Boolean(fileError)}
        className="w-full px-4 py-2.5 rounded-lg bg-[#a77c5c] hover:bg-[#906b4e] disabled:opacity-50 text-white text-xs font-bold transition-colors"
      >
        {mutation.isPending ? (progress ?? 'Sending…') : 'Send message'}
      </button>

      <p className="text-[10px] text-muted-foreground/50 text-center">
        Keep email addresses and phone numbers out of the message — the thread stays here.
        By sending, you agree to our Privacy Policy.
      </p>
    </form>
  );
}

/**
 * Upload the chosen files to their signed paths, in order, and return what the
 * server should record. Any failure aborts the whole send: a message that
 * mentions an attachment nobody can open is worse than no message.
 */
async function uploadAttachments(
  chamberId: string,
  files: File[],
  report: (message: string | null) => void
) {
  if (files.length === 0) return [];

  const response = await fetch('/api/inquiry-attachments/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chamberId,
      files: files.map((file) => ({ name: file.name, size: file.size, type: file.type })),
    }),
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || 'The attachments could not be uploaded.');
  }

  const { uploads } = (await response.json()) as {
    uploads: { path: string; token: string }[];
  };

  const supabase = createClient();

  for (const [index, file] of files.entries()) {
    const target = uploads[index];
    if (!target) throw new Error('The attachments could not be uploaded.');

    report(`Uploading ${index + 1} of ${files.length}…`);
    const result = await supabase.storage
      .from(BUCKET)
      .uploadToSignedUrl(target.path, target.token, file, {
        contentType: file.type || mimeForName(file.name) || undefined,
      });

    if (result.error) {
      throw new Error(`"${file.name}" could not be uploaded. Please try again.`);
    }
  }

  report('Sending…');

  return files.map((file, index) => ({
    path: uploads[index].path,
    name: file.name,
    size: file.size,
    type: file.type,
  }));
}

const inputClass =
  'w-full px-3 py-2 rounded-lg bg-muted/20 border border-border/40 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-[#a77c5c]';
