-- Seeds a pending site-visit request on the demo installation for "XYZ
-- Ceylon works" (installations.id = d00d7a06-0000-4000-8000-000000000003,
-- from seed-demo-installation.sql), so the Site visits page has something
-- real to confirm/propose against.
--
-- Idempotent: fixed ids, ON CONFLICT DO NOTHING.
--
-- Also seeds one active technician membership, since the company only has a
-- company_admin so far and confirming/proposing a visit requires a technician.
--
-- Run with:
--   docker exec -i solarlanka-postgres-1 psql -U solarlanka_dev -d solarlanka_dev \
--     < backend/scripts/seed-demo-site-visits.sql

INSERT INTO "user" (id, name, email, email_verified)
VALUES (
  'd00d7a0b-0000-4000-8000-000000000001',
  'Nimal Perera',
  'nimal.perera+demo-tech@example.com',
  true
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO app_users (id, clerk_subject, role)
VALUES (
  'd00d7a0b-0000-4000-8000-000000000002',
  'd00d7a0b-0000-4000-8000-000000000001',
  'customer'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO company_memberships (id, user_id, company_id, role, status)
VALUES (
  'd00d7a0b-0000-4000-8000-000000000003',
  'd00d7a0b-0000-4000-8000-000000000002',
  'f9a44275-314b-4769-8113-c08739b6b951',
  'technician',
  'active'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO site_visits (id, installation_id, requested_by, status, timezone, note)
VALUES (
  'd00d7a09-0000-4000-8000-000000000001',
  'd00d7a06-0000-4000-8000-000000000003',
  'f7b6a8b0-4091-42b0-9d36-000000000013',
  'requested',
  'Asia/Colombo',
  'Prefer a morning slot if possible.'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO site_visit_slots (id, visit_id, position, kind, starts_at, ends_at)
VALUES
  (
    'd00d7a0a-0000-4000-8000-000000000001',
    'd00d7a09-0000-4000-8000-000000000001',
    1, 'preferred',
    now() + interval '3 days' + interval '2 hours',
    now() + interval '3 days' + interval '4 hours'
  ),
  (
    'd00d7a0a-0000-4000-8000-000000000002',
    'd00d7a09-0000-4000-8000-000000000001',
    2, 'preferred',
    now() + interval '4 days' + interval '2 hours',
    now() + interval '4 days' + interval '4 hours'
  )
ON CONFLICT (id) DO NOTHING;
