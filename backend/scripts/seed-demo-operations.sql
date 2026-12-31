-- Sample installations and site visits for "XYZ Ceylon works",
-- consistent with each other. Development only.
--
-- It first DELETES every installation of that company, with its quotation,
-- payments and visits. Requests without an installation stay.
-- Needs seed-demo-new-requests.sql, seed-demo-technicians.sql and the demo
-- customers to have been run before.
--
--   docker exec -i solarlanka-postgres-1 psql -v ON_ERROR_STOP=1 -U solarlanka_dev -d solarlanka_dev \
--     < backend/scripts/seed-demo-operations.sql
--   bash backend/scripts/seed-demo-submission.sh   # photographs waiting for review
--
--   Customer                Installation          Visit                        Repair charge
--   Dilani Jayawardena      completed             repair booked                none yet
--   Ruwan Fernando          completed             repair, outcome due          none yet
--   Kumari Silva            completed             repair done                  4,500 unpaid
--   Chaminda Rathnayake     equipment delivery    delivery and installation
--   Priya Nadarajah         site survey           survey booked
--   Sanduni Wickramasinghe  site survey           none yet: book it

BEGIN;

CREATE TEMP TABLE company ON COMMIT DROP AS
  SELECT 'f9a44275-314b-4769-8113-c08739b6b951'::uuid AS id,
         (SELECT user_id FROM company_memberships
           WHERE company_id = 'f9a44275-314b-4769-8113-c08739b6b951' AND role = 'company_admin' LIMIT 1) AS admin;

-- ---- remove the old sample jobs ----

CREATE TEMP TABLE old_installations ON COMMIT DROP AS
  SELECT i.id, rv.id AS revision_id, q.id AS quotation_id, rd.id AS delivery_id, rd.request_id
    FROM installations i
    JOIN quotation_revisions rv ON rv.id = i.accepted_revision_id
    JOIN quotations q ON q.id = rv.quotation_id
    JOIN request_deliveries rd ON rd.id = q.delivery_id
   WHERE rd.company_id = (SELECT id FROM company);
CREATE TEMP TABLE old_revisions ON COMMIT DROP AS
  SELECT id FROM quotation_revisions WHERE quotation_id IN (SELECT quotation_id FROM old_installations);
CREATE TEMP TABLE old_visits ON COMMIT DROP AS
  SELECT id FROM site_visits WHERE installation_id IN (SELECT id FROM old_installations);
CREATE TEMP TABLE old_cases ON COMMIT DROP AS
  SELECT id FROM support_cases WHERE installation_id IN (SELECT id FROM old_installations);

DELETE FROM conversations WHERE company_id = (SELECT id FROM company);
DELETE FROM outbox_events WHERE aggregate_id IN (SELECT id FROM old_visits UNION SELECT id FROM old_cases);
DELETE FROM support_case_assignments WHERE case_id IN (SELECT id FROM old_cases);
DELETE FROM support_case_attachments WHERE case_id IN (SELECT id FROM old_cases);
DELETE FROM support_case_updates WHERE case_id IN (SELECT id FROM old_cases);

DELETE FROM site_visit_helpers WHERE visit_id IN (SELECT id FROM old_visits);
DELETE FROM site_visit_events WHERE visit_id IN (SELECT id FROM old_visits);
DELETE FROM site_visit_evidence WHERE visit_id IN (SELECT id FROM old_visits);
DELETE FROM site_visit_notes WHERE visit_id IN (SELECT id FROM old_visits);
DELETE FROM site_visit_slots WHERE visit_id IN (SELECT id FROM old_visits);
DELETE FROM quotation_payments WHERE visit_id IN (SELECT id FROM old_visits);
DELETE FROM site_visits WHERE id IN (SELECT id FROM old_visits);
DELETE FROM support_cases WHERE id IN (SELECT id FROM old_cases);

DELETE FROM installation_submissions WHERE milestone_id IN
  (SELECT id FROM installation_milestones WHERE installation_id IN (SELECT id FROM old_installations));
DELETE FROM installation_milestone_events WHERE milestone_id IN
  (SELECT id FROM installation_milestones WHERE installation_id IN (SELECT id FROM old_installations));
DELETE FROM installation_milestones WHERE installation_id IN (SELECT id FROM old_installations);
DELETE FROM installation_assignments WHERE installation_id IN (SELECT id FROM old_installations);
DELETE FROM installation_internal_notes WHERE installation_id IN (SELECT id FROM old_installations);
DELETE FROM installations WHERE id IN (SELECT id FROM old_installations);

DELETE FROM quotation_payments WHERE revision_id IN (SELECT id FROM old_revisions);
-- Issued quotations are protected by triggers until reopened as drafts.
UPDATE quotation_revisions SET status = 'draft' WHERE id IN (SELECT id FROM old_revisions);
DELETE FROM quotation_exports WHERE revision_id IN (SELECT id FROM old_revisions);
DELETE FROM quotation_line_items WHERE revision_id IN (SELECT id FROM old_revisions);
DELETE FROM quotation_revisions WHERE id IN (SELECT id FROM old_revisions);
DELETE FROM quotations WHERE id IN (SELECT quotation_id FROM old_installations);
DELETE FROM request_delivery_notes WHERE delivery_id IN (SELECT delivery_id FROM old_installations);
DELETE FROM request_deliveries WHERE id IN (SELECT delivery_id FROM old_installations);
DELETE FROM quotation_requests WHERE id IN (SELECT request_id FROM old_installations)
  AND id NOT IN (SELECT request_id FROM request_deliveries);

-- ---- accepted quotations and their installations ----

CREATE TEMP TABLE job ON COMMIT DROP AS
SELECT j.*, a.id AS customer_id, lpad(j.n::text, 12, '0') AS tail
  FROM (VALUES
    (11, 'dilani.jayawardena@example.com',  'Galle',      410, 5.5, 1180000, 210, 8, 1180000),
    (12, 'ruwan.fernando@example.com',      'Gampaha',    360, 5.0, 1090000, 150, 8, 1090000),
    (13, 'kumari.silva@example.com',        'Matara',     290, 4.0,  920000, 260, 8,  920000),
    (4,  'chaminda.rathnayake@example.com', 'Kurunegala', 680, 8.0, 1650000,  18, 3,  825000),
    (15, 'priya.nadarajah@example.com',     'Kandy',      450, 6.0, 1320000,   6, 0,  660000),
    (16, 'sanduni.w@example.com',           'Colombo',    220, 3.0,  760000,   3, 0,  380000)
  ) AS j(n, email, district, units, kwp, price, age_days, done, paid)
  JOIN "user" u ON u.email = j.email
  JOIN app_users a ON a.clerk_subject = u.id;

INSERT INTO quotation_requests (id, customer_id, requirements, status, created_at)
SELECT ('d00d7a01-0000-4000-8000-' || tail)::uuid, customer_id,
       jsonb_build_object('district', district, 'monthlyConsumptionKwh', units,
                          'details', 'Residential rooftop system to reduce the monthly electricity bill.'),
       'closed', now() - make_interval(days => age_days + 10)
  FROM job;

INSERT INTO request_deliveries (id, request_id, company_id, status, created_at, viewed_at)
SELECT ('d00d7a02-0000-4000-8000-' || tail)::uuid, ('d00d7a01-0000-4000-8000-' || tail)::uuid,
       (SELECT id FROM company), 'closed', now() - make_interval(days => age_days + 10), now() - make_interval(days => age_days + 9)
  FROM job;

INSERT INTO quotations (id, delivery_id)
SELECT ('d00d7a04-0000-4000-8000-' || tail)::uuid, ('d00d7a02-0000-4000-8000-' || tail)::uuid FROM job;

INSERT INTO quotation_revisions (
  id, quotation_id, request_id, revision_number, status, currency, subtotal, discount, tax, total,
  capacity_kwp, warranty_terms, exclusions, validity_days, advance_percent, created_at
)
SELECT ('d00d7a05-0000-4000-8000-' || tail)::uuid, ('d00d7a04-0000-4000-8000-' || tail)::uuid,
       ('d00d7a01-0000-4000-8000-' || tail)::uuid, 1, 'draft', 'LKR', price, 0, 0, price,
       kwp, '10 years on parts and workmanship.', 'Scaffolding and upgrades to the existing wiring.', 30, 50,
       now() - make_interval(days => age_days + 6)
  FROM job;

INSERT INTO quotation_line_items (id, revision_id, position, description, quantity, unit_price, line_total)
SELECT gen_random_uuid(), ('d00d7a05-0000-4000-8000-' || j.tail)::uuid, l.position, l.description, 1,
       round(j.price * l.share), round(j.price * l.share)
  FROM job j
 CROSS JOIN (VALUES
   (1, 'Solar panels and mounting structure', 0.55),
   (2, 'Inverter', 0.25),
   (3, 'Installation, wiring and commissioning', 0.20)
 ) AS l(position, description, share);

UPDATE quotation_revisions r
   SET status = 'accepted', sent_at = now() - make_interval(days => j.age_days + 5),
       valid_until = now() - make_interval(days => j.age_days + 5) + interval '30 days'
  FROM job j WHERE r.id = ('d00d7a05-0000-4000-8000-' || j.tail)::uuid;

INSERT INTO quotation_payments (id, revision_id, amount, paid_on, method, reference)
SELECT gen_random_uuid(), ('d00d7a05-0000-4000-8000-' || tail)::uuid, paid,
       (now() - make_interval(days => age_days))::date, 'bank_transfer', 'SL-' || lpad(n::text, 4, '0')
  FROM job;

INSERT INTO installations (id, accepted_revision_id, created_at)
SELECT ('d00d7a06-0000-4000-8000-' || tail)::uuid, ('d00d7a05-0000-4000-8000-' || tail)::uuid,
       now() - make_interval(days => age_days)
  FROM job;

-- The step after the completed ones is the one in progress.
INSERT INTO installation_milestones (id, installation_id, position, kind, status)
SELECT ('d00d7a07-0000-4000-8000-' || lpad((CASE WHEN n = 4 THEN 100 ELSE n * 100 END + s.position)::text, 12, '0'))::uuid,
       ('d00d7a06-0000-4000-8000-' || tail)::uuid, s.position, s.kind,
       CASE WHEN s.position <= done THEN 'completed' WHEN s.position = done + 1 THEN 'in_progress' ELSE 'pending' END
  FROM job
 CROSS JOIN (VALUES
   (1, 'site_survey'), (2, 'system_design'), (3, 'permits_and_approvals'), (4, 'equipment_delivery'),
   (5, 'installation_work'), (6, 'inspection_and_testing'), (7, 'commissioning'), (8, 'customer_handover')
 ) AS s(position, kind);

INSERT INTO installation_milestone_events (id, milestone_id, actor_id, from_status, to_status, created_at)
SELECT gen_random_uuid(), m.id, (SELECT admin FROM company), 'in_progress', 'completed',
       i.created_at + (now() - i.created_at) * (m.position / 10.0)
  FROM installation_milestones m
  JOIN installations i ON i.id = m.installation_id
  JOIN job j ON i.id = ('d00d7a06-0000-4000-8000-' || j.tail)::uuid
 WHERE m.status = 'completed';

-- ---- technicians ----

CREATE TEMP TABLE tech ON COMMIT DROP AS
  SELECT split_part(u.name, ' ', 1) AS name, a.id
    FROM company_memberships m
    JOIN app_users a ON a.id = m.user_id
    JOIN "user" u ON u.id = a.clerk_subject
   WHERE m.company_id = (SELECT id FROM company) AND m.role = 'technician' AND m.status = 'active';

INSERT INTO installation_assignments (id, installation_id, technician_id, assigned_by)
SELECT gen_random_uuid(), ('d00d7a06-0000-4000-8000-' || lpad(c.n::text, 12, '0'))::uuid, t.id, (SELECT admin FROM company)
  FROM (VALUES
    (11, 'Saman'), (12, 'Tharindu'), (13, 'Kasun'),
    (4, 'Nimal'), (4, 'Kasun'), (4, 'Amal'),
    (15, 'Tharindu')
  ) AS c(n, name)
  JOIN tech t ON t.name = c.name;

-- ---- site visits ----

CREATE TEMP TABLE visit ON COMMIT DROP AS
SELECT ('d00d7a10-0000-4000-8000-' || lpad(v.n::text, 12, '0'))::uuid AS id, v.n, v.purpose, v.status, v.lead,
       v.helpers, v.note, v.combined,
       -- Office hours in Sri Lanka, a number of days from today.
       (date_trunc('day', now() AT TIME ZONE 'Asia/Colombo') + make_interval(days => v.day, hours => v.hour)) AT TIME ZONE 'Asia/Colombo' AS starts,
       v.hours
  FROM (VALUES
    (11, 'repair',   'confirmed', 'Saman',    ''::text,     NULL::text, false,  3,  9, 2),
    (12, 'repair',   'confirmed', 'Tharindu', '',           NULL,       false, -1, 14, 1),
    (13, 'repair',   'completed', 'Kasun',    '',           NULL,       false, -8, 10, 2),
    (4,  'delivery', 'confirmed', 'Nimal',    'Kasun,Amal', NULL,       true,   0,  8, 8),
    (15, 'survey',   'confirmed', 'Tharindu', '',           NULL,       false,  2, 10, 2)
  ) AS v(n, purpose, status, lead, helpers, note, combined, day, hour, hours);

INSERT INTO site_visits (id, installation_id, requested_by, status, purpose, includes_installation, timezone, note,
                         technician_id, confirmed_starts_at, confirmed_ends_at, completed_at, completed_by,
                         completion_summary, outcome, charge)
SELECT v.id, ('d00d7a06-0000-4000-8000-' || j.tail)::uuid, (SELECT admin FROM company),
       v.status, v.purpose, v.combined, 'Asia/Colombo', v.note, t.id,
       v.starts, v.starts + make_interval(hours => v.hours),
       CASE WHEN v.status = 'completed' THEN v.starts + make_interval(hours => v.hours) END,
       CASE WHEN v.status = 'completed' THEN (SELECT admin FROM company) END,
       CASE WHEN v.status = 'completed' THEN 'The data logger was reconnected to the home network and readings are updating.' END,
       CASE WHEN v.status = 'completed' THEN 'completed' END,
       -- The finished repair is charged and not yet paid.
       CASE WHEN v.status = 'completed' THEN 4500 END
  FROM visit v
  JOIN job j USING (n)
  JOIN tech t ON t.name = v.lead;

INSERT INTO site_visit_helpers (visit_id, technician_id)
SELECT v.id, t.id FROM visit v JOIN tech t ON t.name = ANY (string_to_array(v.helpers, ','));

INSERT INTO site_visit_events (id, visit_id, actor_id, action, to_status, created_at)
SELECT gen_random_uuid(), v.id, (SELECT admin FROM company), 'booked', 'confirmed', LEAST(now(), v.starts) - interval '1 day'
  FROM visit v;

-- ---- the chats ----

INSERT INTO conversations (id, company_id, person_id, kind)
SELECT gen_random_uuid(), (SELECT id FROM company), customer_id, 'customer' FROM job
UNION ALL
SELECT gen_random_uuid(), (SELECT id FROM company), id, 'technician' FROM tech;

INSERT INTO messages (id, conversation_id, sender, sender_id, body, created_at)
SELECT gen_random_uuid(), v.id, m.sender,
       CASE m.sender WHEN 'person' THEN j.customer_id WHEN 'staff' THEN (SELECT admin FROM company) END,
       m.body, now() - m.age
  FROM (VALUES
    (11, 'person', 'The inverter shows a red light and the system stopped producing this morning.', interval '1 day'),
    (11, 'staff',  'Thank you for reporting this matter. A technician visit has been arranged.', interval '22 hours'),
    (11, 'person', 'Thank you. The display still shows E031.', interval '40 minutes'),
    (12, 'person', 'There is a burning smell near the DC isolator box.', interval '2 hours'),
    (12, 'staff',  'Please switch off at the main isolator only if it is safe, and keep clear of the equipment.', interval '110 minutes'),
    (13, 'person', 'The monitoring application has not updated since last week.', interval '12 days'),
    (13, 'staff',  'Thank you for reporting this matter. A technician will visit.', interval '11 days'),
    (13, 'person', 'The application is updating again. Thank you.', interval '7 days'),
    (4,  'staff',  'Your advance payment has been recorded. Which day is convenient for delivery and installation?', interval '3 days'),
    (4,  'person', 'This week is suitable. Please come in the morning.', interval '2 days 22 hours'),
    (15, 'staff',  'Thank you for accepting our quotation. Which day is convenient for the site survey?', interval '3 days'),
    (15, 'person', 'Any weekday morning is suitable.', interval '2 days'),
    (16, 'staff',  'Thank you for accepting our quotation. Which day is convenient for the site survey?', interval '2 days'),
    (16, 'person', 'Could you come on Monday morning?', interval '3 hours')
  ) AS m(n, sender, body, age)
  JOIN job j USING (n)
  JOIN conversations v ON v.company_id = (SELECT id FROM company) AND v.person_id = j.customer_id;

-- The messages the system sends for each booked visit.
WITH booked AS (
  SELECT v.id, v.n,
         CASE WHEN v.combined THEN 'equipment delivery and installation'
              WHEN v.purpose = 'survey' THEN 'site survey' ELSE v.purpose END AS work,
         to_char(v.starts AT TIME ZONE 'Asia/Colombo', 'FMDay FMDD FMMonth, HH24:MI') || ' to ' ||
         to_char((v.starts + make_interval(hours => v.hours)) AT TIME ZONE 'Asia/Colombo', 'HH24:MI') AS at,
         v.lead, v.helpers, j.customer_id, j.district, n.name AS customer_name
    FROM visit v
    JOIN job j USING (n)
    JOIN app_users a ON a.id = j.customer_id
    JOIN "user" n ON n.id = a.clerk_subject
   WHERE v.status = 'confirmed'
)
INSERT INTO messages (id, conversation_id, sender, body, created_at)
SELECT gen_random_uuid(), c.id, 'system', 'Your ' || b.work || ' visit is booked for ' || b.at || '.', now() - interval '1 hour'
  FROM booked b
  JOIN conversations c ON c.company_id = (SELECT id FROM company) AND c.person_id = b.customer_id
UNION ALL
SELECT gen_random_uuid(), c.id, 'system',
       concat_ws(E'\n', 'Visit booked', 'Work: ' || b.work, 'Time: ' || b.at, 'Customer: ' || b.customer_name,
                 'District: ' || b.district,
                 'Lead: ' || b.lead, 'Helpers: ' || nullif(replace(b.helpers, ',', ', '), '')),
       now() - interval '1 hour'
  FROM booked b
  JOIN tech t ON t.name = b.lead OR t.name = ANY (string_to_array(b.helpers, ','))
  JOIN conversations c ON c.company_id = (SELECT id FROM company) AND c.person_id = t.id;

-- Everything is read except what arrived in the last hour or so.
UPDATE conversations SET staff_read_at = now() - interval '90 minutes' WHERE company_id = (SELECT id FROM company);

COMMIT;
