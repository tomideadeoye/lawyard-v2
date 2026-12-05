-- Private bucket for logical snapshots.
--
-- The project is on the free plan: no daily backups, no point-in-time recovery.
-- `scripts/snapshot-data.mjs` writes a gzipped JSONL copy of every table here so
-- a bad deploy or a mistaken delete has something to fall back on. Nothing is
-- served from this bucket — it is service-role only.

insert into storage.buckets (id, name, public)
values ('backups', 'backups', false)
on conflict (id) do nothing;
