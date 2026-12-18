# Solar Lanka — 4-app rebuild plan

Status: planning in progress. This file is the running record of what's been decided, what's still open, and why — updated as we go.

## Why this exists

The original single Next.js app (`old/`, archived) served all four roles (customer, company, technician, admin) out of one codebase. We're splitting it into four separate, role-specific applications, because each role's work is genuinely different in kind (desk-based forms vs. on-the-go fieldwork) and the roles never share screens today anyway (enforced by `sidebarFor()` + backend membership checks).

**Known, accepted cost:** 4 codebases instead of 1 — 4 build/release pipelines, no shared component library across the web/mobile split, more surface area to keep visually consistent. Decided deliberately, not overlooked.

## The backend does not change

Confirmed via `checklist.md`: every functional item (Phases 1–19, all four roles) is built and checked off. The only unchecked items are Phase 20 (deployment/DevOps — Docker Compose, CI, hosting, HTTPS, backups) and one manual live-Clerk verification step. **This rebuild is a frontend-layer project on a finished backend**, except for one piece of new backend scope (see below).

## The four apps

| App | Role | Stack | Status |
|---|---|---|---|
| `company-web` | Company admin / sales | Next.js (React/TS/Tailwind) — same as before | **Building first** |
| `admin-web` | Platform administrator | Next.js (React/TS/Tailwind) | Next |
| `technician-mobile` | Technician | Flutter | Parked for later |
| `customer-mobile` | Customer | Flutter | Parked for later |

**Build order:** company-web → admin-web → technician-mobile → customer-mobile. Reasoning: smallest/safest first (familiar stack, smaller app), prove the new-repo pattern on web before adding a second new variable (Flutter as a new language). Save the largest, most complex app (customer) for last.

## Repo layout

```
SolarLanka/
├── backend/              (unchanged)
├── old/                  (archived former single frontend — renamed from frontend/, git history preserved)
├── company-web/          (to be built)
├── admin-web/            (to be built)
├── customer-mobile/      (to be built, later)
└── technician-mobile/    (to be built, later)
```

All four new apps are built from scratch — nothing is reused from `old/`, even where screens already exist there (e.g. admin/company screens). `old/` stays only as a reference until the new apps replace it.

## Authentication

One Clerk project, one verification path on the backend (already true today — the backend doesn't care which client produced the token). Per-platform SDK:
- Web apps (`company-web`, `admin-web`): `@clerk/nextjs`
- Mobile apps (`customer-mobile`, `technician-mobile`): `clerk_flutter` (currently beta/unstable support status — accepted risk for a portfolio project; only affects the mobile sign-in screen, never backend trust)

## Scope decision: open marketplace model (changed from the original backend design)

The original backend models a **curated catalogue**: admin owns canonical product specs; companies only attach a price (`product_offers`) to an existing admin-verified product.

**Decided instead:** once a company is approved, they can post their **own** product listings directly — true open-marketplace model (like Daraz/Amazon Marketplace), not curated-catalogue-with-pricing.

- **No per-product admin review.** Reasoning, after re-examining the "does admin actually verify a fact, or just rubber-stamp" test: company approval already vets the *seller*; requiring a second approval per product was considered, but ultimately rejected in favor of speed — once a company is trusted, everything they post (profile, products, promotions) goes live immediately.
- **Promotions:** also no admin review — a promotion is a commercial claim like a price, not a verifiable technical fact, so it goes live instantly, shown only on the company's own profile page (not a home-screen feed, to keep scope small).
- **New backend work required** (parked, not yet scoped in detail): companies need their own product-listing data model and endpoints; this is the one real piece of new backend work this whole rebuild needs. Everything else is pure frontend.

## Why `company-web` (the product problem it solves)

Decided while writing the landing page copy, not just the "which app do we build first" architecture reasoning above — this is the actual business problem `company-web` exists to fix for a solar installation company in Sri Lanka today:

- Customer enquiries, quotes, and installation tracking are scattered across **spreadsheets and group chats** (WhatsApp, etc.) — no single place to see "what's the state of this lead right now."
- Whoever replies to a customer enquiry first tends to win the job — so a slow, scattered process directly costs companies sales, not just efficiency. ("Stop losing jobs to whoever replies first" / "Reply first. Win the job." is the landing page's core pitch for exactly this reason.)
- `company-web` replaces that scattered process with one dashboard: a public profile customers can find, a single enquiry inbox, quoting in the same place as the enquiry, and a shared timeline from site visit through installation — so nothing falls through the cracks between a spreadsheet and a chat thread.

This is the "why" behind every section of the landing page built so far (Hero, the List → Connect → Book → Install feature carousel, the 3-step "apply → get approved → go live" onboarding, the districts/inbox/always-live stats banner).

**Customers do not get an account or interact inside `company-web`.** They only ever see a company's public profile/products as a visitor. A customer's own experience (browsing, requesting quotes, tracking an installation, favourites) belongs entirely to `customer-mobile` — a separate, parked-for-later Flutter app, not something folded into this one.

## `company-web` — full page plan

### Part A — Public (signed out)
- Landing page (pitches the platform to a prospective solar company: leads, quotes, listings, job tracking)
- Sign up (role: company)
- Sign in

### Part B — Signed up, pre-approval
- Register company (draft profile: name, district, contact info)
- Pending-review status page (shown until admin approves)

### Part C — Vendor dashboard (post-approval)
- Dashboard / overview (number tiles: enquiries, open offers, installations in progress)
- Company profile editor (logo, services, district, gallery, credentials)
- Products (add/edit/remove own listings — live immediately)
- Promotions (post/edit — live immediately, shown on own profile page)
- Enquiries inbox
- Offers / quotations (draft, send, revise)
- Installations (milestones, internal notes, delays)
- Site visits (confirm/propose times, assign a technician)
- Support cases (assign a technician)
- Team (generate technician invite codes, see team members)

Notifications/account settings: built separately inside each of the 4 apps (no shared package), per decision to keep each app's footprint simple and independent.

## `admin-web` — not yet planned in detail

Known from the backend today: approve/reject companies, manage canonical catalogue (until/unless fully superseded by the open-marketplace change above), manage estimator config, audit log, aggregate activity counts. Full page-by-page plan: **TODO, next planning session**.

**Decision (2026-12-18):** real SMTP/mail delivery settings (`SOLAR_MAIL_BACKEND=smtp` + credentials) are deferred until `admin-web`'s super-admin dashboard is built, since that's where approve/reject actually gets triggered by a human. Until then, dev uses the `LocalEmailDirectory` sink (no real delivery). The approve/reject review flow is already wired backend-side (`CompaniesService.reviewCompany` emails the company admin via `Mailer`/`emailOnce`, deduped per review) and the vendor dashboard already polls every 15s while `pending` so an approval/rejection shows up live if the tab stays open — this combination (email + polling refresh) is the agreed notification approach for company review outcomes, not a dedicated push/websocket mechanism.

## `technician-mobile` — parked

Explicitly deferred by decision. Known shape from the scope doc: assigned visits list, assigned support cases, record notes/evidence/photos, mark complete. Full plan: **TODO, later**.

## `customer-mobile` — not yet planned in detail

Everything from the old app's customer-facing routes (estimator, catalogue, compare, favourites, requests, offers, installations, support, notifications, company directory), rebuilt in Flutter. Full page-by-page plan: **TODO, next planning session**.

## Open items

- [ ] `admin-web` full feature/page list
- [ ] `customer-mobile` full feature/page list
- [ ] `technician-mobile` full feature/page list (parked)
- [ ] Scope the new backend work for company-owned product listings (data model, endpoints) — parked until app feature lists are done
- [ ] Decide monorepo tooling for the 2 web apps (shared pnpm workspace?) vs fully independent — not yet asked
- [ ] Decide Flutter workspace tooling (Melos, shared package between the 2 mobile apps?) vs fully independent — not yet asked
- [ ] `company-web` "how it's built": folder structure, routing, first concrete build steps — not yet started
