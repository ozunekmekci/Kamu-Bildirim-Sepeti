ALTER TABLE announcements ADD COLUMN last_detail_attempt_at TEXT;
ALTER TABLE announcements ADD COLUMN last_detail_error TEXT;

CREATE INDEX IF NOT EXISTS idx_announcements_detail_retry
ON announcements(source, status, last_detail_attempt_at);
