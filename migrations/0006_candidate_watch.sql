ALTER TABLE user_profiles ADD COLUMN watch_preferences_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE announcement_positions ADD COLUMN criteria_json TEXT;

CREATE TABLE announcement_alert_deliveries (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  announcement_id TEXT NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'push')),
  destination_id TEXT NOT NULL,
  lease_token TEXT,
  next_attempt_at TEXT NOT NULL,
  sent_at TEXT,
  PRIMARY KEY (user_id, announcement_id, channel, destination_id)
);

INSERT INTO announcement_alert_deliveries
  (user_id, announcement_id, channel, destination_id, next_attempt_at, sent_at)
SELECT user_id, announcement_id, 'email', '', MIN(sent_at), MIN(sent_at)
FROM reminder_logs
WHERE reminder_type = 'new_announcement' OR reminder_type LIKE 'saved_search:%'
GROUP BY user_id, announcement_id;

INSERT INTO announcement_alert_deliveries
  (user_id, announcement_id, channel, destination_id, next_attempt_at, sent_at)
SELECT log.user_id, log.announcement_id, 'push', sub.id, MIN(log.sent_at), MIN(log.sent_at)
FROM reminder_logs log JOIN push_subscriptions sub ON sub.user_id = log.user_id
WHERE log.reminder_type = 'push_new_announcement' OR log.reminder_type LIKE 'push_saved_search:%'
GROUP BY log.user_id, log.announcement_id, sub.id;

ALTER TABLE announcements ADD COLUMN source_listed_on TEXT;
ALTER TABLE source_checkpoints ADD COLUMN last_successful_runner TEXT;
ALTER TABLE source_checkpoints ADD COLUMN last_transfer_ms INTEGER;
ALTER TABLE source_checkpoints ADD COLUMN last_full_fetch_gap_ms INTEGER;
