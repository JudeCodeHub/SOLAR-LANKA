-- Which apps show a notification, and the kinds a person hides on screen.
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS target_apps text[] NOT NULL DEFAULT '{}';
ALTER TABLE notification_preferences
  ADD COLUMN IF NOT EXISTS muted_screen_kinds text[] NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS ix_notifications_unread
  ON notifications (recipient_id) WHERE read_at IS NULL;
