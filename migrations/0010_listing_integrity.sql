ALTER TABLE announcements ADD COLUMN position_requirements_snapshot TEXT;

DROP TRIGGER log_announcement_requirements;
CREATE TRIGGER log_announcement_requirements
AFTER UPDATE OF criteria_json, position_requirements_snapshot ON announcements
WHEN NEW.is_demo = 0 AND NEW.notice_type = 'ilan' AND NEW.cancellation_url IS NULL
  AND NEW.source = OLD.source AND NEW.source_url = OLD.source_url
  AND json_extract(OLD.criteria_json, '$.requirementsReviewed') = 1
  AND json_extract(NEW.criteria_json, '$.requirementsReviewed') = 1
  AND (
    json_remove(NEW.criteria_json, '$.summaryLines', '$.extractedTextExcerpt', '$.evidence', '$.detailParserVersion')
      <> json_remove(OLD.criteria_json, '$.summaryLines', '$.extractedTextExcerpt', '$.evidence', '$.detailParserVersion')
    OR EXISTS (
      SELECT 1 FROM json_each(OLD.position_requirements_snapshot) before
      JOIN json_each(NEW.position_requirements_snapshot) after ON before.key = after.key
      WHERE json_extract(before.value, '$.title') = json_extract(after.value, '$.title')
        AND json_extract(before.value, '$.city') = json_extract(after.value, '$.city')
        AND before.value <> after.value
    )
  )
BEGIN
  INSERT INTO announcement_updates (announcement_id, kind, previous_value, current_value, official_url, created_at)
  VALUES (NEW.id, 'requirements',
    COALESCE((SELECT json_extract(before.value, '$.minKpssScore')
      FROM json_each(OLD.position_requirements_snapshot) before
      JOIN json_each(NEW.position_requirements_snapshot) after ON before.key = after.key
      WHERE json_extract(before.value, '$.title') = json_extract(after.value, '$.title')
        AND json_extract(before.value, '$.city') = json_extract(after.value, '$.city')
        AND json_extract(before.value, '$.minKpssScore') IS NOT json_extract(after.value, '$.minKpssScore')
      LIMIT 1), json_extract(OLD.criteria_json, '$.minKpssScore')),
    COALESCE((SELECT json_extract(after.value, '$.minKpssScore')
      FROM json_each(OLD.position_requirements_snapshot) before
      JOIN json_each(NEW.position_requirements_snapshot) after ON before.key = after.key
      WHERE json_extract(before.value, '$.title') = json_extract(after.value, '$.title')
        AND json_extract(before.value, '$.city') = json_extract(after.value, '$.city')
        AND json_extract(before.value, '$.minKpssScore') IS NOT json_extract(after.value, '$.minKpssScore')
      LIMIT 1), json_extract(NEW.criteria_json, '$.minKpssScore')),
    NEW.source_url, NEW.updated_at);
END;

CREATE TABLE verified_announcement_aliases (
  alias_id TEXT PRIMARY KEY,
  canonical_id TEXT NOT NULL
);
INSERT INTO verified_announcement_aliases (alias_id, canonical_id) VALUES
  ('sbb-f12bc7d48297a0f5', 'kariyer_kapisi-kariyer_kapisi-8b27a0d4-9c23-4999-92f2-90964dfa52f2'),
  ('iskur-fcbda5020bde9a32', 'kariyer_kapisi-kariyer_kapisi-8b27a0d4-9c23-4999-92f2-90964dfa52f2');

UPDATE announcements AS target
SET verified_sources_json = (
  SELECT json_group_array(json(ref)) FROM (
    SELECT value AS ref FROM json_each(target.verified_sources_json)
    UNION
    SELECT json_object('source', target.source, 'sourceName', target.source_name, 'url', target.source_url)
    UNION
    SELECT json_object('source', source.source, 'sourceName', source.source_name, 'url', source.source_url)
    FROM announcements source JOIN verified_announcement_aliases alias ON alias.alias_id = source.id
    WHERE alias.canonical_id = target.id
  )
)
WHERE id IN (SELECT canonical_id FROM verified_announcement_aliases);

INSERT INTO saved_announcements (user_id, announcement_id, created_at, application_progress)
SELECT s.user_id, a.canonical_id, s.created_at, s.application_progress
FROM saved_announcements s JOIN verified_announcement_aliases a ON a.alias_id = s.announcement_id
WHERE EXISTS (SELECT 1 FROM announcements target WHERE target.id = a.canonical_id)
ON CONFLICT (user_id, announcement_id) DO UPDATE SET
  created_at = MIN(saved_announcements.created_at, excluded.created_at),
  application_progress = CASE
    WHEN 'applied' IN (saved_announcements.application_progress, excluded.application_progress) THEN 'applied'
    WHEN 'preparing' IN (saved_announcements.application_progress, excluded.application_progress) THEN 'preparing'
    ELSE 'saved' END;

INSERT OR IGNORE INTO application_checklist (user_id, announcement_id, item)
SELECT c.user_id, a.canonical_id, c.item FROM application_checklist c
JOIN verified_announcement_aliases a ON a.alias_id = c.announcement_id
JOIN saved_announcements s ON s.user_id = c.user_id AND s.announcement_id = a.canonical_id;

INSERT OR IGNORE INTO announcement_alert_deliveries
  (user_id, announcement_id, channel, destination_id, lease_token, next_attempt_at, sent_at)
SELECT d.user_id, a.canonical_id, d.channel, d.destination_id, NULL, d.next_attempt_at, d.sent_at
FROM announcement_alert_deliveries d JOIN verified_announcement_aliases a ON a.alias_id = d.announcement_id
WHERE d.sent_at IS NOT NULL AND EXISTS (SELECT 1 FROM announcements target WHERE target.id = a.canonical_id);

DELETE FROM saved_announcements WHERE announcement_id IN (
  SELECT a.alias_id FROM verified_announcement_aliases a JOIN announcements target ON target.id = a.canonical_id
);

UPDATE OR IGNORE announcement_updates AS event
SET announcement_id = (SELECT canonical_id FROM verified_announcement_aliases WHERE alias_id = event.announcement_id)
WHERE announcement_id IN (
  SELECT a.alias_id FROM verified_announcement_aliases a JOIN announcements target ON target.id = a.canonical_id
);
