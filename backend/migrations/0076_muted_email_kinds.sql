-- The kinds of email a person has switched off. New-message emails start off.
ALTER TABLE notification_preferences
  ADD COLUMN IF NOT EXISTS muted_kinds text[] NOT NULL DEFAULT '{message.received}';
