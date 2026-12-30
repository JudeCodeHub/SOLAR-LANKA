-- Names and emails for demo customers that have no account record. Dev only.
WITH missing AS (
  SELECT u.clerk_subject, row_number() OVER (ORDER BY u.id) AS n
  FROM app_users u
  LEFT JOIN "user" a ON a.id = u.clerk_subject
  WHERE u.role = 'customer' AND a.id IS NULL
    AND u.id IN (SELECT customer_id FROM quotation_requests)
)
INSERT INTO "user" (id, name, email)
SELECT m.clerk_subject, d.name, d.email
FROM missing m
JOIN (VALUES
  (1, 'Nimal Perera', 'nimal.perera@example.com'),
  (2, 'Kumari Silva', 'kumari.silva@example.com'),
  (3, 'Ruwan Fernando', 'ruwan.fernando@example.com'),
  (4, 'Tharushi Jayasinghe', 'tharushi.jayasinghe@example.com'),
  (5, 'Mohamed Rizwan', 'mohamed.rizwan@example.com'),
  (6, 'Sanduni Wickramasinghe', 'sanduni.w@example.com'),
  (7, 'Kasun Bandara', 'kasun.bandara@example.com'),
  (8, 'Priya Nadarajah', 'priya.nadarajah@example.com')
) AS d(n, name, email) USING (n)
ON CONFLICT DO NOTHING;
