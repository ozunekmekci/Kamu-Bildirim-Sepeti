ALTER TABLE saved_announcements ADD COLUMN application_progress TEXT NOT NULL DEFAULT 'saved'
  CHECK (application_progress IN ('saved', 'preparing', 'applied'));
