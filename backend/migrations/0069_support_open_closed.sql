-- A support case is only Open or Closed.
UPDATE support_cases SET status = 'open' WHERE status = 'in_progress';
UPDATE support_cases SET status = 'closed' WHERE status = 'resolved';
