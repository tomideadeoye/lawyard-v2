'use client';

import { useState, useTransition } from 'react';
import { replyAsClient } from '@/app/directory/actions/chamber-inquiries';
import { replyAsLawyerClient } from '@/app/directory/actions/inquiries';
import { uploadInquiryFiles } from '@/lib/directory/upload-client';
import { unwrap } from '@/lib/directory/action-result';
import AttachmentField from '@/components/directory/AttachmentField';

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
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const canAttach = kind === 'chamber' && Boolean(chamberId);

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
          await unwrap(await replyAsClient(token, body, attachments));
        } else {
          await unwrap(await replyAsLawyerClient(token, body));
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
          <AttachmentField
            files={files}
            onChange={setFiles}
            error={fileError}
            onError={setFileError}
          />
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
