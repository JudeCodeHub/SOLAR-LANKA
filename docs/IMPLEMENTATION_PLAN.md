# Solar Lanka implementation plan

Status (2026-10-10): steps 1 to 76 (Phase 1 and Phase 2) are built and tracked in [checklist.md](checklist.md), which is the record of progress; this plan's own boxes are not ticked. Still open: deployment (checklist Phase 20), the live Clerk sign-in check (21.14) and the optional Phase 3 extensions. The UI redesign and the signed-in dashboard are tracked in ui_checklist.md.

Execution update: follow [checklist.md](checklist.md) for the current 20-phase, 200-subphase work sequence and user-managed Git workflow. [Solar_Lanka_Tech_Stack.md](Solar_Lanka_Tech_Stack.md) supersedes this plan's original technology choices where they conflict: use Clerk instead of custom password/session/recovery management, and incorporate ImageKit, Inngest, Arcjet, and Zustand as scheduled in the checklist. The original steps below remain design background, not instructions to build a second authentication system.

Source of truth: [Solar Lanka project scope](Solar_Lanka_Project_Scope.md), version 1.0.

## 1. Understanding and agreed approach

- Build a responsive portfolio demonstration using fictional companies and synthetic customers.
- Demonstrate the journey: explore → estimate → request → compare → accept → track.
- Support visitors, customers, company administrators/sales staff, technicians, and platform administrators with backend-enforced permissions.
- Use the scope's Next.js/TypeScript frontend, FastAPI/Python backend, and PostgreSQL database.
- Complete Phase 1 backend APIs and their tests before implementing Phase 1 screens.
- Implement one small checked task at a time; defer Phase 2, optional extensions, and deployment until their turn.
- Exclude payments, binding contracts, final electrical engineering, live hardware control, guaranteed savings, and mandatory paid APIs.

### Assumptions and constraints

| Area | Working assumption |
| --- | --- |
| Scale | Approximately 10 panels, 10 inverters, three fictional companies, and a few customer scenarios initially. |
| Performance | Paginated endpoints, indexed common filters, and measured timings against the demo dataset; no unmeasured production-capacity claims. |
| Security/privacy | Deny by default; enforce customer ownership, company membership, assignment where applicable, and private-file access. Use synthetic demo data. |
| Reliability | Prioritise transaction integrity, immutable history, consistent errors, and reproducible data. No initial availability/SLA target. |
| Ownership | A solo developer maintains the application; prefer understandable modules and straightforward local setup. |
| Development | Core workflows run locally without paid services. Exact supported dependency versions are selected and recorded when setup begins. |
| Language | English first; separate interface strings to allow reviewed translations later. |
| Presentation | Show currency and measurement units explicitly; retain timezone-aware timestamps and display local time consistently. |
| Domain data | Verify dated manufacturer specifications and estimator assumptions during implementation; this plan does not establish tariff or yield values. |

### Decision log

| Decision | Alternatives considered | Reason |
| --- | --- | --- |
| Phase 1 backend, then Phase 1 frontend | Feature-by-feature full stack; all phases' backend before any frontend | User selected backend first. Limiting it to Phase 1 keeps the first usable demonstration achievable. |
| One repository with backend/, frontend/, and docs/ | Separate repositories | Simple coordination and documentation for a solo developer. |
| One modular FastAPI backend | Microservices | The scope requires one application; distributed infrastructure adds no initial value. |
| FastAPI owns rules and writes | Rules duplicated in frontend | Consistent authorisation, calculations, and transitions across all clients. |
| PostgreSQL with migrations and transactions | Ad hoc schema changes; application-only consistency checks | Reproducible setup and protection against concurrent conflicting writes. |
| Database sessions in cookies | Browser-stored bearer tokens | Follow the scope's explicit authentication model with expiry, revocation, and CSRF protection. |
| Store historical snapshots | Recalculate old estimates or render old offers from current product data | Preserve exactly what the customer originally saw and accepted. |
| Tests alongside backend modules | Testing only after the UI is finished | Catch permission and business-rule failures before screen integration. |
| Local functional implementation before DevOps | Deployment infrastructure first | Follow the scope and avoid blocking feature development. |

### Remaining implementation decisions

These do not block the sequence below. Resolve and document each before implementing its dependent behaviour:

- Exact supported runtime/library versions: Step 02.
- Role/action matrix, session policy, file limits, request withdrawal rules, and quotation transition details: their relevant backend steps.
- First supported estimator scenario and verified assumptions: Step 24. Do not invent a tariff or savings formula to bypass this decision.
- Quotation rounding/tax ordering, validity boundary, and installation evidence rules: Steps 30–36.
- Hosting provider, storage provider, and production availability targets: the DevOps phase.

## 2. How to work through this plan

1. Start with the first unfinished step whose dependencies are complete.
2. Implement only that task. If it is still too large, split it into smaller checkboxes first.
3. Run its completion check and the relevant existing checks affected by the change.
4. Record any design decision or limitation in docs/; check the task only when it works.
5. Keep the application runnable and move to the next step. Do not start deferred features to make a current step larger.

Every numbered item below is a separate task, not a request to build an entire phase in one session. Planning is complete; no application code has been created by this document.

## 3. Architecture and behaviour

```text
Browser
  → Next.js presentation and interactive forms
  → /api → FastAPI routes → business services → persistence
                                           → PostgreSQL
                                           → file-storage interface
```

Prefer a single public origin with /api routed to FastAPI. Document a local routing arrangement before integrating authentication in the frontend. Browser validation improves usability; server validation remains authoritative.

Suggested repository layout:

```text
backend/       FastAPI application, migrations, tests, and seed command
frontend/      Next.js application and browser tests
docs/          Architecture, ERD, permission matrix, decisions, and demo guide
agent-skills/  Existing copied skills; reference material, not application code
Solar_Lanka_Project_Scope.md
IMPLEMENTATION_PLAN.md
```

Organise backend code by domain, separating routes, validated schemas, business services, and persistence. Add abstractions only when the implemented behaviour needs them.

Important data boundaries:

- Canonical products and company offers are separate records.
- CompanyMembership determines company access; a public registration cannot assign elevated privileges.
- A QuotationRequest has separate RequestRecipient deliveries. Company notes and quotations remain private to their own company and authorised customer views.
- Sent QuotationRevision records and saved estimate snapshots are immutable historical records.
- Acceptance identifies an exact revision and creates one installation atomically.
- Attachment metadata determines visibility; knowing a storage identifier never grants private download access.

Use consistent API errors for invalid input, unauthenticated/forbidden requests, missing records, and conflicting state changes. Do not expose internal errors or sensitive record existence through inconsistent access handling. Frontend screens must provide useful recovery actions.

## 4. Phase 1A — Backend foundation

### Step 01 — Create the repository skeleton
- [ ] Create backend/, frontend/, and docs/ with a short root README and appropriate ignore rules.
- **Done when:** the purpose of each directory is documented and secrets, generated files, and local uploads will not be committed.

### Step 02 — Establish development tools
- [ ] Check local prerequisites; select supported Python, Node.js, PostgreSQL, uv, and pnpm versions. Record versions and setup commands.
- **Done when:** another developer can identify the required tools without guessing. Do not install deployment infrastructure yet.

### Step 03 — Start the FastAPI application
- [ ] Initialise backend dependencies with uv, add configuration loading and a health endpoint, and commit the lockfile when committing the work.
- **Done when:** the API starts locally, health responds, and OpenAPI documentation loads.

### Step 04 — Establish backend checks and error conventions
- [ ] Configure Ruff, pytest, HTTPX, and shared API error handling.
- **Done when:** a health API test passes, lint/format checks run, and unexpected failures return a safe response.

### Step 05 — Connect PostgreSQL and Alembic
- [ ] Configure development and dedicated test databases, SQLAlchemy session handling, and Alembic migrations.
- **Done when:** migrations run against an empty database and tests cannot accidentally target development data.

### Step 06 — Document the initial data model and permissions
- [ ] Draw an initial ERD and role/action matrix covering Phase 1 entities and ownership boundaries. Add tables incrementally in subsequent steps.
- **Done when:** each private resource has an identified owner/company scope and each sensitive action has an authorised actor.

### Step 07 — Add users and account status
- [ ] Implement user persistence, email uniqueness/normalisation, password hashing with Argon2, and account status.
- **Done when:** plaintext passwords are never stored, duplicates are rejected consistently, and password hashes verify correctly.

### Step 08 — Add customer registration
- [ ] Implement validated public registration with a fixed non-privileged role.
- **Done when:** attempts to self-assign company or platform permissions are rejected or ignored safely and covered by an API test.

### Step 09 — Add sessions and login/logout
- [ ] Implement opaque database-backed sessions, cookie handling, expiry, logout, and current-user lookup. Document token handling and cookie configuration.
- **Done when:** valid sessions authenticate, expired/revoked sessions fail, logout revokes the session, and production cookie settings are secure and HttpOnly.

### Step 10 — Protect account operations
- [ ] Add CSRF protection, authentication attempt limiting, account settings/password change, and applicable session revocation on password change or suspension.
- **Done when:** unsafe cookie-authenticated requests without valid CSRF protection fail, throttling is tested, and suspended users lose access. Logs contain no passwords or session secrets.

### Step 11 — Add companies, memberships, and access helpers
- [ ] Implement company membership and role checks, distinguishing company administrators from sales staff where needed.
- **Done when:** tests demonstrate customer isolation, company A/company B isolation, and no unauthorised membership or role changes.

### Step 12 — Establish audit history
- [ ] Add audit events and record sensitive account/membership changes with actor, action, target, and timestamp.
- **Done when:** authorised audit access works and sensitive values are not captured. Reuse this facility in later state-changing workflows.

### Step 13 — Add reproducible foundation seeds
- [ ] Create a documented seed command with fictional companies, customers, staff, and a platform administrator.
- **Done when:** a fresh development database can be populated reliably and rerunning the command does not create accidental duplicates.

## 5. Phase 1B — Directory, catalogue, and files

### Step 14 — Implement company profile editing
- [ ] Add profile fields, districts, services, declared credentials, and company-scoped editing.
- **Done when:** authorised staff can edit only their own company; declared credentials are not presented as verified facts.

### Step 15 — Implement company review and publication
- [ ] Add submission, approval/rejection, review evidence/dates where relevant, and published-only public listing with district/service filters.
- **Done when:** pending profiles stay private and platform approval is visibly distinct from official credential verification.

### Step 16 — Implement canonical panels
- [ ] Add panel fields, units, nullable unknown values, source references, retrieval/verification dates, and administrator editing/archiving.
- **Done when:** panel records follow FR-02 and missing specifications remain unknown rather than being replaced with zero.

### Step 17 — Implement canonical inverters
- [ ] Add inverter categories, FR-03 specifications, manuals, source metadata, and explicitly sourced compatibility information.
- **Done when:** administrator editing works and battery compatibility is never inferred from capacity alone.

### Step 18 — Implement company product offers
- [ ] Store company-specific availability/indicative prices separately from product specifications; enforce company ownership.
- **Done when:** two companies can offer the same product without modifying its canonical specifications, and sample prices are identified as such.

### Step 19 — Implement catalogue discovery
- [ ] Add paginated list/detail endpoints, PostgreSQL-backed model/brand search, supported filters, and indexes justified by those queries.
- **Done when:** filters and pagination behave consistently, queries are bounded, and products have stable detail identifiers for shareable URLs.

### Step 20 — Implement comparison and favourites
- [ ] Define consistent comparison responses and customer-owned favourites; enforce the three-panel comparison limit and document the inverter limit.
- **Done when:** comparison preserves units/missing values and customers cannot read or modify another customer's favourites.

### Step 21 — Implement local storage and attachment metadata
- [ ] Define the storage interface; implement local storage, generated identifiers, file size/type validation, and attachment ownership/visibility metadata.
- **Done when:** supported files round-trip safely, invalid uploads are rejected, and user-supplied paths cannot control storage locations.

### Step 22 — Implement public and private file delivery
- [ ] Support public product documents and authorised private downloads; prevent private uploads from being served through a public static route.
- **Done when:** direct identifier guessing cannot retrieve another customer's or company's attachment. Recheck parent-record access on download.

### Step 23 — Seed the reviewed catalogue
- [ ] Add approximately 10 panels and 10 inverters with verified manufacturer sources/dates, plus labelled sample offers and public documents.
- **Done when:** catalogue and directory can be explored through the API with reproducible fictional company data.

## 6. Phase 1C — Estimator

### Step 24 — Specify one supported estimator scenario
- [ ] Document the selected connection scenario, required inputs, formulas, units, supported combinations, and dated yield/cost/tariff sources where applicable.
- **Done when:** worked examples can be reviewed independently. Unknown financial inputs suppress financial outputs rather than producing invented savings. Battery sizing and CO2 remain deferred.

### Step 25 — Implement versioned calculation configuration
- [ ] Add draft/published configuration management with source/effective-date metadata and immutable published versions.
- **Done when:** publishing a new version does not overwrite an older version or its assumptions.

### Step 26 — Implement and test the calculation service
- [ ] Calculate capacity, panel count/area, generation and cost ranges; provide supported savings/payback scenarios only when inputs suffice.
- **Done when:** tests match worked examples, distinguish unknown from zero, and reject impossible/unsupported combinations. Return displayed assumptions and chart/table data.

### Step 27 — Implement public estimates and saved snapshots
- [ ] Expose unsaved estimation to visitors and customer-owned saved estimates containing input, configuration, and result snapshots.
- **Done when:** changing published assumptions leaves old saved results unchanged, and private estimates remain owner-only.

## 7. Phase 1D — Requests and quotations

### Step 28 — Implement quotation request submission
- [ ] Accept requirements, an optional owned saved estimate, and explicitly selected eligible recipient companies. Add duplicate-submission protection.
- **Done when:** one request creates separate recipient deliveries without sharing competitors' private information, and retried submissions do not duplicate requests.

### Step 29 — Implement request progress and private notes
- [ ] Add customer request views, company inboxes, recipient progress, internal company notes, and documented cancellation/closure rules.
- **Done when:** status transitions are validated, customers can withdraw eligible requests, and company notes never leak to other companies or customer views.

### Step 30 — Define quotation lifecycle and monetary rules
- [ ] Document draft/sent/revised/accepted/declined/expired/withdrawn behaviour, revision eligibility, decimal rounding, tax/discount ordering, and validity boundary semantics.
- **Done when:** example totals and allowed/rejected transitions are unambiguous, including what happens to other offers and request cancellation after acceptance.

### Step 31 — Implement itemised quotation drafts
- [ ] Add equipment, quantities, capacity, charges, taxes, discounts, warranties, exclusions, notes, and validity data. Calculate totals on the backend with decimal arithmetic.
- **Done when:** unauthorised companies cannot quote against a recipient delivery and client-submitted totals cannot override server calculations.

### Step 32 — Implement sending and immutable revisions
- [ ] Snapshot sent line items, product descriptions, prices, terms, and totals. Implement revisions, withdrawal, decline, and eligibility checks.
- **Done when:** editing a product or creating a revision does not change a sent revision; older revisions stay accessible to authorised users but cannot be accepted when superseded.

### Step 33 — Implement customer offer comparison
- [ ] Return authorised offers side by side with differences in equipment, totals, warranties, exclusions, and missing information.
- **Done when:** only the request owner can compare competitors' offers and the response does not claim the cheapest offer is automatically best.

### Step 34 — Implement transactional acceptance
- [ ] Accept an exact eligible revision; use database constraints and transaction/concurrency control to allow only one acceptance per request and create one installation record atomically.
- **Done when:** tests cover expired, withdrawn, superseded, foreign-owned, and already-resolved offers; concurrent acceptance cannot create two winners or duplicate installations. A failure rolls back the whole operation.

## 8. Phase 1E — Tracking, notifications, and administration

### Step 35 — Implement installation records and initial milestones
- [ ] Initialise the agreed milestones from an accepted quotation and expose owner/company-scoped progress reads.
- **Done when:** the installation links to the accepted revision and its historical equipment/terms remain stable.

### Step 36 — Implement milestone updates and evidence
- [ ] Define permitted transitions, required evidence, actor/timestamp/reason history, delays/next actions, and separate internal notes from customer-visible updates.
- **Done when:** invalid transitions fail clearly, missing required evidence blocks completion, and attachment permissions follow installation access.

### Step 37 — Implement in-app notifications
- [ ] Create deduplicated notifications for quotation responses and installation updates; add recipient-scoped listing and read/unread operations.
- **Done when:** retries do not duplicate events, users cannot access another user's notifications, and notification links still enforce destination permissions.

### Step 38 — Complete administration essentials
- [ ] Add platform administration endpoints for user status, company review, product management, configuration publication, aggregate counts, and audit viewing.
- **Done when:** platform-only actions reject other roles and records referenced in historical documents are archived instead of destructively deleted.

### Step 39 — Complete Phase 1 scenario seeds
- [ ] Seed pending, revised, expired, and accepted offers, installation progress, notifications, and synthetic attachments.
- **Done when:** demo accounts have useful scenarios and repeated seeding has documented, predictable behaviour.

### Step 40 — Pass the backend completion gate
- [ ] Run Phase 1 unit/integration tests against PostgreSQL, lint/format checks, migration/seed checks, and review OpenAPI contracts.
- **Done when:** core workflow works through API calls; isolation, immutable history, acceptance races, file access, and state transitions are tested. Record simple dataset/query timings and limitations.

**Gate:** Start Phase 1 frontend work after Step 40 passes. Fix backend contract gaps discovered during integration as needed; backend-first does not mean the API can never change.

## 9. Phase 1F — Frontend foundation and public pages

### Step 41 — Initialise Next.js
- [ ] Set up App Router, TypeScript, pnpm, Tailwind CSS, shadcn/ui, ESLint, and type checking with recorded versions and a lockfile.
- **Done when:** the starter application runs and its build/lint/type checks pass.

### Step 42 — Add the API client and routing
- [ ] Configure TanStack Query, typed API contracts, cookie-aware requests, CSRF handling, and the documented local /api route arrangement.
- **Done when:** the browser can call FastAPI and render structured errors without duplicating server business rules.

### Step 43 — Build shared layout and form conventions
- [ ] Add responsive navigation, reusable loading/empty/error views, React Hook Form/Zod patterns, separated interface strings, and consistent units/currency/date display.
- **Done when:** keyboard focus, labelled fields, validation messages, and mobile navigation work. Link only implemented routes.

### Step 44 — Build authentication and account screens
- [ ] Add registration, login, logout, settings/password change, and role-aware navigation/session-expiry handling.
- **Done when:** real API authentication works end to end and protected screens recover clearly from revoked sessions. UI guards do not replace backend checks.

### Step 45 — Build catalogue screens
- [ ] Add panel/inverter listings, filters, pagination, product detail URLs, document links, and company offer displays.
- **Done when:** sourced specifications, missing values, units, and sample prices are displayed consistently on mobile and desktop.

### Step 46 — Build comparison and favourites screens
- [ ] Add comparison selection/tables and customer favourites.
- **Done when:** the panel limit is clear, missing fields remain visible, and saved favourites persist through the API.

### Step 47 — Build company directory screens
- [ ] Add published company listings, district/service filters, and profile pages.
- **Done when:** unpublished profiles are unavailable publicly and approval wording does not imply unverified professional qualifications.

### Step 48 — Build the estimator form and results
- [ ] Add supported inputs, validation, visible assumptions/defaults, ranges, Recharts displays, text/table alternatives, and planning-aid wording.
- **Done when:** calculations come from the API, unsupported scenarios have useful messages, and missing financial inputs do not produce misleading outputs.

### Step 49 — Build saved estimates
- [ ] Add save/list/detail views with sign-in guidance for visitors and an action to start a quotation request.
- **Done when:** saved results show their original configuration/date and can be reopened after assumption changes.

## 10. Phase 1G — Frontend business workflows

### Step 50 — Build customer request submission and tracking
- [ ] Add requirements entry, explicit recipient selection, submit feedback, delivery progress, and eligible withdrawal actions.
- **Done when:** customers can request from selected companies without accidental duplicate submission or unintended sharing.

### Step 51 — Build company profile and offer management
- [ ] Add company-scoped profile editing, submission status, and product offer management.
- **Done when:** authorised staff can manage their company using the real backend and permission failures are handled clearly.

### Step 52 — Build the company enquiries workspace
- [ ] Add request inbox/detail views, progress actions, and clearly internal follow-up notes.
- **Done when:** staff can act on their own deliveries and customer-visible versus internal information is distinguishable.

### Step 53 — Build quotation editing and revision history
- [ ] Add itemised draft forms, server-calculated totals, send/revise/withdraw controls, and immutable sent-revision views.
- **Done when:** each action uses the real lifecycle API and failed validations preserve useful form input.

### Step 54 — Build customer comparison and acceptance
- [ ] Add offer detail/comparison, revision/expiry indicators, eligible decline/accept actions, and a confirmation showing the exact accepted revision.
- **Done when:** customers complete acceptance and see the resulting installation; stale or competing actions produce understandable recovery messages.

### Step 55 — Build installation tracking screens
- [ ] Add customer progress/documents and staff milestone, evidence, delay, and next-action forms.
- **Done when:** customers see only shared updates and staff receive clear transition/evidence validation messages.

### Step 56 — Build notifications and role dashboards
- [ ] Add read/unread notifications and useful dashboard summaries/next actions for implemented roles.
- **Done when:** links resolve to authorised records and empty accounts have sensible guidance. Full technician workflows remain Phase 2.

### Step 57 — Build platform administration screens
- [ ] Add user status, company review, canonical product/configuration management, aggregate activity, and audit views.
- **Done when:** administrators can complete Phase 1 management tasks through the UI and errors/confirmation states are clear.

### Step 58 — Finish the public landing page
- [ ] Add curated featured products/companies and clear entry points into implemented workflows.
- **Done when:** the page communicates the portfolio/demo nature and does not link to unfinished learning/support features as though they exist.

## 11. Phase 1H — Release checks and portfolio documentation

### Step 59 — Add critical browser workflow tests
- [ ] Use Playwright for the customer estimate → request → compare → accept → track journey and the company quote-response workflow.
- **Done when:** tests run against controlled seeded data and verify persisted outcomes, not only visible buttons.

### Step 60 — Complete accessibility and responsive review
- [ ] Check keyboard navigation, focus, labels, validation, readable contrast, chart alternatives, and desktop/tablet/mobile layouts.
- **Done when:** critical workflows are usable at the documented sizes and significant issues are resolved.

### Step 61 — Check the Phase 1 acceptance criteria
- [ ] Review the scope's acceptance criteria against implemented features and test evidence; explicitly mark Phase 2-only criteria as deferred.
- **Done when:** no Phase 1 requirement is silently missing, and demo identities/prices/estimates are visibly labelled.

### Step 62 — Write the demonstration and setup documentation
- [ ] Complete README setup, environment example, ERD, architecture diagram, API docs links, migration/seed/test commands, demo accounts, walkthrough, screenshots, decisions, and limitations.
- **Done when:** a reviewer can initialise a fresh local copy and follow the full demo without undocumented manual database edits.

### Step 63 — Verify the local Phase 1 release
- [ ] Run required backend/frontend checks and browser tests, verify a clean setup, and record known limitations and measured demo performance.
- **Done when:** Phase 1 is locally demonstrable and all required checks pass. Deployment is a later milestone, not an implied completed deliverable.

## 12. Phase 2 — Workflow completion

Continue backend-first within each following feature, then add its screens and targeted tests. Phase 1 must remain working.

### Step 64 — Define technician assignment permissions
- [ ] Add assignment-scoped access for company technicians and document which customer fields are required for assigned work.
- **Done when:** unassigned technicians and other-company technicians cannot inspect private jobs or customer details.

### Step 65 — Implement site visit scheduling backend
- [ ] Add preferred slots, confirmation/alternatives, technician assignment, notes/attachments, and requested/confirmed/completed/cancelled/rescheduled transitions.
- **Done when:** timezone-aware scheduling rejects overlapping confirmed visits for the same technician, including concurrent booking attempts; define adjacent-slot behaviour explicitly.

### Step 66 — Implement visit screens and technician workspace
- [ ] Add customer scheduling, staff coordination, technician assigned-job views, completion evidence, and visit notifications.
- **Done when:** a complete visit can be requested, scheduled, rescheduled, and completed with consistent local-time display and permission checks.

### Step 67 — Implement sourced troubleshooting references
- [ ] Add exact model/model-family references, source manuals, customer-safe observations, and qualified-technician reference access.
- **Done when:** lookup cannot silently substitute unrelated model instructions and hazard escalation guidance is clear.

### Step 68 — Implement support backend
- [ ] Add equipment/symptoms, private attachments, assignments, status history, technician updates, and deduplicated notifications.
- **Done when:** customer ownership, company scope, and assignment permissions hold throughout the case lifecycle.

### Step 69 — Implement troubleshooting and support screens
- [ ] Add model lookup, customer support submission/history, and assigned technician case views.
- **Done when:** users can complete the support workflow without generated repair/wiring instructions or claims of emergency response.

### Step 70 — Implement education backend and reviewed content
- [ ] Add article categories/search, draft/publication rules, author/reviewer, sources/review dates, images/diagrams, and permitted video embeds.
- **Done when:** a small reviewed English collection is available and time-sensitive tariff content is identifiable.

### Step 71 — Implement learning and content management screens
- [ ] Add article lists/details, related content, and administrator editing/publication.
- **Done when:** published content is accessible, unpublished content stays private, and learning navigation is enabled.

### Step 72 — Implement quotation document export
- [ ] Generate an authorised downloadable document from an exact immutable quotation revision.
- **Done when:** exported totals/terms match the sent revision, private access is enforced, and demo status is visible.

### Step 73 — Add the email adapter and password recovery
- [ ] Add a local/test email adapter and expiring single-use recovery tokens, then build recovery screens and revoke applicable sessions after reset.
- **Done when:** expiry/reuse tests pass, responses do not expose account existence, and the local demo does not depend on a paid email service.

### Step 74 — Add scheduled reminders
- [ ] Introduce a documented background scheduling mechanism for supported operational reminders with deduplication and retry handling.
- **Done when:** repeated processing does not send duplicate reminders and failures can be inspected/retried.

### Step 75 — Expand estimator coverage after domain validation
- [ ] Specify, source, and independently test each additional connection scenario before adding its UI selection.
- **Done when:** schemes use their own validated calculations, historical snapshots remain stable, and any battery/CO2 addition has the required inputs and sources.

### Step 76 — Verify Phase 2 workflows and update documentation
- [ ] Add critical browser tests, rerun relevant regression checks, update seeds/demo guide, and complete the deferred acceptance criteria.
- **Done when:** visits, support, education, export, and recovery work alongside Phase 1 without permission regressions.

## 13. Phase 3 — Optional extensions

Select these individually after the core workflows are complete. Each requires its own small design and completion checks before coding.

- [ ] Reviewed Sinhala and Tamil translations, including technical/financial content.
- [ ] Customer reviews with eligibility, moderation, reporting, and abuse rules.
- [ ] Dark mode and restrained optional animation that respects reduced-motion preferences.
- [ ] Google login with explicit account-linking rules.
- [ ] Promotions/curated news with promotional messaging separated from operational notifications.
- [ ] Further company analytics without cross-company data exposure.
- [ ] Separately scoped, sourced AI document search only if it adds useful value and preserves the core application's independence from paid AI.

## 14. DevOps phase — After functional implementation

1. [ ] Containerise the frontend/backend and add Docker Compose; confirm migrations and seeds have documented execution paths.
2. [ ] Add GitHub Actions for required tests, lint/type checks, and builds with a dedicated PostgreSQL test service.
3. [ ] Choose hosting and S3-compatible storage based on actual needs/costs; implement and verify the deployed storage adapter.
4. [ ] Configure environment secrets, HTTPS, same-origin /api routing, secure cookies, and protected private storage.
5. [ ] Document deployment and database migration/rollback procedures; verify them in a non-production environment.
6. [ ] Configure database backups and perform a restore exercise.
7. [ ] Add application logs, health monitoring, and operational error visibility without recording secrets or unnecessary customer data.
8. [ ] Deploy the portfolio demo and verify the seeded walkthrough, access controls, and file delivery over HTTPS.

## 15. Requirement coverage map

| Scope requirement | Planned steps |
| --- | --- |
| FR-01 Home/navigation | 43, 56, 58, 60; later navigation in 66, 69, 71 |
| FR-02 Panels | 16, 18–23, 45–46 |
| FR-03 Inverters | 17–23, 45–46, 67 |
| FR-04 Education | 70–71 |
| FR-05 Estimator | 24–27, 48–49, 75 |
| FR-06 Companies | 11, 14–15, 47, 51 |
| FR-07 Requests/leads | 28–29, 50, 52 |
| FR-08 Quotations | 30–34, 53–54, 72 |
| FR-09 Visits | 64–66 |
| FR-10 Installations | 34–36, 55 |
| FR-11 Troubleshooting/support | 64, 67–69 |
| FR-12 Notifications | 37, 56, 66, 68, 74 |
| FR-13 Accounts/security | 07–12, 21–22, 44, 73 |
| FR-14 Administration/audit | 12, 15–17, 25, 38, 57, 70–71 |
| FR-15 Language/accessibility | 43, 48, 60; reviewed translations in Phase 3 |

## 16. Key risks and required evidence

| Risk | Required evidence |
| --- | --- |
| Cross-customer/company access | API tests that change identifiers and attempt reads, writes, and private downloads across owners/companies. |
| Simultaneous quotation acceptance | PostgreSQL-backed concurrency test demonstrating one winner and one installation. |
| Historical records changing | Tests changing product/configuration data after sending/saving and verifying original snapshots remain unchanged. |
| Misleading estimator output | Reviewed worked examples, dated sources, explicit unknowns/defaults, supported scenario checks, and qualified financial outputs. |
| Incorrect monetary totals | Decimal calculation tests covering tax/discount ordering and rounding edge cases. |
| Technician double booking | Concurrent overlapping scheduling test and timezone/boundary cases in Phase 2. |
| File exposure | Upload validation and download authorisation tests, including direct identifier access. |
| Unusable completed workflows | Browser journey tests and keyboard/mobile review, supported by a reproducible demo guide. |

**First implementation task: Step 01 only — create the repository skeleton.**
