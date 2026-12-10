# Rework checklist: separate entrances by user type

Decided design: sign-in is one common page (the account already knows its role); sign-up first asks who you are, then goes to a page made for that type. The role always comes from the backend, never from the page used.

Decisions: separate pages per type (not a switcher or modal); technicians join by one-time invite code (no email service); a new company is created as a draft and an admin approves it before it is public; reuse the existing draft / pending / approved / rejected flow.

Mark `[x]` when done and reviewed.

## Step 1: sign-up choice and per-type pages (frontend only)

- [x] R1.01 Add messages for the choice page and the three sign-up pages in `messages/en.ts`
- [x] R1.02 Make `/sign-up` the "Who are you?" page with Customer, Solar company and Technician cards
- [x] R1.03 Move the Clerk customer sign-up to `/sign-up/customer` with its own picture, heading and subtitle
- [x] R1.04 Add `/sign-up/company` with a business design and the Clerk sign-up
- [x] R1.05 Add `/sign-up/technician` with "Ask your company for an invite" and a link to sign in
- [x] R1.06 Add "Already have an account? Sign in" to each sign-up page and "New here? Choose how you will use Solar Lanka" to sign-in
- [x] R1.07 Point the landing Get started and Sign up buttons to `/sign-up`, and Sign in to `/sign-in`
- [x] R1.08 Allow `/sign-up/(.*)` in the proxy public list
- [x] R1.09 Lint and typecheck clean

## Step 2: a company creates itself (backend and frontend)

- [x] R2.01 Backend: action that creates a draft company and makes the caller its company admin, one company per account
- [x] R2.02 Backend: refuse a second company for the same account
- [x] R2.03 Frontend: "Tell us about your company" step (name, districts, services) after company sign-up
- [x] R2.04 A customer without a company sees "Register your company" in the sidebar (they cannot enter the Company area until they have one)
- [x] R2.05 Lint, typecheck and backend checks clean

## Step 3: pending state

- [x] R3.01 Company home shows "Submit for review" while the profile is a draft
- [x] R3.02 Submitting uses the existing submit action; a "Under review" banner shows while pending
- [x] R3.03 A rejected company sees the status explanation and can submit again (the review keeps no written reason, only the outcome)
- [x] R3.04 Confirm a pending company is not in the public directory and cannot receive enquiries
- [x] R3.05 Lint, typecheck and backend checks clean

## Step 4: technician invites

- [x] R4.01 Backend: invite table (company, code, expiry 7 days, used or revoked)
- [x] R4.02 Backend: create, list and revoke invites (company admin only)
- [x] R4.03 Backend: apply a code to the signed-in person and create the technician membership; single use
- [x] R4.04 Frontend: Company Team page listing members and invite codes, with create and revoke
- [x] R4.05 Frontend: the technician sign-up form, then an invite code page (`/my/join-company`) right after it
- [x] R4.06 Lint, typecheck and backend checks clean

## Final

- [x] R5.01 Update README (entrances, company approval, technician invites)
- [ ] R5.02 Manual review by the user of every entrance

# Phase 2: a colour and a dashboard for each role

Decided: only three public sign-up routes (customer, company, technician). There is one platform admin, set up once on the server, who signs in on the common page and gets their own admin home. Each role keeps the infra-orange family but has its own shade, set once through the colour tokens so every button, link and dropdown follows. Mark `[x]` when done and reviewed.

## Step 6: orange shades per role

- [x] R6.01 Pick the shade for customer, company, technician and admin in light and dark, with readable text on each
- [x] R6.02 Add per-role colour tokens that override the orange family from a `data-persona` attribute
- [x] R6.03 Set `data-persona` on the signed-in shell from the person's role
- [x] R6.04 Check the orange tint, hover, pressed and on-orange pairs keep their contrast in both themes
- [x] R6.05 Lint and typecheck clean

## Step 7: customer home

- [x] R7.01 Redesign `/my` as a "your solar journey" page with progress
- [x] R7.02 Lint and typecheck clean

## Step 8: company home

- [x] R8.01 Redesign `/company` as a work page with counts for inbox, offers and installations
- [x] R8.02 Lint and typecheck clean

## Step 9: technician home

- [x] R9.01 Redesign `/technician` as a phone-first list of today's visits with large tap targets
- [x] R9.02 Lint and typecheck clean

## Step 10: admin home

- [x] R10.01 Redesign `/admin` as a dense review-queue page
- [x] R10.02 Lint and typecheck clean

## Step 11: the one admin

- [x] R11.01 Backend command `make_admin` that marks one account as platform admin and refuses a second
- [x] R11.02 Document the one-time admin setup in the README
- [ ] R11.03 Manual review by the user of each role's colours and home
