import { megabytes } from '@/lib/directory/attachments';

export interface AttachmentLink {
  id: string;
  file_name: string;
  size_bytes: number;
}

/**
 * Attachment chips inside a thread.
 *
 * Both sides use this: the firm's inbox with its session, the client's page with
 * the token from the link it is already reading. The href is a gate, not a file
 * — /api/inquiry-attachments/<id> checks the caller and then redirects to a URL
 * that expires, so the address in the chip is useless once copied out of the
 * conversation.
 */
export default function AttachmentLinks({
  attachments,
  token,
  tone = 'light',
}: {
  attachments: AttachmentLink[];
  token?: string;
  tone?: 'light' | 'brand';
}) {
  if (attachments.length === 0) return null;

  return (
    <ul className="mt-2 space-y-1">
      {attachments.map((attachment) => (
        <li key={attachment.id}>
          <a
            href={`/api/inquiry-attachments/${attachment.id}${token ? `?t=${encodeURIComponent(token)}` : ''}`}
            referrerPolicy="no-referrer"
            className={`inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] no-underline transition-colors ${
              tone === 'brand'
                ? 'border-white/30 text-white/90 hover:border-white/60'
                : 'border-border/50 text-foreground/80 hover:border-[#a77c5c]/50 hover:text-[#a77c5c]'
            }`}
          >
            <svg width="11" height="11" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M8 1a3 3 0 0 0-3 3v4H4a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1h-1V4a3 3 0 0 0-3-3zm0 1.5A1.5 1.5 0 0 1 9.5 4v4h-3V4A1.5 1.5 0 0 1 8 2.5z" />
            </svg>
            <span className="min-w-0 truncate">{attachment.file_name}</span>
            <span className={tone === 'brand' ? 'shrink-0 text-white/50' : 'shrink-0 text-muted-foreground/70'}>
              {megabytes(attachment.size_bytes)}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
