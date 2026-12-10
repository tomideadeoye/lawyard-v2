-- Editable site copy.
--
-- Tobi asked for a way to correct the words on the site himself ("I would like
-- to be able to create some time… to go into every place where I feel like this
-- text needs to be corrected"). This is the smallest thing that makes that real:
-- a key/value table, public to read (it is copy), writable only by an admin.
--
-- A key is only editable *and* live if a page reads it. Wiring is code: adding a
-- row here does nothing on its own, which the admin screen says plainly.

CREATE TABLE IF NOT EXISTS site_text (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  label      TEXT NOT NULL,
  area       TEXT NOT NULL DEFAULT 'general',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE site_text ENABLE ROW LEVEL SECURITY;

-- The copy is public: every visitor already sees it rendered.
DROP POLICY IF EXISTS "Site text is public copy" ON site_text;
CREATE POLICY "Site text is public copy"
  ON site_text FOR SELECT
  USING (true);

-- Same admin test as the rest of the schema.
DROP POLICY IF EXISTS "Admins manage site text" ON site_text;
CREATE POLICY "Admins manage site text"
  ON site_text FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));

INSERT INTO site_text (key, value, label, area) VALUES
  (
    'directory.hero.subtitle',
    'Your trusted legal directory. Find verified lawyers, distinguished law firms, and trusted counsel across every practice area.',
    'Directory home — subtitle under the headline',
    'directory'
  ),
  (
    'about.intro',
    'Lawyard is a legal media and services platform. We publish legal news, analysis and interviews, and we run a directory where clients can find lawyers and law firms.',
    'About page — opening paragraph',
    'about'
  ),
  (
    'footer.about',
    'Lawyard is a legal media and services platform that provides enlightenment and access to legal services to members of the public (individuals and businesses) while also assisting lawyers with information on new trends and resources in various areas of practice.',
    'Footer — About Lawyard paragraph',
    'footer'
  ),
  (
    'newsletter.title',
    'Subscribe to Lawyard Newsletter',
    'Newsletter banner — heading',
    'newsletter'
  ),
  (
    'newsletter.subtitle',
    'Receive a weekly brief on legal, regulatory and policy developments.',
    'Newsletter banner — subheading',
    'newsletter'
  )
ON CONFLICT (key) DO NOTHING;
