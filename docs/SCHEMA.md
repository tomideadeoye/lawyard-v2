# Database schema

**Generated — do not edit by hand.** Source: the PostgREST OpenAPI document for the live project,
which is the same contract the application queries. Regenerate with `node scripts/schema-doc.mjs`.

Why this file exists: a wrong column name returns `{ data: null, error }`, and code that reads
only `data` renders it as "no content". Two shipped bugs were exactly that. The canonical column
list belongs next to the code, generated, not remembered.

## Known drift

- `articles` has **no `published_at`** — publishing time is `created_at`, and future publishing is `scheduled_date`. Code or docs that still say `published_at` are stale.
- `podcasts` has **no `featured_image`** — a video poster is derived from `media_url` (see `lib/images.ts` → `videoThumb`).
- `podcasts.media_url` may contain a `url|url` pair from the WordPress import; use `videoSourceUrl()` rather than splitting in place.

## Tables (37)

| Table | Columns |
|---|---|
| [`ad_events`](#ad_events) | 4 |
| [`ad_slots`](#ad_slots) | 14 |
| [`app_errors`](#app_errors) | 13 |
| [`app_settings`](#app_settings) | 5 |
| [`articles`](#articles) | 17 |
| [`bookmarks`](#bookmarks) | 4 |
| [`chamber_admins`](#chamber_admins) | 5 |
| [`chamber_inquiries`](#chamber_inquiries) | 10 |
| [`chamber_inquiry_messages`](#chamber_inquiry_messages) | 7 |
| [`chamber_invites`](#chamber_invites) | 11 |
| [`chamber_matters`](#chamber_matters) | 21 |
| [`chamber_members`](#chamber_members) | 13 |
| [`chamber_specialties`](#chamber_specialties) | 3 |
| [`chambers`](#chambers) | 21 |
| [`contact_flags`](#contact_flags) | 6 |
| [`contact_messages`](#contact_messages) | 7 |
| [`coupons`](#coupons) | 11 |
| [`course_enrollments`](#course_enrollments) | 8 |
| [`courses`](#courses) | 13 |
| [`lawyer_inquiries`](#lawyer_inquiries) | 10 |
| [`lawyer_inquiry_messages`](#lawyer_inquiry_messages) | 7 |
| [`lawyer_specialties`](#lawyer_specialties) | 2 |
| [`lawyer_verifications`](#lawyer_verifications) | 13 |
| [`lawyers`](#lawyers) | 41 |
| [`legislations`](#legislations) | 6 |
| [`newsletter_campaigns`](#newsletter_campaigns) | 10 |
| [`newsletter_subscribers`](#newsletter_subscribers) | 4 |
| [`plans`](#plans) | 12 |
| [`podcasts`](#podcasts) | 13 |
| [`post_credits`](#post_credits) | 6 |
| [`product_questions`](#product_questions) | 11 |
| [`profile_views`](#profile_views) | 5 |
| [`profiles`](#profiles) | 21 |
| [`reviews`](#reviews) | 9 |
| [`service_requests`](#service_requests) | 16 |
| [`specialties`](#specialties) | 3 |
| [`transactions`](#transactions) | 11 |

### ad_events

| Column | Type | Null | Notes |
|---|---|---|---|
| `ad_id` | uuid | no | Primary key |
| `day` | date | no | Primary key |
| `kind` | string | no | Primary key |
| `count` | integer | no | — |

### ad_slots

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `placement` | string | no | — |
| `label` | string | no | — |
| `image_url` | string | no | — |
| `href` | string | no | — |
| `alt` | string | yes | — |
| `image_width` | integer | yes | — |
| `image_height` | integer | yes | — |
| `weight` | integer | no | — |
| `is_active` | boolean | no | — |
| `starts_at` | timestamp with time zone | yes | — |
| `ends_at` | timestamp with time zone | yes | — |
| `created_at` | timestamp with time zone | no | — |
| `updated_at` | timestamp with time zone | no | — |

### app_errors

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `created_at` | timestamp with time zone | no | — |
| `level` | string | no | — |
| `source` | string | no | — |
| `message` | string | no | — |
| `stack` | string | yes | — |
| `path` | string | yes | — |
| `method` | string | yes | — |
| `status` | integer | yes | — |
| `user_id` | uuid | yes | — |
| `user_agent` | string | yes | — |
| `digest` | string | yes | — |
| `context` | jsonb | yes | — |

### app_settings

| Column | Type | Null | Notes |
|---|---|---|---|
| `key` | string | no | Primary key |
| `value` | string | no | — |
| `description` | string | yes | — |
| `updated_at` | timestamp with time zone | yes | — |
| `updated_by` | uuid | yes | — |

### articles

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `title` | string | no | — |
| `slug` | string | no | — |
| `content` | string | no | — |
| `excerpt` | string | yes | — |
| `featured_image` | string | yes | — |
| `author_id` | uuid | yes | → profiles.id |
| `status` | string | yes | — |
| `created_at` | timestamp with time zone | yes | — |
| `updated_at` | timestamp with time zone | yes | — |
| `category` | text[] | yes | — |
| `brand_name` | string | yes | — |
| `tier` | string | yes | — |
| `payment_status` | string | yes | — |
| `scheduled_date` | timestamp with time zone | yes | — |
| `article_type` | string | yes | — |
| `chamber_id` | uuid | yes | → chambers.id |

### bookmarks

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `user_id` | uuid | no | — |
| `lawyer_id` | uuid | no | → lawyers.id |
| `created_at` | timestamp with time zone | yes | — |

### chamber_admins

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `chamber_id` | uuid | no | → chambers.id |
| `user_id` | uuid | no | — |
| `role` | string | no | — |
| `created_at` | timestamp with time zone | yes | — |

### chamber_inquiries

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `chamber_id` | uuid | no | → chambers.id |
| `name` | string | no | — |
| `email` | string | no | — |
| `phone` | string | yes | — |
| `message` | string | no | — |
| `read` | boolean | no | — |
| `created_at` | timestamp with time zone | no | — |
| `access_token` | string | yes | — |
| `last_activity_at` | timestamp with time zone | no | — |

### chamber_inquiry_messages

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `inquiry_id` | uuid | no | → chamber_inquiries.id |
| `sender` | string | no | — |
| `sender_name` | string | yes | — |
| `body` | string | no | — |
| `created_at` | timestamp with time zone | no | — |
| `read_at` | timestamp with time zone | yes | — |

### chamber_invites

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `chamber_id` | uuid | no | → chambers.id |
| `email` | string | no | — |
| `seat_role` | string | no | — |
| `token` | string | no | — |
| `invited_by` | uuid | yes | → profiles.id |
| `expires_at` | timestamp with time zone | no | — |
| `accepted_at` | timestamp with time zone | yes | — |
| `accepted_by` | uuid | yes | → profiles.id |
| `revoked_at` | timestamp with time zone | yes | — |
| `created_at` | timestamp with time zone | no | — |

### chamber_matters

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `chamber_id` | uuid | no | → chambers.id |
| `lawyer_id` | uuid | yes | → lawyers.id |
| `kind` | string | no | — |
| `title` | string | no | — |
| `practice_area_id` | string | yes | → specialties.id |
| `court` | string | yes | — |
| `suit_number` | string | yes | — |
| `citation` | string | yes | — |
| `year` | integer | yes | — |
| `role` | string | yes | — |
| `side` | string | yes | — |
| `outcome` | string | yes | — |
| `summary` | string | yes | — |
| `client_name` | string | yes | — |
| `client_consent` | boolean | no | — |
| `visibility` | string | no | — |
| `is_verified` | boolean | no | — |
| `sort_order` | integer | no | — |
| `created_at` | timestamp with time zone | no | — |
| `updated_at` | timestamp with time zone | no | — |

### chamber_members

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `chamber_id` | uuid | no | → chambers.id |
| `lawyer_id` | uuid | no | — |
| `seat_role` | string | no | — |
| `status` | string | no | — |
| `invited_by` | uuid | yes | → profiles.id |
| `requested_by` | uuid | yes | → profiles.id |
| `joined_at` | timestamp with time zone | yes | — |
| `ended_at` | timestamp with time zone | yes | — |
| `ended_by` | uuid | yes | → profiles.id |
| `note` | string | yes | — |
| `created_at` | timestamp with time zone | no | — |
| `updated_at` | timestamp with time zone | no | — |

### chamber_specialties

| Column | Type | Null | Notes |
|---|---|---|---|
| `chamber_id` | uuid | no | Primary key |
| `specialty_id` | string | no | Primary key |
| `created_at` | timestamp with time zone | no | — |

### chambers

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `name` | string | no | — |
| `location` | string | yes | — |
| `focus` | string | yes | — |
| `image_url` | string | yes | — |
| `created_at` | timestamp with time zone | yes | — |
| `is_featured` | boolean | yes | — |
| `user_id` | uuid | yes | → profiles.id |
| `email` | string | yes | — |
| `phone` | string | yes | — |
| `website` | string | yes | — |
| `description` | string | yes | — |
| `subscription_tier` | string | no | — |
| `subscription_status` | string | no | — |
| `subscription_expires_at` | timestamp with time zone | yes | — |
| `working_hours` | jsonb | yes | — |
| `faqs` | jsonb | yes | — |
| `gallery_images` | jsonb | yes | — |
| `intro_video_url` | string | yes | — |
| `seat_limit` | integer | no | — |
| `published_at` | timestamp with time zone | yes | — |

### contact_flags

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `surface` | string | no | — |
| `inquiry_id` | uuid | yes | — |
| `direction` | string | no | — |
| `kinds` | text[] | no | — |
| `created_at` | timestamp with time zone | no | — |

### contact_messages

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `name` | string | no | — |
| `email` | string | no | — |
| `subject` | string | no | — |
| `message` | string | no | — |
| `created_at` | timestamp with time zone | no | — |
| `read` | boolean | no | — |

### coupons

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `code` | string | no | — |
| `discount_type` | string | no | — |
| `discount_value` | integer | yes | — |
| `max_uses` | integer | yes | — |
| `frequency_days` | integer | yes | — |
| `is_active` | boolean | no | — |
| `description` | string | yes | — |
| `created_at` | timestamp with time zone | no | — |
| `updated_at` | timestamp with time zone | no | — |
| `per_user_limit` | integer | yes | Max redemptions per submitting account (transactions.metadata->>submitter_id). NULL = unlimited. |

### course_enrollments

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `user_id` | uuid | no | — |
| `course_id` | uuid | no | → courses.id |
| `amount` | numeric | no | — |
| `reference` | string | yes | — |
| `status` | string | no | — |
| `created_at` | timestamp with time zone | yes | — |
| `updated_at` | timestamp with time zone | yes | — |

### courses

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `slug` | string | no | — |
| `title` | string | no | — |
| `description` | string | yes | — |
| `price` | numeric | no | — |
| `subscriber_price` | numeric | no | — |
| `currency` | string | no | — |
| `cover_image` | string | yes | — |
| `video_url` | string | yes | — |
| `status` | string | no | — |
| `sort_order` | integer | yes | — |
| `created_at` | timestamp with time zone | yes | — |
| `updated_at` | timestamp with time zone | yes | — |

### lawyer_inquiries

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `lawyer_id` | uuid | no | → lawyers.id |
| `name` | string | no | — |
| `email` | string | no | — |
| `phone` | string | yes | — |
| `message` | string | no | — |
| `read` | boolean | yes | — |
| `created_at` | timestamp with time zone | yes | — |
| `access_token` | string | yes | — |
| `last_activity_at` | timestamp with time zone | no | — |

### lawyer_inquiry_messages

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `inquiry_id` | uuid | no | → lawyer_inquiries.id |
| `sender` | string | no | — |
| `sender_name` | string | yes | — |
| `body` | string | no | — |
| `created_at` | timestamp with time zone | no | — |
| `read_at` | timestamp with time zone | yes | — |

### lawyer_specialties

| Column | Type | Null | Notes |
|---|---|---|---|
| `lawyer_id` | uuid | no | Primary key |
| `specialty_id` | string | no | Primary key |

### lawyer_verifications

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `user_id` | uuid | no | → profiles.id |
| `full_name` | string | no | — |
| `scn` | string | yes | — |
| `year_of_call` | integer | no | — |
| `phone` | string | yes | — |
| `firm_name` | string | yes | — |
| `status` | string | no | — |
| `reviewed_by` | uuid | yes | → profiles.id |
| `reviewed_at` | timestamp with time zone | yes | — |
| `notes` | string | yes | — |
| `created_at` | timestamp with time zone | yes | — |
| `updated_at` | timestamp with time zone | yes | — |

### lawyers

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `name` | string | no | — |
| `role` | string | yes | — |
| `location` | string | yes | — |
| `bio` | string | yes | — |
| `image_url` | string | yes | — |
| `rating` | numeric | yes | — |
| `reviews_count` | integer | yes | — |
| `email` | string | yes | — |
| `phone` | string | yes | — |
| `website` | string | yes | — |
| `chamber_id` | uuid | yes | → chambers.id |
| `is_featured` | boolean | yes | — |
| `education` | text[] | yes | — |
| `experience` | text[] | yes | — |
| `achievements` | text[] | yes | — |
| `created_at` | timestamp with time zone | yes | — |
| `verification_status` | string | yes | — |
| `verified_at` | timestamp with time zone | yes | — |
| `seniority` | string | yes | — |
| `brief_bio` | string | yes | — |
| `age` | integer | yes | — |
| `gender` | string | yes | — |
| `enrollment_number` | string | yes | — |
| `enrollment_number_tx` | string | yes | — |
| `organization_memberships` | text[] | yes | — |
| `publications` | text[] | yes | — |
| `awards` | text[] | yes | — |
| `volunteer_pro_bono` | text[] | yes | — |
| `intro_video_url` | string | yes | — |
| `gallery_images` | text[] | yes | — |
| `social_links` | jsonb | yes | — |
| `zip_code` | string | yes | — |
| `price_range` | string | yes | — |
| `hide_contact_form` | boolean | yes | — |
| `working_hours` | jsonb | yes | — |
| `faqs` | jsonb | yes | — |
| `address` | string | yes | — |
| `listing_type` | string | yes | — |
| `calendly_url` | string | yes | — |
| `hide_price` | boolean | no | — |

### legislations

| Column | Type | Null | Notes |
|---|---|---|---|
| `slug` | string | no | Primary key |
| `title` | string | no | — |
| `price` | integer | no | — |
| `file_path` | string | yes | — |
| `page_count` | integer | yes | — |
| `updated_at` | timestamp with time zone | no | — |

### newsletter_campaigns

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `subject` | string | no | — |
| `html_body` | string | no | — |
| `status` | string | yes | — |
| `scheduled_at` | timestamp with time zone | yes | — |
| `sent_at` | timestamp with time zone | yes | — |
| `recipients_count` | integer | yes | — |
| `created_by` | uuid | yes | → profiles.id |
| `created_at` | timestamp with time zone | yes | — |
| `updated_at` | timestamp with time zone | yes | — |

### newsletter_subscribers

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `email` | string | no | — |
| `is_active` | boolean | yes | — |
| `created_at` | timestamp with time zone | yes | — |

### plans

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `role` | string | no | — |
| `name` | string | no | — |
| `price` | numeric | no | — |
| `period` | string | no | — |
| `description` | string | yes | — |
| `recommended` | boolean | yes | — |
| `sort_order` | integer | yes | — |
| `features` | jsonb | yes | — |
| `created_at` | timestamp with time zone | yes | — |
| `updated_at` | timestamp with time zone | yes | — |
| `subtitle` | string | yes | — |

### podcasts

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `title` | string | no | — |
| `slug` | string | no | — |
| `description` | string | yes | — |
| `media_url` | string | no | — |
| `media_type` | string | yes | — |
| `duration` | string | yes | — |
| `author_id` | uuid | no | → profiles.id |
| `status` | string | yes | — |
| `created_at` | timestamp with time zone | yes | — |
| `updated_at` | timestamp with time zone | yes | — |
| `category` | text[] | yes | — |
| `scheduled_date` | timestamp with time zone | yes | — |

### post_credits

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `user_id` | uuid | no | — |
| `delta` | integer | no | — |
| `reason` | string | no | — |
| `reference` | string | yes | — |
| `created_at` | timestamp with time zone | no | — |

### product_questions

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `question_key` | string | no | — |
| `title` | string | no | — |
| `body` | string | yes | — |
| `options` | jsonb | no | — |
| `answer_text` | string | yes | — |
| `answer_choice` | string | yes | — |
| `status` | string | no | — |
| `source` | string | yes | — |
| `created_at` | timestamp with time zone | no | — |
| `answered_at` | timestamp with time zone | yes | — |

### profile_views

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `lawyer_id` | uuid | no | → lawyers.id |
| `viewed_at` | timestamp with time zone | yes | — |
| `date` | date | yes | — |
| `referrer` | string | yes | — |

### profiles

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `updated_at` | timestamp with time zone | yes | — |
| `full_name` | string | yes | — |
| `avatar_url` | string | yes | — |
| `role` | string | yes | — |
| `subscription_tier` | string | yes | — |
| `subscription_expires_at` | timestamp with time zone | yes | — |
| `hide_contact_form` | boolean | yes | — |
| `display_email` | string | yes | — |
| `contact_form_recipient` | string | yes | — |
| `username` | string | yes | — |
| `first_name` | string | yes | — |
| `last_name` | string | yes | — |
| `phone` | string | yes | — |
| `website` | string | yes | — |
| `address` | string | yes | — |
| `about` | string | yes | — |
| `facebook_url` | string | yes | — |
| `x_url` | string | yes | — |
| `linkedin_url` | string | yes | — |
| `youtube_url` | string | yes | — |

### reviews

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `lawyer_id` | uuid | no | → lawyers.id |
| `user_id` | uuid | yes | → profiles.id |
| `rating` | smallint | no | — |
| `title` | string | yes | — |
| `content` | string | yes | — |
| `is_verified` | boolean | yes | — |
| `created_at` | timestamp with time zone | no | — |
| `updated_at` | timestamp with time zone | no | — |

### service_requests

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `client_id` | uuid | no | — |
| `lawyer_id` | uuid | no | — |
| `client_name` | string | no | — |
| `client_email` | string | no | — |
| `client_phone` | string | yes | — |
| `service_type` | string | no | — |
| `scope` | string | no | — |
| `budget` | string | yes | — |
| `preferred_date` | date | yes | — |
| `message` | string | yes | — |
| `booking_fee` | numeric | no | — |
| `status` | string | no | — |
| `payment_reference` | string | yes | — |
| `created_at` | timestamp with time zone | no | — |
| `updated_at` | timestamp with time zone | no | — |

### specialties

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | string | no | Primary key |
| `name` | string | no | — |
| `slug` | string | no | — |

### transactions

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `user_id` | uuid | yes | — |
| `reference` | string | no | — |
| `amount` | numeric | no | — |
| `currency` | string | yes | — |
| `status` | string | yes | — |
| `plan_name` | string | no | — |
| `plan_role` | string | no | — |
| `metadata` | jsonb | yes | — |
| `created_at` | timestamp with time zone | yes | — |
| `updated_at` | timestamp with time zone | yes | — |
