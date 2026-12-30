#!/usr/bin/env bash
# Dummy proof from a technician: three photographs waiting for review on the
# equipment delivery step of Chaminda Rathnayake's installation. Run
# seed-demo-installation-in-progress.sql first. Safe to run again: it replaces
# the earlier dummy submission only while that one has not been approved.
#
#   bash backend/scripts/seed-demo-submission.sh
set -euo pipefail
backend="$(cd "$(dirname "$0")/.." && pwd)"
store="$backend/storage/private"
db="${DB_NAME:-solarlanka_dev}"

mkdir -p "$store" && chmod 700 "$store"
# Uses the first three pictures in docs/delivery-examples when there are three,
# otherwise the product drawings. Fixed file names, matching the rows below.
shopt -s nullglob nocaseglob
images=("$backend"/../docs/delivery-examples/*.{jpg,jpeg,png,webp})
if ((${#images[@]} < 3)); then
  examples="$backend/../docs/product-examples"
  images=("$examples/growatt-inverter-1.jpg" "$examples/ja-solar-panel-1.jpg" "$examples/trina-panel-2.jpg")
fi
for i in 1 2 3; do
  install -m 600 "${images[$((i - 1))]}" "$store/d00d7a0900004000800000000000000$i"
done

docker exec -i solarlanka-postgres-1 psql -v ON_ERROR_STOP=1 -U solarlanka_dev -d "$db" <<'SQL'
BEGIN;

CREATE TEMP TABLE demo ON COMMIT DROP AS
SELECT m.user_id AS technician, a.id AS admin
FROM company_memberships m,
     LATERAL (SELECT user_id AS id FROM company_memberships
              WHERE company_id = m.company_id AND role = 'company_admin' AND status = 'active' LIMIT 1) a
WHERE m.company_id = 'f9a44275-314b-4769-8113-c08739b6b951'
  -- Nimal Perera, the sample technician.
  AND m.user_id = (SELECT id FROM app_users WHERE clerk_subject = 'd00d7a0b-0000-4000-8000-000000000001');

INSERT INTO installation_assignments (id, installation_id, technician_id, assigned_by)
SELECT 'd00d7a0a-0000-4000-8000-000000000001', 'd00d7a06-0000-4000-8000-000000000004', technician, admin FROM demo
WHERE NOT EXISTS (
  SELECT 1 FROM installation_assignments x, demo
  WHERE x.installation_id = 'd00d7a06-0000-4000-8000-000000000004' AND x.technician_id = demo.technician
);

UPDATE installation_assignments SET is_supervisor = true
FROM demo
WHERE installation_id = 'd00d7a06-0000-4000-8000-000000000004' AND technician_id = demo.technician
  AND NOT EXISTS (SELECT 1 FROM installation_assignments WHERE installation_id = 'd00d7a06-0000-4000-8000-000000000004' AND is_supervisor);

INSERT INTO media_assets (id, provider, provider_file_id, owner_user_id, category, parent_kind, parent_id, visibility)
SELECT ('d00d7a0b-0000-4000-8000-00000000000' || n)::uuid, 'local_private', 'd00d7a0900004000800000000000000' || n,
       technician, 'installation_evidence', 'installation', 'd00d7a06-0000-4000-8000-000000000004', 'private'
FROM demo, generate_series(1, 3) AS n
ON CONFLICT (id) DO NOTHING;

DELETE FROM installation_submissions WHERE id = 'd00d7a0c-0000-4000-8000-000000000001' AND status <> 'approved';

INSERT INTO installation_submissions (id, milestone_id, submitted_by, note, asset_ids)
SELECT 'd00d7a0c-0000-4000-8000-000000000001', 'd00d7a07-0000-4000-8000-000000000104', technician,
       'Inverter and panels delivered. All items checked against the delivery note.',
       '["d00d7a0b-0000-4000-8000-000000000001","d00d7a0b-0000-4000-8000-000000000002","d00d7a0b-0000-4000-8000-000000000003"]'
FROM demo
WHERE EXISTS (SELECT 1 FROM installation_milestones WHERE id = 'd00d7a07-0000-4000-8000-000000000104' AND status = 'in_progress')
ON CONFLICT DO NOTHING;

COMMIT;
SQL
