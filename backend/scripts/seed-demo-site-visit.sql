-- One waiting site visit request for the first installation that has none. Development only.
WITH job AS (
  SELECT i.id AS installation_id, q.customer_id
  FROM installations i
  JOIN quotation_revisions r ON r.id = i.accepted_revision_id
  JOIN quotations o ON o.id = r.quotation_id
  JOIN request_deliveries d ON d.id = o.delivery_id
  JOIN quotation_requests q ON q.id = d.request_id
  WHERE NOT EXISTS (SELECT 1 FROM site_visits v WHERE v.installation_id = i.id)
  ORDER BY i.created_at DESC
  LIMIT 1
), visit AS (
  INSERT INTO site_visits (id, installation_id, requested_by, status, timezone, note, purpose)
  SELECT gen_random_uuid(), installation_id, customer_id, 'requested', 'Asia/Colombo', 'Mornings are preferred.', 'survey' FROM job
  RETURNING id, requested_by
), event AS (
  INSERT INTO site_visit_events (id, visit_id, actor_id, action, to_status)
  SELECT gen_random_uuid(), id, requested_by, 'requested', 'requested' FROM visit
)
INSERT INTO site_visit_slots (id, visit_id, position, kind, starts_at, ends_at)
SELECT gen_random_uuid(), visit.id, slot.position, 'preferred', slot.starts_at, slot.starts_at + interval '2 hours'
FROM visit, (VALUES
  (1, ((current_date + 2)::timestamp + time '10:00') AT TIME ZONE 'Asia/Colombo'),
  (2, ((current_date + 3)::timestamp + time '14:00') AT TIME ZONE 'Asia/Colombo')
) AS slot(position, starts_at);
