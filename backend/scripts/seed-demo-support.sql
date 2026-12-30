-- Seeds two demo support cases on the demo installation for "XYZ Ceylon
-- works" (installations.id = d00d7a06-0000-4000-8000-000000000003, from
-- seed-demo-installation.sql), one of them flagged unsafe.
--
-- Idempotent: fixed ids, ON CONFLICT DO NOTHING.
--
-- Run with:
--   docker exec -i solarlanka-postgres-1 psql -U solarlanka_dev -d solarlanka_dev \
--     < backend/scripts/seed-demo-support.sql

INSERT INTO support_cases
  (id, customer_id, company_id, installation_id, symptom, observed_code, unsafe_now, status)
VALUES
  (
    'd00d7a0c-0000-4000-8000-000000000001',
    'f7b6a8b0-4091-42b0-9d36-000000000013',
    'f9a44275-314b-4769-8113-c08739b6b951',
    'd00d7a06-0000-4000-8000-000000000003',
    'Inverter shows a red light and the system stopped producing this morning.',
    'E031',
    false,
    'open'
  ),
  (
    'd00d7a0c-0000-4000-8000-000000000002',
    'f7b6a8b0-4091-42b0-9d36-000000000013',
    'f9a44275-314b-4769-8113-c08739b6b951',
    'd00d7a06-0000-4000-8000-000000000003',
    'Burning smell near the DC isolator box.',
    NULL,
    true,
    'open'
  )
ON CONFLICT (id) DO NOTHING;
