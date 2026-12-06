'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { createClient, createServiceRoleClient } from '@/lib/supabase/server';
import { sendThreadNotice } from '@/lib/api/email';
import { validateChamberInquiry, type ChamberInquiryInput } from '@/lib/directory/inquiries';
import { createThreadToken, validateThreadBody } from '@/lib/directory/inquiry-thread';
import { guardContactDetails } from '@/lib/directory/contact-guard';
import { failure, messageOf, type ActionResult } from '@/lib/directory/action-result';
import { withinLimit } from '@/lib/directory/rate-limit';
import {
  verifySubmittedAttachments,
  removeUploadedObjects,
  type SubmittedAttachment,
} from '@/lib/directory/attachment-server';
import {
  appendClientMessageByToken,
  authoriseFirmInquiry,
  getClientContact,
  loadThreadByToken,
  resolveFirmRecipients,
} from '@/lib/directory/inquiry-server';

// The conversation lives here. Email only announces that it moved: no client
// address is ever put in a firm's inbox, and no message body is put in an
// email. The firm replies in the dashboard; the client replies through the
// token link that was mailed to them.

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://directory.lawyard.org').replace(/\/$/, '');
const firmInboxUrl = `${SITE}/dashboard/chamber/inquiries`;
const clientThreadUrl = (token: string) => `${SITE}/inquiry/${token}`;

export async function submitChamberInquiry(
  input: ChamberInquiryInput & { attachments?: SubmittedAttachment[] }
): Promise<ActionResult> {
  const result = validateChamberInquiry(input);
  if (!result.ok) return failure(result.error);
  const value = result.value;

  try {
    await guardContactDetails(value.message, { surface: 'chamber', direction: 'client' });
  } catch (error) {
    return failure(messageOf(error, 'That message could not be sent.'));
  }

  const supabase = await createClient();
  const { data: chamber } = await supabase
    .from('chambers')
    .select('id, name')
    .eq('id', value.chamberId)
    .maybeSingle();

  if (!chamber) return failure('Unknown firm.');

  // The form is open to guests and every message sends an email, so one
  // connection gets ten an hour. The limiter fails open: a counter outage must
  // not stop a client who needs a lawyer.
  const ip = ((await headers()).get('x-forwarded-for') ?? '').split(',')[0]?.trim();
  if (ip) {
    const gate = createServiceRoleClient();
    if (!(await withinLimit(gate, `inquiry:ip:${ip}`, 3600, 10))) {
      return failure('Too many messages from this connection. Please try again in an hour.');
    }
  }

  // Check the files against the bucket before the inquiry exists, so a bad
  // upload fails the send instead of leaving a thread that promises documents
  // it does not have.
  const verified = await verifySubmittedAttachments('client', value.chamberId, input.attachments);
  if (!verified.ok) {
    await removeUploadedObjects((input.attachments ?? []).map((file) => file.path));
    return failure(verified.error);
  }

  // Service role: the browser must not choose the token, and the insert has to
  // return the id without the client acquiring a read grant on the table.
  const admin = createServiceRoleClient();
  const token = createThreadToken();

  const { data: inquiry, error } = await admin
    .from('chamber_inquiries')
    .insert({
      chamber_id: value.chamberId,
      name: value.name,
      email: value.email,
      phone: value.phone,
      message: value.message,
      access_token: token,
    })
    .select('id')
    .single();

  if (error || !inquiry) return failure('Message could not be sent. Please try again.');

  const { data: firstMessage } = await admin
    .from('chamber_inquiry_messages')
    .insert({
      inquiry_id: inquiry.id,
      sender: 'client',
      sender_name: value.name,
      body: value.message,
    })
    .select('id')
    .single();

  if (verified.rows.length > 0) {
    const { error: attachmentError } = await admin.from('chamber_inquiry_attachments').insert(
      verified.rows.map((row) => ({
        ...row,
        inquiry_id: inquiry.id,
        message_id: firstMessage?.id ?? null,
      }))
    );
    if (attachmentError) {
      console.error('[inquiry attachments] could not save rows:', attachmentError.message);
    }
  }

  // Delivery is best-effort and must never fail the client's message: it is
  // already stored and visible to the firm's dashboard.
  try {
    const { recipients, unclaimed } = await resolveFirmRecipients(value.chamberId, chamber.name);

    await Promise.allSettled([
      ...recipients.map((recipient) =>
        sendThreadNotice({
          toEmail: recipient.email,
          toName: recipient.name,
          providerName: chamber.name,
          providerRole: 'firm',
          audience: 'provider',
          kind: 'new',
          threadUrl: firmInboxUrl,
          unclaimed,
          attachmentCount: verified.rows.length,
        })
      ),
      sendThreadNotice({
        toEmail: value.email,
        toName: value.name,
        providerName: chamber.name,
        providerRole: 'firm',
        audience: 'client',
        kind: 'first',
        threadUrl: clientThreadUrl(token),
        attachmentCount: verified.rows.length,
      }),
    ]);
  } catch (notificationError) {
    console.error('Firm inquiry notification failed:', notificationError);
  }

  return { ok: true };
}

export async function replyToChamberInquiry(
  inquiryId: string,
  body: string,
  attachments?: SubmittedAttachment[]
): Promise<ActionResult> {
  const parsed = validateThreadBody(body);
  if (!parsed.ok) return failure(parsed.error);

  try {
    await guardContactDetails(parsed.body, {
      surface: 'chamber',
      direction: 'provider',
      inquiryId,
    });
  } catch (error) {
    return failure(messageOf(error, 'That reply could not be sent.'));
  }

  const authorised = await authoriseFirmInquiry(inquiryId);
  if (!authorised) return failure('You do not have access to this inquiry.');

  // A firm's file goes through the same gate as a client's: correct side,
  // correct chamber, real size, and the bytes inspected before it is recorded.
  const verified = await verifySubmittedAttachments(
    'firm',
    authorised.chamber.id,
    attachments
  );
  if (!verified.ok) {
    await removeUploadedObjects((attachments ?? []).map((file) => file.path));
    return failure(verified.error);
  }

  const supabase = await createClient();
  const { data: message, error } = await supabase
    .from('chamber_inquiry_messages')
    .insert({
      inquiry_id: inquiryId,
      sender: 'firm',
      sender_name: authorised.chamber.name,
      body: parsed.body,
    })
    .select('id')
    .single();

  if (error) return failure('Reply could not be sent.');

  if (verified.rows.length > 0 && message?.id) {
    // Membership tables are written with the service role after the
    // authorisation above; authenticated has no INSERT grant on this table.
    const admin = createServiceRoleClient();
    const { error: attachmentError } = await admin.from('chamber_inquiry_attachments').insert(
      verified.rows.map((row) => ({
        ...row,
        inquiry_id: inquiryId,
        message_id: message.id,
      }))
    );
    if (attachmentError) {
      console.error('[inquiry attachments] could not save firm rows:', attachmentError.message);
    }
  }

  await supabase
    .from('chamber_inquiries')
    .update({ read: true, last_activity_at: new Date().toISOString() })
    .eq('id', inquiryId);

  try {
    const client = await getClientContact(inquiryId);
    if (client?.email && client.access_token) {
      await sendThreadNotice({
        toEmail: client.email,
        toName: client.name,
        providerName: authorised.chamber.name,
        providerRole: 'firm',
        audience: 'client',
        kind: 'reply',
        threadUrl: clientThreadUrl(client.access_token),
        attachmentCount: verified.rows.length,
      });
    }
  } catch (notificationError) {
    console.error('Reply notification failed:', notificationError);
  }

  revalidatePath('/dashboard/chamber/inquiries');
  return { ok: true };
}

export async function replyAsClient(
  token: string,
  body: string,
  attachments?: SubmittedAttachment[]
): Promise<ActionResult> {
  try {
    await guardContactDetails(body, { surface: 'chamber', direction: 'client' });
  } catch (error) {
    return failure(messageOf(error, 'That reply could not be sent.'));
  }

  // The token is the only credential here, so the chamber is resolved from the
  // thread rather than from anything the caller sent.
  const thread = await loadThreadByToken(token);
  if (!thread) return failure('This link is no longer valid.');

  const verified = await verifySubmittedAttachments('client', thread.chamberId, attachments);
  if (!verified.ok) {
    await removeUploadedObjects((attachments ?? []).map((file) => file.path));
    return failure(verified.error);
  }

  const result = await appendClientMessageByToken(token, body, verified.rows);
  if (!result.ok) return failure(result.error);

  try {
    const { recipients, unclaimed } = await resolveFirmRecipients(
      result.thread.chamberId,
      result.thread.firmName
    );

    await Promise.allSettled(
      recipients.map((recipient) =>
        sendThreadNotice({
          toEmail: recipient.email,
          toName: recipient.name,
          providerName: result.thread.firmName,
          providerRole: 'firm',
          audience: 'provider',
          kind: 'reply',
          threadUrl: firmInboxUrl,
          unclaimed,
          attachmentCount: verified.rows.length,
        })
      )
    );
  } catch (notificationError) {
    console.error('Client reply notification failed:', notificationError);
  }

  return { ok: true };
}

export async function markChamberInquiryRead(inquiryId: string) {
  const authorised = await authoriseFirmInquiry(inquiryId);
  if (!authorised) throw new Error('You do not have access to this inquiry.');

  const supabase = await createClient();
  await supabase.from('chamber_inquiries').update({ read: true }).eq('id', inquiryId);
  revalidatePath('/dashboard/chamber/inquiries');
  return { success: true };
}
