-- One chat per person with each company: customers and technicians.

BEGIN;

CREATE TABLE conversations (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies (id) ON DELETE RESTRICT,
  person_id uuid NOT NULL REFERENCES app_users (id) ON DELETE RESTRICT,
  kind varchar(16) NOT NULL CHECK (kind IN ('customer', 'technician')),
  staff_read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_conversations_person UNIQUE (company_id, person_id)
);

CREATE TABLE messages (
  id uuid PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
  -- 'staff' and 'system' speak for the company; 'person' is the other side.
  sender varchar(8) NOT NULL CHECK (sender IN ('staff', 'person', 'system')),
  sender_id uuid REFERENCES app_users (id) ON DELETE RESTRICT,
  body text NOT NULL DEFAULT '',
  file_id varchar(32),
  file_type varchar(64),
  file_name varchar(200),
  -- Set on automatic messages, so each is sent once only.
  event_key varchar(200) UNIQUE,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX ix_messages_conversation ON messages (conversation_id, created_at);

-- Keep what was said inside support cases: it now belongs to the customer's chat.
INSERT INTO conversations (id, company_id, person_id, kind)
SELECT gen_random_uuid(), c.company_id, c.customer_id, 'customer'
FROM support_cases c
JOIN support_case_updates u ON u.case_id = c.id AND u.kind = 'message' AND u.shared
GROUP BY c.company_id, c.customer_id;

INSERT INTO messages (id, conversation_id, sender, sender_id, body, event_key, created_at)
SELECT gen_random_uuid(), v.id,
       CASE WHEN u.actor_role = 'customer' THEN 'person' ELSE 'staff' END,
       u.actor_id, u.body, 'case:' || u.id, u.created_at
FROM support_case_updates u
JOIN support_cases c ON c.id = u.case_id
JOIN conversations v ON v.company_id = c.company_id AND v.person_id = c.customer_id
WHERE u.kind = 'message' AND u.shared AND u.body IS NOT NULL;

UPDATE conversations SET staff_read_at = now();

COMMIT;
