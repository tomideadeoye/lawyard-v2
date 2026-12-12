# External systems, ownership and access

Everything that runs outside this repository but is needed to publish, notify or
sell on Lawyard's behalf. One document, so nobody has to reconstruct the
architecture in conversation.

**Verified 10–11 December 2026** against the live systems named in each section.
Where something is inferred rather than confirmed, it says so.

---

## 1. The estate at a glance

| System | Runs on | Controlled by | Confirmed | State |
|---|---|---|---|---|
| Public site | `www.lawyard.org` — Bluehost origin `162.241.218.79`, WordPress 7.1.5 + WooCommerce 11.0.1 | Tomide / Tobi | Yes | **Live — reverted from Vercel 12 Dec 2026** |
| Next.js build | `lawyard-v2` on Vercel (team `merislabs`), not serving `www` | Tomide | Yes | Deployed, **team paused for fair-use** (Fluid Active CPU 6h59m / 4h). `preview.` and `directory.` still point here |
| WordPress (editorial source) | Origin `162.241.218.79`, Bluehost | Shefiu, Damola | Yes | Live, publishing daily |
| Bluehost account | Account `54002917` "Lawyard Media", card ••1632 — WordPress Choice Plus, **$263.88/yr = $21.99/mo**, auto-renews 23 Mar 2027 | Tobi (billing) | Yes, receipts read 12 Dec 2026 | Paid to 7 Apr 2027 |
| WordPress REST API | Same origin; also proxied at `www.lawyard.org/wp-json` | — | Yes | **Denied at the Vercel edge; answers directly on the origin** |
| WordPress XML-RPC | Same origin, `/xmlrpc.php` | — | Yes | Reachable |
| Newsletter app | `159.223.121.57` = `api.lawyard.org`, `portal.lawyard.org` — DigitalOcean, North Bergen NJ | Shefiu | Yes | Broken since 7 Dec |
| Slack workspace | *Layward - Legal Intelligence*, `T0AGS30AQ4V` | Shefiu (primary owner), Tobi (owner) | Yes | Live, 7 members |
| Slack apps | Lawyard Slack Bot `A0AKJ7E6490`, Lawyard Directory `A0BD6S8JGDD` | Shefiu / Tomide | Yes | Live |
| Brevo | `api.brevo.com` | Shefiu | Yes | Sending |
| Cloudflare zone | `lawyard.org`, nameservers `nicole`/`oswald` | Tomide | Yes | Active, set 6 Dec |
| Directory application | Vercel + Supabase | Tomide | Yes | Live |
| Media library | Cloudflare R2, `media.lawyard.org` | Tomide | Yes | Live, 5,899 items |

**DNS cutover state (12 Dec 2026).** `www` is a CNAME to `box5547.bluehost.com`; the apex is an A record to `162.241.218.79`. Both are DNS-only (grey cloud) in Cloudflare. `cpanel`, `ftp` and `webmail` are CNAMEs to the apex, so they resolved to Vercel between 11 and 12 Dec and were broken; they are correct again now that the apex is back on the origin.

To return `www` to the Next.js build, reverse exactly two records: `www.lawyard.org` → CNAME `cname.vercel-dns.com`, `lawyard.org` → A `216.198.79.1`. Nothing else was changed.

---

## 2. The publishing surface

Four WordPress accounts write content. Nothing else does.

| Account | Role | Credential | Last used | Notes |
|---|---|---|---|---|
| `lawyard_staff2` (id 334) | Editor | **None (no application password)** | publishing daily, to 10 Dec | **90% of all publishing.** Authenticates by a method the REST API cannot enumerate — XML-RPC or a saved session |
| *Lawyard Staff* (id 4) | Administrator | Application password **"Lawyard AI"**, created 8 Apr 2026 | **2 Dec 2026, 09:13** | Also the account the newsletter app authenticates as. Stopped publishing 2 Dec |
| *Daniel Adebayo* (id 251) | Administrator | Application password **"v2"**, created 22 Jun 2026 | 10 Dec 2026 | Currently the credential held by this repository's local environment |
| *Christabel Patrick* (id 328) | Member | **None** | 3 Dec 2026 | Second active human on the content side |

**Authorship changed hands on 2 December.** Account 4 published last on 2 Dec at
10:16 and has not written since; across the last 100 published posts, account 334
holds 90 and account 4 holds 8.

```
date        acct4  acct334  acct251  acct328  total
2026-11-26    4       2        0        0        6
2026-11-27    0       6        0        0        6
2026-11-29    2       0        0        0        2
2026-11-30    0      10        0        0       10
2026-12-01    0      10        0        0       10
2026-12-02    2       8        0        0       10
2026-12-03    0      11        0        1       12
2026-12-04    0       4        1        0        5
2026-12-07    0       7        0        0        7
2026-12-08    0      12        0        0       12
2026-12-09    0      11        0        0       11
2026-12-10    0       9        0        0        9
```

**5 and 6 December were silent** — no post on the site for two days.

**Media is still landing in WordPress.** 90 files were uploaded to
`wp-content/uploads` in the 30 days to 10 December, 21 of them in the final week
and 6 on 10 December alone. Any cutover plan that assumes the upload stream has
stopped is wrong.

### How an article reaches the front page

1. Editors publish in WordPress.
2. `POST /api/cron/sync-wordpress` pulls new posts into `articles`.
3. The site renders from `articles`.

Step 2 is the fragile one. It is additive and idempotent, skips slugs it already
holds and never overwrites an edited post — but **nothing was calling it**, and
the front page served nothing newer than 4 December 2026 for six days while
WordPress kept collecting roughly ten articles a day.

**The edge denies the API.** `www.lawyard.org/wp-json` returns 403 to every
client, from every network, with `x-vercel-mitigated: deny` — Vercel's system
mitigation, because WordPress API paths resemble attack probes. The Hobby plan
offers no system bypass, and there are no custom rules to adjust. The origin
still answers, so the sync connects to `162.241.218.79` directly and passes
`www.lawyard.org` as the TLS servername; set `WP_ORIGIN_IP` to enable it.

Anything else that calls `/wp-json` through `www` — including any external
automation — is refused at the edge.

---

## 3. The newsletter

A Python web application (Flask, served through nginx 1.24.0 on Ubuntu) on
`159.223.121.57` — also published as `api.lawyard.org` and `portal.lawyard.org`.
Reachable on ports 80 and 443. It is not a cron script; it is a service with a
review UI.

**Weekly run, Mondays, all times as the app records them (UTC):**

1. `05:00` — fetch articles from WordPress by date range, typically 40–50.
2. LLM curation pass. On failure it falls back to most-recent selection.
3. `05:00` — post the edition to `#newsletter` in Slack, with a signed link to
   the review editor.
4. `08:00` — auto-approve at reminder time if nobody intervenes.
5. `~09:10` — send through Brevo. Campaign IDs run sequentially; the last is
   **29** (30 November, 240 recipients).

The Slack messages label the send "08:00 AM WAT". The application records UTC.
The label is wrong by one hour.

**The editor link** is a signed value — `<version>.<base64 edition date>.<signature>`,
the shape produced by `itsdangerous` — with no expiry. The 30 November link still
worked eleven days later. There is no login in front of it: the signature is the
only access control, and it grants **Approve** and **Send Now**.

---

## 4. Slack

Workspace *Layward - Legal Intelligence* (the workspace name is misspelled), id
`T0AGS30AQ4V`, domain `laywardlegali-g0y3814.slack.com`.

| Member | Account type |
|---|---|
| Shefiu Adeyemi | **Primary Workspace Owner** |
| Tobi Adebowale | Workspace Owner |
| `editor@lawyard.org` | Workspace Admin |
| Tomide Adeoye | Workspace Admin |
| Christabel Patrick | Regular Member |
| `banke@lawyard.org` | Invited, inactive |
| `utuluchukwuelokaa@gmail.com` | Regular Member, inactive |

**Lawyard Slack Bot** (`A0AKJ7E6490`) — the automation identity. Socket Mode
enabled, no event subscriptions, no slash commands configured, and **14 incoming
webhooks**: four to `#all-layward-legal-intelligence`, three to `#legal_updates`,
two to `#write_updates`, one to `#newsletter`, one to `#lawyard-directory`, three
to private channels. All created by Shefiu between 29 March and 5 July 2026,
except the `#lawyard-directory` one, created by Tomide on 21 June.

**Lawyard Directory** (`A0BD6S8JGDD`) — this project's own app. Two webhooks to
`#lawyard-directory`, created by Tomide on 27 June.

**Channel activity**

| Channel | Messages | Posted by | Cadence |
|---|---|---|---|
| `#legal_updates` | 181 since 19 Sep | The bot, exclusively | 15/week, 2.9 per active day; peaks Thu, quiet weekends |
| `#newsletter` | 34 since 14 Sep | The bot | 3 messages every Monday |
| `#write_updates` | **0** | — | Dead. Two live webhooks attached |

Because Socket Mode is enabled, **there is no request URL to re-point**. The bot
dials out from a machine that has not been identified.

---

## 5. What I hold today

- WordPress: an administrator application password for account 251.
- Slack: Workspace Admin; access to both apps' settings; eight incoming webhooks
  for this project.
- Cloudflare: the `lawyard.org` zone.
- Vercel and Supabase: the directory application.
- Brevo: an API key.

---

## 6. What I need — the list

Hand this section over as-is.

| # | Item | From | Why | Acceptable alternative |
|---|---|---|---|---|
| 1 | **Read access to the newsletter application's source** | Shefiu | The one system that reads WordPress. Cannot be re-pointed, fixed or replaced without it | A tarball of the deployed directory, or SSH read access and the path to it |
| 2 | **The newsletter application's environment file** | Shefiu | It holds the WordPress credential, the Brevo key, and the Django `SECRET_KEY` that the editor links are signed with | The values pasted individually |
| 3 | **How the application is supervised** | Shefiu | To restart it without guessing | `systemctl list-units`, or the crontab, or "it runs under supervisor" |
| 4 | **Access to the DigitalOcean account owning `159.223.121.57`** | Shefiu or Tobi | To know who is billed, whether backups run, and to retire it | The account owner's name, plus a sudo user and SSH key for me |
| 5 | **What authenticates as account 334** | Shefiu | It produces 90% of the content and uses no application password | The method, not the secret — "XML-RPC with the account password", or "a saved browser session" |
| 6 | **Which machine runs the Socket Mode client for `A0AKJ7E6490`** | Shefiu | It is the publishing daemon; there is no URL to read | The hostname, or "the same droplet" |
| 7 | **Collaborator access on `A0AKJ7E6490`** | Shefiu | To read and change the app's own settings without asking | Transfer of ownership |
| 8 | **Brevo: list IDs, sender domain, DKIM/SPF records, consent basis per list** | Shefiu | The newsletter and transactional mail both depend on them | A dedicated API key scoped to sending only |
| 9 | **An administrator application password for an account I control** | Tobi | The repository currently authenticates as a named staff member | A dedicated `automation@lawyard.org` administrator |
| 10 | **GA4 and Search Console admin** | Tobi | SEO continuity is a stated acceptance criterion for the cutover | — |
| 11 | **Damola's WordPress database export** | Tobi → Damola | Article history and the book data | — |

Items 1–4 unblock the newsletter. Items 5–7 unblock the publishing inventory.
Item 9 is a housekeeping risk, not a blocker.

---

## 7. Findings that need a decision

0. **The front page was six days stale, and nothing said so.** WordPress
   published 39 articles between 7 and 10 December; the site showed nothing
   newer than 4 December. The sync existed, was correct, and was never called —
   no cron, no route import. It has been backfilled, and a schedule now exists,
   but the same class of failure is still possible anywhere a job's absence is
   indistinguishable from a quiet week.

1. **The 7 December newsletter never sent.** The run failed at 05:00 with
   *"No articles found from last week"*. WordPress held 47 published posts in
   that window, 43 of them in News, so the data was present and the application
   did not see it. No retry, no manual send, and no campaign was created in
   Brevo. 240 subscribers have missed an edition; the next attempt is Monday
   14 December.

2. **The review editor is open to anyone with the link.** No login, no expiry,
   plain HTTP in circulation, and it can send to the full list. This should be
   closed regardless of the cutover.

3. **Authorship moved from account 4 to account 334 on 2 December.** Anything
   that filters or exports by author has been reading an empty author since.

4. **The highest-volume publishing account has no application password.** The
   bulk writer is authenticated by a method that cannot be enumerated or rotated
   from the REST API. It is the least documented and most consequential
   credential in the estate.

5. **`#write_updates` carries two live webhooks and zero messages.** Either a
   job never ran or it was abandoned. Worth confirming before those channels are
   relied on for anything.

---

## 8. How the claims here were verified

- Publishing rate, authorship and timing: WordPress REST API, `/wp/v2/posts`.
- Credentials and last use: `/wp/v2/users/<id>/application-passwords`.
- Newsletter schedule, failures and content: `#newsletter` history through the
  Slack API; Brevo campaign list through the Brevo API.
- Announcement volume and cadence: `#legal_updates` history, 181 messages.
- Slack ownership: the workspace admin console.
- Webhook inventory: the app settings pages for `A0AKJ7E6490` and `A0BD6S8JGDD`.
- The newsletter editor: a read-only request to its signed link.
- The hosting stack: the origin's 404 page is Werkzeug's stock template
  ("The requested URL was not found on the server…"), `/admin/` returns 404, and
  no `csrfmiddlewaretoken` appears in a server-rendered form — all three point to
  Flask, not Django.
- The edge block: the same 403 with `x-vercel-mitigated: deny` from three
  networks, `/` still returning 200, and the origin answering 200 with a valid
  certificate for `www.lawyard.org`.
- The origin address and hostnames: the `lawyard.org` zone records
  (`api`, `portal` → `159.223.121.57`; `mail`, `cpanel`, `whm` → `162.241.218.79`).

Re-run any of it before acting on it. This is a snapshot, and the newsletter in
particular is moving.
