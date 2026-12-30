-- Four sample technicians for "XYZ Ceylon works", placed on Chaminda
-- Rathnayake's installation with Nimal Perera, who supervises it. They have no
-- password, so they cannot sign in. Safe to run again.
--
--   docker exec -i solarlanka-postgres-1 psql -U solarlanka_dev -d solarlanka_dev \
--     < backend/scripts/seed-demo-technicians.sql
BEGIN;

CREATE TEMP TABLE crew (n int, name text, email text) ON COMMIT DROP;
INSERT INTO crew VALUES
  (2, 'Kasun Silva', 'kasun.silva@example.com'),
  (3, 'Tharindu Bandara', 'tharindu.bandara@example.com'),
  (4, 'Amal Jayasuriya', 'amal.jayasuriya@example.com'),
  (5, 'Saman Kumara', 'saman.kumara@example.com');

INSERT INTO "user" (id, name, email)
SELECT 'd00d7a0d-0000-4000-8000-00000000000' || n, name, email FROM crew
ON CONFLICT DO NOTHING;

INSERT INTO app_users (id, clerk_subject)
SELECT ('d00d7a0e-0000-4000-8000-00000000000' || n)::uuid, 'd00d7a0d-0000-4000-8000-00000000000' || n FROM crew
ON CONFLICT DO NOTHING;

INSERT INTO company_memberships (id, user_id, company_id, role)
SELECT ('d00d7a0f-0000-4000-8000-00000000000' || n)::uuid, ('d00d7a0e-0000-4000-8000-00000000000' || n)::uuid,
       'f9a44275-314b-4769-8113-c08739b6b951', 'technician'
FROM crew
ON CONFLICT DO NOTHING;

INSERT INTO installation_assignments (id, installation_id, technician_id, assigned_by)
SELECT ('d00d7a0a-0000-4000-8000-00000000000' || n)::uuid, 'd00d7a06-0000-4000-8000-000000000004',
       ('d00d7a0e-0000-4000-8000-00000000000' || n)::uuid,
       (SELECT user_id FROM company_memberships WHERE company_id = 'f9a44275-314b-4769-8113-c08739b6b951' AND role = 'company_admin' LIMIT 1)
FROM crew
WHERE NOT EXISTS (
  SELECT 1 FROM installation_assignments x
  WHERE x.installation_id = 'd00d7a06-0000-4000-8000-000000000004'
    AND x.technician_id = ('d00d7a0e-0000-4000-8000-00000000000' || crew.n)::uuid
);

UPDATE installation_assignments SET is_supervisor = true
WHERE installation_id = 'd00d7a06-0000-4000-8000-000000000004'
  AND technician_id = (SELECT id FROM app_users WHERE clerk_subject = 'd00d7a0b-0000-4000-8000-000000000001')
  AND NOT EXISTS (SELECT 1 FROM installation_assignments WHERE installation_id = 'd00d7a06-0000-4000-8000-000000000004' AND is_supervisor);

COMMIT;
