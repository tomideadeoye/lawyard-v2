-- The naira rate for a dollar, in one place.
--
-- Tobi's decision (7 Dec 2026): the firm plan stays at ₦1,000,000 and a firm
-- outside Nigeria pays the dollar equivalent. The lawyer tiers are priced in
-- dollars and charged in naira. Both directions need the same number, so the
-- rate is stored once, editable from the admin settings screen, and empty until
-- someone sets it — an unset rate blocks the sale rather than inventing one.
--
-- Which rate is a policy choice (official window or the rate firms actually
-- see), so it is not fetched automatically.

INSERT INTO app_settings (key, value, description) VALUES
  ('usd_ngn_rate', '', 'Naira per US dollar. Prices in the other currency are converted at this rate; empty blocks checkout.')
ON CONFLICT (key) DO NOTHING;
