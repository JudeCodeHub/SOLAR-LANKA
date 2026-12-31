-- The office names a technician and gives their mobile number before they join.
ALTER TABLE company_invites
  ADD COLUMN name varchar(120),
  ADD COLUMN mobile varchar(16);

-- Kept on the membership, and later used to sign in by SMS.
ALTER TABLE company_memberships ADD COLUMN mobile varchar(16);
