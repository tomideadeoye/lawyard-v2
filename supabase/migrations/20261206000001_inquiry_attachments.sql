-- Attachments on a firm inquiry.
--
-- A client asking a firm to draft a tenancy agreement needs to send the draft,
-- the land title, the ID — and until now the only way was "reply to this email",
-- which is exactly the off-platform move the thread design exists to prevent.
--
-- Three constraints shape this:
--
--   1. The files are evidence, often confidential. They belong in a private
--      bucket, reachable only through a short-lived signed URL issued to someone
--      who is already allowed to read that thread. Never a public URL.
--   2. The bucket is shared by every firm on the directory, so the path carries
--      the chamber and a per-send batch id: one firm's signed upload cannot
--      write into another's folder, and an abandoned send is identifiable.
--   3. A firm admin must see the file list without holding a grant that lets it
--      enumerate the bucket. Metadata lives here; the bytes never do.

-- ---------------------------------------------------------------------------
-- The table
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.chamber_inquiry_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inquiry_id UUID NOT NULL REFERENCES chamber_inquiries(id) ON DELETE CASCADE,
  message_id UUID REFERENCES chamber_inquiry_messages(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  mime_type TEXT,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  storage_path TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chamber_inquiry_attachments_thread
  ON chamber_inquiry_attachments (inquiry_id, created_at);

-- The purge job looks for rows whose thread went quiet long ago.
CREATE INDEX IF NOT EXISTS idx_chamber_inquiry_attachments_created
  ON chamber_inquiry_attachments (created_at);

ALTER TABLE public.chamber_inquiry_attachments ENABLE ROW LEVEL SECURITY;

-- Same audience as the thread itself: the firm that owns the inquiry.
DROP POLICY IF EXISTS "Firm admins read inquiry attachments"
  ON public.chamber_inquiry_attachments;
CREATE POLICY "Firm admins read inquiry attachments"
  ON public.chamber_inquiry_attachments FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM chamber_inquiries i
    WHERE i.id = chamber_inquiry_attachments.inquiry_id
      AND (
        EXISTS (SELECT 1 FROM chambers c WHERE c.id = i.chamber_id AND c.user_id = auth.uid())
        OR EXISTS (
          SELECT 1 FROM chamber_admins ca
          WHERE ca.chamber_id = i.chamber_id AND ca.user_id = auth.uid()
        )
      )
  ));

-- Writes are service-role only: the upload is staged by the server after the
-- path, size and type have been checked, and the client never gets an INSERT.
REVOKE ALL ON public.chamber_inquiry_attachments FROM anon, authenticated;
GRANT SELECT (id, inquiry_id, message_id, file_name, mime_type, size_bytes, created_at)
  ON public.chamber_inquiry_attachments TO authenticated;

-- ---------------------------------------------------------------------------
-- The bucket
-- ---------------------------------------------------------------------------
-- Private, 5MB per object, and the mime allowlist is enforced by storage itself
-- as a second line behind the application check.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'inquiry-attachments',
  'inquiry-attachments',
  false,
  5242880,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'text/plain',
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- No storage.objects policies. Nothing is read or written with the anon or
-- authenticated key: uploads go through a signed upload URL minted by the
-- server for one exact path, and downloads through a signed URL issued after
-- the thread's own authorisation passes.
