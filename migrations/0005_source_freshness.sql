ALTER TABLE source_checkpoints ADD COLUMN last_successful_fetch_at TEXT;
ALTER TABLE source_checkpoints ADD COLUMN last_successful_ingest_at TEXT;
