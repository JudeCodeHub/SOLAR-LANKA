-- Seeds a full accepted-quotation -> installation chain for the real demo
-- company "XYZ Ceylon works" (f9a44275-314b-4769-8113-c08739b6b951), so the
-- Installations page has something real to render while customer-mobile
-- (which would normally drive request -> quotation -> acceptance) doesn't
-- exist yet.
--
-- Idempotent: every id is fixed, inserts use ON CONFLICT DO NOTHING.
--
-- Run with:
--   docker exec -i solarlanka-postgres-1 psql -U solarlanka_dev -d solarlanka_dev \
--     < backend/scripts/seed-demo-installation.sql

INSERT INTO quotation_requests (id, customer_id, requirements, status)
VALUES (
  'd00d7a01-0000-4000-8000-000000000003',
  'f7b6a8b0-4091-42b0-9d36-000000000013',
  '{"district": "Kandy", "monthly_consumption_kwh": "510.000", "details": "Detached house, flat roof, wants a 6kW system."}',
  'closed'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO request_deliveries (id, request_id, company_id, status)
VALUES (
  'd00d7a02-0000-4000-8000-000000000003',
  'd00d7a01-0000-4000-8000-000000000003',
  'f9a44275-314b-4769-8113-c08739b6b951',
  'closed'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO quotations (id, delivery_id)
VALUES (
  'd00d7a04-0000-4000-8000-000000000003',
  'd00d7a02-0000-4000-8000-000000000003'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO quotation_revisions (
  id, quotation_id, request_id, revision_number, status, currency,
  subtotal, discount, tax, total, sent_at, valid_until,
  discount_kind, discount_value, tax_rate_percent, capacity_kwp,
  warranty_terms, exclusions, validity_days
)
VALUES (
  'd00d7a05-0000-4000-8000-000000000003',
  'd00d7a04-0000-4000-8000-000000000003',
  'd00d7a01-0000-4000-8000-000000000003',
  1,
  'accepted',
  'LKR',
  1200000.00, 0.00, 0.00, 1200000.00,
  now() - interval '20 days', now() + interval '10 days',
  'none', 0.00, 0.00, 6.000,
  '10 years parts and labour', 'Excludes scaffolding and electrical upgrades',
  30
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO installations (id, accepted_revision_id)
VALUES (
  'd00d7a06-0000-4000-8000-000000000003',
  'd00d7a05-0000-4000-8000-000000000003'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO installation_milestones (id, installation_id, position, kind, status)
VALUES
  ('d00d7a07-0000-4000-8000-000000000001', 'd00d7a06-0000-4000-8000-000000000003', 1, 'site_survey', 'completed'),
  ('d00d7a07-0000-4000-8000-000000000002', 'd00d7a06-0000-4000-8000-000000000003', 2, 'system_design', 'completed'),
  ('d00d7a07-0000-4000-8000-000000000003', 'd00d7a06-0000-4000-8000-000000000003', 3, 'permits_and_approvals', 'in_progress'),
  ('d00d7a07-0000-4000-8000-000000000004', 'd00d7a06-0000-4000-8000-000000000003', 4, 'equipment_delivery', 'pending'),
  ('d00d7a07-0000-4000-8000-000000000005', 'd00d7a06-0000-4000-8000-000000000003', 5, 'installation_work', 'pending'),
  ('d00d7a07-0000-4000-8000-000000000006', 'd00d7a06-0000-4000-8000-000000000003', 6, 'inspection_and_testing', 'pending'),
  ('d00d7a07-0000-4000-8000-000000000007', 'd00d7a06-0000-4000-8000-000000000003', 7, 'commissioning', 'pending'),
  ('d00d7a07-0000-4000-8000-000000000008', 'd00d7a06-0000-4000-8000-000000000003', 8, 'customer_handover', 'pending')
ON CONFLICT (id) DO NOTHING;

INSERT INTO installation_milestone_events (id, milestone_id, actor_id, from_status, to_status, reason, next_action)
VALUES (
  'd00d7a08-0000-4000-8000-000000000001',
  'd00d7a07-0000-4000-8000-000000000001',
  'ab4cdee5-5bd1-44a9-890d-d8304c223729',
  'in_progress', 'completed', NULL, NULL
)
ON CONFLICT (id) DO NOTHING;
