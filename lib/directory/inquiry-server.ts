import { createClient, createServiceRoleClient } from '@/lib/supabase/server';
import { isThreadToken, validateThreadBody } from './inquiry-thread';

// Server-side thread access.
//
// The firm side uses the caller's own session, so row-level security decides
// what it can see. The client side has no session at all: the token in its
// emailed link is the credential, and everything below the lookup runs with the
// service role. That is why the token is validated before a single query runs.

export interface ThreadMessage {
  id: string;
  sender: 'client' | 'firm';
  sender_name: string | null;
  body: string;
  created_at: string;
  attachments?: { id: string; file_name: string; size_bytes: number }[];
}

export interface Thread {
  inquiryId: string;
  chamberId: string;
  clientName: string;
  clientEmail: string;
  firmName: string;
  createdAt: string;
  messages: ThreadMessage[];
}

export interface Recipient {
  email: string;
  name: string;
}

export async function loadThreadByToken(token: string): Promise<Thread | null> {
  if (!isThreadToken(token)) return null;

  const admin = createServiceRoleClient();
  const { data: inquiry } = await admin
    .from('chamber_inquiries')
    .select('id, chamber_id, name, email, created_at, chambers(name)')
    .eq('access_token', token)
    .maybeSingle();

  if (!inquiry) return null;

  // Attachments arrived in a later migration than the thread; if the database
  // has not caught up, the thread still renders without them rather than
  // disappearing.
  const withAttachments = await admin
    .from('chamber_inquiry_messages')
    .select(
      'id, sender, sender_name, body, created_at, chamber_inquiry_attachments(id, file_name, size_bytes)'
    )
    .eq('inquiry_id', inquiry.id)
    .order('created_at', { ascending: true });

  const messages = withAttachments.error
    ? (
        await admin
          .from('chamber_inquiry_messages')
          .select('id, sender, sender_name, body, created_at')
          .eq('inquiry_id', inquiry.id)
          .order('created_at', { ascending: true })
      ).data
    : withAttachments.data;

  const firm = Array.isArray(inquiry.chambers) ? inquiry.chambers[0] : inquiry.chambers;

  return {
    inquiryId: inquiry.id,
    chamberId: inquiry.chamber_id,
    clientName: inquiry.name,
    clientEmail: inquiry.email,
    firmName: (firm as { name?: string } | null)?.name ?? 'the firm',
    createdAt: inquiry.created_at,
    messages: ((messages ?? []) as unknown as (ThreadMessage & {
      chamber_inquiry_attachments?: { id: string; file_name: string; size_bytes: number }[] | null;
    })[]).map(({ chamber_inquiry_attachments, ...message }) => ({
      ...message,
      attachments: chamber_inquiry_attachments ?? [],
    })),
  };
}

/**
 * Append a message from the client, authenticated by the token in their link.
 * Returns the thread so the page can render it without a second read.
 */
export async function appendClientMessageByToken(
  token: string,
  body: string,
  attachments: { file_name: string; mime_type: string | null; size_bytes: number; storage_path: string }[] = []
): Promise<{ ok: true; thread: Thread } | { ok: false; error: string }> {
  const parsed = validateThreadBody(body);
  if (!parsed.ok) return parsed;

  const thread = await loadThreadByToken(token);
  if (!thread) return { ok: false, error: 'This link is no longer valid.' };

  const admin = createServiceRoleClient();
  const { data: message, error } = await admin
    .from('chamber_inquiry_messages')
    .insert({
      inquiry_id: thread.inquiryId,
      sender: 'client',
      sender_name: thread.clientName,
      body: parsed.body,
    })
    .select('id')
    .single();

  if (error || !message) return { ok: false, error: 'Message could not be sent.' };

  if (attachments.length > 0) {
    const { error: attachmentError } = await admin.from('chamber_inquiry_attachments').insert(
      attachments.map((row) => ({
        ...row,
        inquiry_id: thread.inquiryId,
        message_id: message.id,
      }))
    );
    if (attachmentError) {
      console.error('[inquiry attachments] could not save client rows:', attachmentError.message);
    }
  }

  await admin
    .from('chamber_inquiries')
    .update({ last_activity_at: new Date().toISOString(), read: false })
    .eq('id', thread.inquiryId);

  return {
    ok: true,
    thread: {
      ...thread,
      messages: [
        ...thread.messages,
        {
          id: message.id,
          sender: 'client',
          sender_name: thread.clientName,
          body: parsed.body,
          created_at: new Date().toISOString(),
          attachments: attachments.map((row, index) => ({
            id: `local-${index}`,
            file_name: row.file_name,
            size_bytes: row.size_bytes,
          })),
        },
      ],
    },
  };
}

/** The client's address and thread token for an inquiry. Never exposed to the firm. */
export async function getClientContact(inquiryId: string) {
  const admin = createServiceRoleClient();
  const { data } = await admin
    .from('chamber_inquiries')
    .select('name, email, chamber_id, access_token')
    .eq('id', inquiryId)
    .maybeSingle();
  return data ?? null;
}

/**
 * Who to notify about a firm thread.
 *
 * The firm's own address first. Otherwise the login emails of the people who
 * manage it. If nobody manages it, the Lawyard inbox — an unclaimed listing
 * must not swallow a client message.
 */
export async function resolveFirmRecipients(
  chamberId: string,
  firmName: string
): Promise<{ recipients: Recipient[]; unclaimed: boolean }> {
  const admin = createServiceRoleClient();

  const { data: chamber } = await admin
    .from('chambers')
    .select('email')
    .eq('id', chamberId)
    .maybeSingle();

  if (chamber?.email) {
    return { recipients: [{ email: chamber.email, name: firmName }], unclaimed: false };
  }

  const { data: admins } = await admin
    .from('chamber_admins')
    .select('user_id')
    .eq('chamber_id', chamberId);

  const recipients: Recipient[] = [];
  for (const row of admins ?? []) {
    const { data } = await admin.auth.admin.getUserById(row.user_id as string);
    const email = data?.user?.email;
    if (email) recipients.push({ email, name: firmName });
  }

  if (recipients.length > 0) return { recipients, unclaimed: false };

  return {
    recipients: [
      { email: process.env.ADMIN_EMAIL || 'contact@lawyard.org', name: 'Lawyard Directory' },
    ],
    unclaimed: true,
  };
}

/**
 * Authorise a firm user against an inquiry.
 *
 * Returns the chamber when the caller owns it or is one of its admins; null
 * otherwise. Used before any service-role read of client contact details.
 */
export async function authoriseFirmInquiry(inquiryId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: inquiry } = await supabase
    .from('chamber_inquiries')
    .select('id, chamber_id, name, read')
    .eq('id', inquiryId)
    .maybeSingle();

  if (!inquiry) return null;

  const { data: owned } = await supabase
    .from('chambers')
    .select('id, name, user_id')
    .eq('id', inquiry.chamber_id)
    .maybeSingle();

  if (owned?.user_id === user.id) {
    return { user, inquiry, chamber: owned };
  }

  const { data: adminRow } = await supabase
    .from('chamber_admins')
    .select('chamber_id')
    .eq('chamber_id', inquiry.chamber_id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!adminRow) return null;

  const { data: chamber } = await supabase
    .from('chambers')
    .select('id, name, user_id')
    .eq('id', inquiry.chamber_id)
    .maybeSingle();

  if (!chamber) return null;
  return { user, inquiry, chamber };
}
