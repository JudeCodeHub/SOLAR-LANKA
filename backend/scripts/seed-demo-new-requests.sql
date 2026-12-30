-- Replaces the demo company's requests with three new, untouched ones.
-- Development only. It deletes every request addressed to "XYZ Ceylon works"
-- together with the quotations, installations, site visits and support cases
-- that hang from them, then adds three demo requests.
--
-- Run with:
--   docker exec -i solarlanka-postgres-1 psql -v ON_ERROR_STOP=1 -U solarlanka_dev -d solarlanka_dev \
--     < backend/scripts/seed-demo-new-requests.sql

BEGIN;

CREATE TEMP TABLE old_deliveries ON COMMIT DROP AS
  SELECT id, request_id FROM request_deliveries
  WHERE company_id = 'f9a44275-314b-4769-8113-c08739b6b951';
CREATE TEMP TABLE old_quotations ON COMMIT DROP AS
  SELECT id FROM quotations WHERE delivery_id IN (SELECT id FROM old_deliveries);
CREATE TEMP TABLE old_revisions ON COMMIT DROP AS
  SELECT id FROM quotation_revisions WHERE quotation_id IN (SELECT id FROM old_quotations);
CREATE TEMP TABLE old_installations ON COMMIT DROP AS
  SELECT id FROM installations WHERE accepted_revision_id IN (SELECT id FROM old_revisions);
CREATE TEMP TABLE old_visits ON COMMIT DROP AS
  SELECT id FROM site_visits WHERE installation_id IN (SELECT id FROM old_installations);
CREATE TEMP TABLE old_cases ON COMMIT DROP AS
  SELECT id FROM support_cases WHERE installation_id IN (SELECT id FROM old_installations);

DELETE FROM support_case_assignments WHERE case_id IN (SELECT id FROM old_cases);
DELETE FROM support_case_attachments WHERE case_id IN (SELECT id FROM old_cases);
DELETE FROM support_case_updates WHERE case_id IN (SELECT id FROM old_cases);
DELETE FROM support_cases WHERE id IN (SELECT id FROM old_cases);

DELETE FROM site_visit_events WHERE visit_id IN (SELECT id FROM old_visits);
DELETE FROM site_visit_evidence WHERE visit_id IN (SELECT id FROM old_visits);
DELETE FROM site_visit_notes WHERE visit_id IN (SELECT id FROM old_visits);
DELETE FROM site_visit_slots WHERE visit_id IN (SELECT id FROM old_visits);
DELETE FROM site_visits WHERE id IN (SELECT id FROM old_visits);

DELETE FROM installation_milestone_events WHERE milestone_id IN
  (SELECT id FROM installation_milestones WHERE installation_id IN (SELECT id FROM old_installations));
DELETE FROM installation_milestones WHERE installation_id IN (SELECT id FROM old_installations);
DELETE FROM installation_assignments WHERE installation_id IN (SELECT id FROM old_installations);
DELETE FROM installation_internal_notes WHERE installation_id IN (SELECT id FROM old_installations);
DELETE FROM installations WHERE id IN (SELECT id FROM old_installations);

-- Issued quotations are protected by triggers until reopened as drafts.
UPDATE quotation_revisions SET status = 'draft' WHERE id IN (SELECT id FROM old_revisions);
DELETE FROM quotation_exports WHERE revision_id IN (SELECT id FROM old_revisions);
DELETE FROM quotation_line_items WHERE revision_id IN (SELECT id FROM old_revisions);
DELETE FROM quotation_revisions WHERE id IN (SELECT id FROM old_revisions);
DELETE FROM quotations WHERE id IN (SELECT id FROM old_quotations);

DELETE FROM request_delivery_notes WHERE delivery_id IN (SELECT id FROM old_deliveries);
DELETE FROM request_deliveries WHERE id IN (SELECT id FROM old_deliveries);
-- Keep a request that another company also received.
DELETE FROM quotation_requests WHERE id IN (SELECT request_id FROM old_deliveries)
  AND id NOT IN (SELECT request_id FROM request_deliveries);

INSERT INTO "user" (id, name, email) VALUES
  ('demo_customer_dilani', 'Dilani Jayawardena', 'dilani.jayawardena@example.com'),
  ('demo_customer_chaminda', 'Chaminda Rathnayake', 'chaminda.rathnayake@example.com'),
  ('demo_customer_fathima', 'Fathima Nazeer', 'fathima.nazeer@example.com')
ON CONFLICT (id) DO NOTHING;

INSERT INTO app_users (id, clerk_subject, role) VALUES
  ('d00d7b00-0000-4000-8000-000000000001', 'demo_customer_dilani', 'customer'),
  ('d00d7b00-0000-4000-8000-000000000002', 'demo_customer_chaminda', 'customer'),
  ('d00d7b00-0000-4000-8000-000000000003', 'demo_customer_fathima', 'customer')
ON CONFLICT (id) DO NOTHING;

INSERT INTO quotation_requests (id, customer_id, requirements, status, created_at) VALUES
  ('d00d7b01-0000-4000-8000-000000000001', 'd00d7b00-0000-4000-8000-000000000001',
   '{"district": "Galle", "monthlyConsumptionKwh": 380, "details": "Single-storey house with a tiled roof. Would like to reduce the monthly electricity bill."}',
   'submitted', now() - interval '3 days'),
  ('d00d7b01-0000-4000-8000-000000000002', 'd00d7b00-0000-4000-8000-000000000002',
   '{"district": "Kurunegala", "monthlyConsumptionKwh": 620, "details": "Home with a small workshop. Interested in a system that covers daytime usage."}',
   'submitted', now() - interval '1 day'),
  ('d00d7b01-0000-4000-8000-000000000003', 'd00d7b00-0000-4000-8000-000000000003',
   '{"district": "Colombo", "monthlyConsumptionKwh": 240, "details": "Flat concrete roof. Asking about battery backup during power cuts."}',
   'submitted', now() - interval '2 hours');

INSERT INTO request_deliveries (id, request_id, company_id, status, created_at)
SELECT ('d00d7b02' || substr(id::text, 9))::uuid, id, 'f9a44275-314b-4769-8113-c08739b6b951', 'submitted', created_at
FROM quotation_requests WHERE id::text LIKE 'd00d7b01-%';

COMMIT;
