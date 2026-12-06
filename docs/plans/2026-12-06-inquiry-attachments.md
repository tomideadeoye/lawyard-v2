# Inquiry attachments — state, gaps, and what to do next

**Date:** 6 December 2026
**Scope:** attachments on firm enquiries, both directions, plus the upload inspection layer.

## Live in production

- Table `chamber_inquiry_attachments`, private bucket `inquiry-attachments` (5MB object cap, nine allowed mime types), applied through the Supabase SQL editor because the CLI had no database password. Both migration files are in `supabase/migrations/`.
- A client can attach up to five files to the first message and to any reply through the emailed thread link; a firm can attach to a reply. Caps: 5 files, 5MB each, 15MB per message. PDF, Word, Excel, text, JPG, PNG, WEBP.
- Storage keys carry the side — `client/<chamber>/<batch>/<n>-<name>` and `firm/<chamber>/<batch>/<n>-<name>` — so one side's signed upload cannot be pointed at the other's folder. Chamber and side are both checked when the message is recorded.
- Every upload is fetched back out of the bucket and inspected before a message is recorded: PDFs carrying JavaScript, Launch, EmbeddedFile, RichMedia or XFA are refused; Office files carrying a macro project are refused; bytes that contradict the extension are refused; empty files and null bytes in text are refused. Benign `/OpenAction` is allowed.
- Refusals are returned to the sender and rendered in place (`lib/directory/action-result.ts`). They are not thrown: a production build replaces a thrown message with a digest.
- Download is a 120-second signed URL issued after authorisation: the firm's owner/admin session, or the client's thread token. Nothing is public; no storage policy exists for anon or authenticated.
- Emails name the attachment count, never the file names. Firms never see the client's email or phone; neither side sees the other's until it is shared in the message body (which the contact guard blocks).

## Deliberately not done

- **No antivirus.** Structural inspection only. Every upload logs `no AV service configured; structural checks only`. Set `CLOUDMERSIVE_API_KEY` or `CLAMAV_SCAN_URL` to close it; the hook fails closed.
- **No captcha on the inquiry form.** It is guest-open by design, because a firm page can be live with no email, phone or website and this form is then the only way to reach the firm. Mitigations in place: honeypot field, contact-detail guard, and a database-backed rate limit.
- **Rate limits are per connection and per firm, not per account:** 20 upload batches an hour per IP, 60 per firm per hour, 10 first messages an hour per IP. The limiter fails open if the counter is unavailable — the inspection at submit is the real gate.
- **Clients cannot attach to a lawyer thread.** Lawyer inboxes are a different product and remain text-only.

## Gaps, in the order they should be closed

1. **A firm's enquiries may reach nobody in the firm.** Bloomfield has no `chambers.email`; the only recipient is the platform admin account. Every listed firm needs at least one owner or admin with a working address before the directory promises a reply.
2. **Antivirus.** One environment variable, then re-run the round trip.
3. **Mobile beyond the two pages checked.** The firm page and the client thread page were verified at 390px with no horizontal overflow; the firm dashboard was not.
4. **The other server actions.** The digest problem was fixed for enquiries and publishing. Any remaining `throw new Error('<user-facing message>')` in an action has the same failure in production.
5. **Firm page depth.** A page with no lawyers, no description and no posts asks a client to trust a name and three tags. The empty "no lawyers listed" line is now shown only to someone who can edit.

## How to exercise the firm inbox

Login is gated by Cloudflare Turnstile, so the dashboard cannot be driven by a normal automated browser. The workable route, used for the verification below:

1. Run the dev server locally.
2. Mint a session with the service-role key and `auth.admin.generateLink({ type: 'magiclink', email })`, then `verifyOtp({ type: 'magiclink', token_hash })` on the SSR client from a temporary local-only route — the SSR client writes the session cookies.
3. Delete that route before committing. Never ship it.

The same table can be checked without the UI: `chamber_inquiry_attachments` rows, the object under `client/` or `firm/`, and `/api/inquiry-attachments/<id>?t=<thread token>`.

## Verified on 6 December 2026

- Client sent a PDF → appeared in the firm inbox with a chip → firm replied with a text file → client thread showed it → client replied with another PDF. All three messages and both sides' attachments present, with the correct storage prefixes.
- A PDF carrying `/JavaScript` and a `.docx` carrying `vbaProject.bin` were refused on both sides, with the reason shown in the form, the text preserved, and no orphan object left in the bucket.
- Unauthenticated download → 404; wrong token → 404; correct token → signed redirect.
- Rate limit: 20 upload batches an hour, then 429; the counter function returns true, true, true, false, false for a limit of three.

## Operational notes

- `inquiry-attachments` is private. Orphans older than 24 hours and files on threads quiet for a year are purged by the daily cron in `app/api/cron/purge-inquiry-attachments/route.ts`, which walks `client/` and `firm/` (it previously walked the retired `inbox/` prefix and would have purged nothing).
- The same cron clears rate-limit windows older than two days.
- Vercel caps a server-action body at 4.5MB, which is why uploads go straight to the bucket with a one-path signed URL rather than through the action.
