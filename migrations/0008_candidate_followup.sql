ALTER TABLE announcements ADD COLUMN cancellation_url TEXT;
ALTER TABLE announcements ADD COLUMN last_detail_review_at TEXT;

CREATE TABLE announcement_updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  announcement_id TEXT NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('deadline', 'requirements', 'correction', 'cancellation', 'followup')),
  previous_value TEXT,
  current_value TEXT,
  official_url TEXT NOT NULL,
  notice_id TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (announcement_id, notice_id)
);

CREATE INDEX idx_announcement_updates_item ON announcement_updates (announcement_id, id DESC);
CREATE INDEX idx_announcement_updates_recent ON announcement_updates (created_at);
CREATE INDEX idx_saved_announcements_item ON saved_announcements (announcement_id, created_at);

CREATE TRIGGER log_announcement_deadline
AFTER UPDATE OF deadline_at ON announcements
WHEN NEW.is_demo = 0 AND NEW.notice_type = 'ilan' AND NEW.cancellation_url IS NULL
  AND NEW.source = OLD.source
  AND NEW.deadline_at <> OLD.deadline_at
  AND date(NEW.deadline_at, '+0 days') = NEW.deadline_at
  AND date(OLD.deadline_at, '+0 days') = OLD.deadline_at
  AND NEW.deadline_at > NEW.published_at AND OLD.deadline_at > OLD.published_at
  AND NEW.source IN ('kariyer_kapisi', 'sbb', 'ilan_gov')
BEGIN
  INSERT INTO announcement_updates (announcement_id, kind, previous_value, current_value, official_url, created_at)
  VALUES (NEW.id, 'deadline', OLD.deadline_at, NEW.deadline_at, NEW.source_url, NEW.updated_at);
END;

CREATE TRIGGER log_announcement_requirements
AFTER UPDATE OF criteria_json ON announcements
WHEN NEW.is_demo = 0 AND NEW.notice_type = 'ilan' AND NEW.cancellation_url IS NULL
  AND NEW.source = OLD.source AND NEW.source_url = OLD.source_url
  AND json_extract(OLD.criteria_json, '$.requirementsReviewed') = 1
  AND json_extract(NEW.criteria_json, '$.requirementsReviewed') = 1
  AND json_remove(NEW.criteria_json, '$.summaryLines', '$.extractedTextExcerpt', '$.evidence')
    <> json_remove(OLD.criteria_json, '$.summaryLines', '$.extractedTextExcerpt', '$.evidence')
BEGIN
  INSERT INTO announcement_updates (announcement_id, kind, previous_value, current_value, official_url, created_at)
  VALUES (NEW.id, 'requirements',
    json_extract(OLD.criteria_json, '$.minKpssScore'),
    json_extract(NEW.criteria_json, '$.minKpssScore'), NEW.source_url, NEW.updated_at);
END;

CREATE TABLE application_checklist (
  user_id TEXT NOT NULL,
  announcement_id TEXT NOT NULL,
  item TEXT NOT NULL CHECK (length(item) BETWEEN 1 AND 160),
  PRIMARY KEY (user_id, announcement_id, item),
  FOREIGN KEY (user_id, announcement_id) REFERENCES saved_announcements (user_id, announcement_id) ON DELETE CASCADE
);

CREATE TABLE named_candidate_profiles (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slot INTEGER NOT NULL CHECK (slot IN (2, 3)),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 48),
  profile_json TEXT NOT NULL CHECK (json_valid(profile_json)),
  alerts_enabled INTEGER NOT NULL DEFAULT 1 CHECK (alerts_enabled IN (0, 1)),
  PRIMARY KEY (user_id, slot)
);

-- Preserve the verified cancellation already served by application-status.ts.
UPDATE announcements SET cancellation_url =
  'https://www.resmigazete.gov.tr/ilanlar/eskiilanlar/2026/11/20261127-4-2.pdf'
WHERE id IN ('sbb-19e513b2ca14a4ca', 'iskur-b727b9192671a043');
