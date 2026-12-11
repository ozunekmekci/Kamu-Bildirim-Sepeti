-- The same index serves the 30-day cutoff and the latest runs in reverse order.
CREATE INDEX IF NOT EXISTS idx_sync_runs_started_at
  ON sync_runs(started_at);

-- Keep reviewed positions (including explicit false) out of the retry lookup.
CREATE INDEX IF NOT EXISTS idx_positions_missing_review
  ON announcement_positions(announcement_id)
  WHERE json_extract(criteria_json, '$.requirementsReviewed') IS NULL;

PRAGMA optimize;
