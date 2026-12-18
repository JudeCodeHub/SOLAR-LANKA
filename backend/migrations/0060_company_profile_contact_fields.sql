-- Registration form needs more than name/districts/services: a short description,
-- contact details, and an office address, all optional and self-declared by the company.
ALTER TABLE public.companies ADD COLUMN description text;
ALTER TABLE public.companies ADD COLUMN contact_email varchar(255);
ALTER TABLE public.companies ADD COLUMN contact_phone varchar(32);
ALTER TABLE public.companies ADD COLUMN website varchar(255);
ALTER TABLE public.companies ADD COLUMN office_address text;
