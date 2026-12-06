'use client';

import { useRef, useState, useTransition } from 'react';
import { replyAsClient } from '@/app/directory/actions/chamber-inquiries';
import { replyAsLawyerClient } from '@/app/directory/actions/inquiries';
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_LIMITS,
  checkAttachments,
  megabytes,
} from '@/lib/directory/attachments';
import { uploadInquiryFiles } from '@/lib/directory/upload-client';

export default function ClientReplyForm({
  token,
  kind,
  chamberId,
}: {
  token: string;
  kind: 'chamber' | 'lawyer';
  /** Needed to mint upload paths; only a firm thread accepts attachments. */
  chamberId?: string;
}) {
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const canAttach = kind === 'chamber' && Boolean(chamberId);

  const addFiles = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    const next = [...files, ...Array.from(incoming)].slice(0, ATTACHMENT_LIMITS.maxFiles);
    const check = checkAttachments(
      next.map((file) => ({ name: file.name, size: file.size, type: file.type }))
    );
    setFileError(check.ok ? null : check.error);
    setFiles(next);
    if (inputRef.current) inputRef.current.value = '';
  };

  const send = () => {
    if (body.trim().length < 2 || fileError) return;
    setError(null);
    startTransition(async () => {
      try {
        if (kind === 'chamber') {
          const attachments =
            canAttach && files.length > 0
              ? await uploadInquiryFiles({ chamberId, side: 'client' }, files, setProgress)
              : [];
          await replyAsClient(token, body, attachments);
        } else {
          await replyAsLawyerClient(token, body);
        }
        setBody('');
        setFiles([]);
        // The server renders the thread; a reload picks up the new message.
        window.location.reload();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Message could not be sent.');
      } finally {
        setProgress(null);
      }
    });
  };

  return (
    <div className="p-4">
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        maxLength={4000}
        placeholder="Write a reply…"
        className="w-full resize-none rounded-lg border border-border/40 bg-muted/20 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-[#a77c5c]"
      />

      {canAttach && (
        <div className="mt-2">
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
                      onClick={() => {
                        setFiles(files.filter((_, i) => i !== index));
                        setFileError(null);
                      }}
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
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={files.length >= ATTACHMENT_LIMITS.maxFiles}
            className="text-[11px] font-semibold text-[#a77c5c] hover:underline disabled:opacity-50"
          >
            + Attach a document
          </button>
          <span className="ml-2 text-[10px] text-muted-foreground">
            {files.length}/{ATTACHMENT_LIMITS.maxFiles} · up to{' '}
            {megabytes(ATTACHMENT_LIMITS.maxFileBytes)} each
          </span>
          {fileError && <p className="mt-1 text-[11px] font-medium text-destructive">{fileError}</p>}
        </div>
      )}

      {error && <p className="mt-1 text-xs font-medium text-destructive">{error}</p>}
      <p className="mt-1 text-[10px] text-muted-foreground/60">
        Email addresses and phone numbers are blocked — keep the conversation here.
      </p>
      <div className="mt-2 flex justify-end">
        <button
          type="button"
          onClick={send}
          disabled={pending || body.trim().length < 2 || Boolean(fileError)}
          className="rounded-lg bg-[#a77c5c] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#906b4e] disabled:opacity-50"
        >
          {pending ? (progress ?? 'Sending…') : 'Send'}
        </button>
      </div>
    </div>
  );
}
