-- Seeds two fictional quotation requests/deliveries addressed to the
-- real demo company "XYZ Ceylon works" (f9a44275-314b-4769-8113-c08739b6b951),
-- reusing the existing demo customer (demo_seed_customer), so the Enquiries
-- inbox has something real to render while customer-mobile (the app that
-- will create real enquiries) doesn't exist yet.
--
-- Idempotent: every id is fixed, inserts use ON CONFLICT DO NOTHING.
--
-- Run with:
--   docker exec -i solarlanka-postgres-1 psql -U solarlanka_dev -d solarlanka_dev \
--     < backend/scripts/seed-demo-enquiries.sql

INSERT INTO quotation_requests (id, customer_id, requirements, status)
VALUES (
  'd00d7a01-0000-4000-8000-000000000001',
  'f7b6a8b0-4091-42b0-9d36-000000000013',
  '{"district": "Gampaha", "monthly_consumption_kwh": "420.000", "details": "Two-storey house, south-facing roof, interested in a 5kW system with battery backup."}',
  'submitted'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO request_deliveries (id, request_id, company_id, status)
VALUES (
  'd00d7a02-0000-4000-8000-000000000001',
  'd00d7a01-0000-4000-8000-000000000001',
  'f9a44275-314b-4769-8113-c08739b6b951',
  'submitted'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO quotation_requests (id, customer_id, requirements, status)
VALUES (
  'd00d7a01-0000-4000-8000-000000000002',
  'f7b6a8b0-4091-42b0-9d36-000000000013',
  '{"district": "Colombo", "monthly_consumption_kwh": "260.000", "details": "Small apartment rooftop, mainly curious about payback period and warranty terms."}',
  'submitted'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO request_deliveries (id, request_id, company_id, status)
VALUES (
  'd00d7a02-0000-4000-8000-000000000002',
  'd00d7a01-0000-4000-8000-000000000002',
  'f9a44275-314b-4769-8113-c08739b6b951',
  'viewed'
)
ON CONFLICT (id) DO NOTHING;
