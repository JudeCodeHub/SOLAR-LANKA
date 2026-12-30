-- Seeds one installation that is part of the way through, for the demo company
-- "XYZ Ceylon works": three steps completed and equipment delivery in progress.
-- The completed steps carry no proof files, which would need real uploads.
--
-- Idempotent: every id is fixed, inserts use ON CONFLICT DO NOTHING.
--
-- Run with:
--   docker exec -i solarlanka-postgres-1 psql -U solarlanka_dev -d solarlanka_dev \
--     < backend/scripts/seed-demo-installation-in-progress.sql

BEGIN;

INSERT INTO quotation_requests (id, customer_id, requirements, status)
VALUES (
  'd00d7a01-0000-4000-8000-000000000004',
  'd00d7b00-0000-4000-8000-000000000002',
  '{"district": "Kurunegala", "monthly_consumption_kwh": "680.000", "details": "Single-storey house, tiled roof, wants an 8 kW system."}',
  'closed'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO request_deliveries (id, request_id, company_id, status)
VALUES ('d00d7a02-0000-4000-8000-000000000004', 'd00d7a01-0000-4000-8000-000000000004', 'f9a44275-314b-4769-8113-c08739b6b951', 'closed')
ON CONFLICT (id) DO NOTHING;

INSERT INTO quotations (id, delivery_id)
VALUES ('d00d7a04-0000-4000-8000-000000000004', 'd00d7a02-0000-4000-8000-000000000004')
ON CONFLICT (id) DO NOTHING;

INSERT INTO quotation_revisions (
  id, quotation_id, request_id, revision_number, status, currency,
  subtotal, discount, tax, total, sent_at, valid_until,
  discount_kind, discount_value, tax_rate_percent, capacity_kwp,
  warranty_terms, exclusions, validity_days
)
VALUES (
  'd00d7a05-0000-4000-8000-000000000004', 'd00d7a04-0000-4000-8000-000000000004', 'd00d7a01-0000-4000-8000-000000000004', 1, 'accepted', 'LKR',
  1650000.00, 0.00, 0.00, 1650000.00,
  now() - interval '15 days', now() + interval '15 days',
  'none', 0.00, 0.00, 8.000,
  '10 years parts and labour', 'Excludes scaffolding and electrical upgrades', 30
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO installations (id, accepted_revision_id, created_at)
VALUES ('d00d7a06-0000-4000-8000-000000000004', 'd00d7a05-0000-4000-8000-000000000004', now() - interval '14 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO installation_milestones (id, installation_id, position, kind, status)
VALUES
  ('d00d7a07-0000-4000-8000-000000000101', 'd00d7a06-0000-4000-8000-000000000004', 1, 'site_survey', 'completed'),
  ('d00d7a07-0000-4000-8000-000000000102', 'd00d7a06-0000-4000-8000-000000000004', 2, 'system_design', 'completed'),
  ('d00d7a07-0000-4000-8000-000000000103', 'd00d7a06-0000-4000-8000-000000000004', 3, 'permits_and_approvals', 'completed'),
  ('d00d7a07-0000-4000-8000-000000000104', 'd00d7a06-0000-4000-8000-000000000004', 4, 'equipment_delivery', 'in_progress'),
  ('d00d7a07-0000-4000-8000-000000000105', 'd00d7a06-0000-4000-8000-000000000004', 5, 'installation_work', 'pending'),
  ('d00d7a07-0000-4000-8000-000000000106', 'd00d7a06-0000-4000-8000-000000000004', 6, 'inspection_and_testing', 'pending'),
  ('d00d7a07-0000-4000-8000-000000000107', 'd00d7a06-0000-4000-8000-000000000004', 7, 'commissioning', 'pending'),
  ('d00d7a07-0000-4000-8000-000000000108', 'd00d7a06-0000-4000-8000-000000000004', 8, 'customer_handover', 'pending')
ON CONFLICT (id) DO NOTHING;

INSERT INTO installation_milestone_events (id, milestone_id, actor_id, from_status, to_status, created_at)
VALUES
  ('d00d7a08-0000-4000-8000-000000000101', 'd00d7a07-0000-4000-8000-000000000101', 'ab4cdee5-5bd1-44a9-890d-d8304c223729', 'pending', 'in_progress', now() - interval '13 days'),
  ('d00d7a08-0000-4000-8000-000000000102', 'd00d7a07-0000-4000-8000-000000000101', 'ab4cdee5-5bd1-44a9-890d-d8304c223729', 'in_progress', 'completed', now() - interval '12 days'),
  ('d00d7a08-0000-4000-8000-000000000103', 'd00d7a07-0000-4000-8000-000000000102', 'ab4cdee5-5bd1-44a9-890d-d8304c223729', 'pending', 'in_progress', now() - interval '10 days'),
  ('d00d7a08-0000-4000-8000-000000000104', 'd00d7a07-0000-4000-8000-000000000102', 'ab4cdee5-5bd1-44a9-890d-d8304c223729', 'in_progress', 'completed', now() - interval '9 days'),
  ('d00d7a08-0000-4000-8000-000000000105', 'd00d7a07-0000-4000-8000-000000000103', 'ab4cdee5-5bd1-44a9-890d-d8304c223729', 'pending', 'in_progress', now() - interval '6 days'),
  ('d00d7a08-0000-4000-8000-000000000106', 'd00d7a07-0000-4000-8000-000000000103', 'ab4cdee5-5bd1-44a9-890d-d8304c223729', 'in_progress', 'completed', now() - interval '5 days'),
  ('d00d7a08-0000-4000-8000-000000000107', 'd00d7a07-0000-4000-8000-000000000104', 'ab4cdee5-5bd1-44a9-890d-d8304c223729', 'pending', 'in_progress', now() - interval '3 days')
ON CONFLICT (id) DO NOTHING;

COMMIT;
