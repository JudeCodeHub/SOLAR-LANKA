========================================================
SOLAR LANKA — FULL-STACK WEB APPLICATION PROJECT SCOPE
========================================================
Document version: 1.0
Project type: Personal software engineering portfolio
Developer: Solo developer
Platform: Responsive web application
Status: Proposed scope and requirements

1. PROJECT OVERVIEW
--------------------------------------------------------
Solar Lanka is a responsive web application that helps users explore solar products, understand solar energy, estimate their requirements, find solar companies, request and compare quotations, and track installation progress.

The application also provides company workspaces, a technician reference area, and an administration dashboard.

This is a portfolio demonstration, not an operational solar marketplace. It will use fictional companies, demo customer records, labelled sample prices, and a small curated product catalogue. Real product specifications must include their source and retrieval date.

The project does not require a native mobile application, Flutter, Firebase, machine learning, or paid AI services. Its core workflows must work without external commercial integrations.

2. PROJECT OBJECTIVES
--------------------------------------------------------
- Demonstrate end-to-end full-stack software engineering.
- Implement useful workflows beyond basic create/read/update/delete pages.
- Demonstrate authentication, permissions, company data isolation, relational modelling, business rules, file handling, and automated testing.
- Provide a responsive and accessible interface for desktop and mobile browsers.
- Make the application easy for a reviewer to explore through seeded demo accounts and scenarios.
- Document architecture, requirements, assumptions, and implementation trade-offs.

3. TECHNOLOGY STACK
--------------------------------------------------------
Frontend:
- Next.js with the App Router.
- React and TypeScript.
- Tailwind CSS for responsive styling.
- shadcn/ui for reusable interface components.
- React Hook Form and Zod for form handling and client-side validation.
- TanStack Query for API data fetching and mutation state.
- Recharts for estimator and dashboard charts.

Backend:
- Python and FastAPI.
- Pydantic for request and response validation.
- SQLAlchemy for database access.
- Alembic for database schema migrations.
- REST APIs with generated OpenAPI documentation.

Database:
- PostgreSQL as the main relational database.
- PostgreSQL search capabilities for the initial catalogue and content search.
- No separate search service or cache is required initially.

Authentication:
- Email/password login for the first version.
- Argon2 password hashing using a maintained library.
- Opaque server-side sessions stored in the database.
- Secure, HttpOnly session cookies in production, session expiry and revocation.
- CSRF protection for state-changing cookie-authenticated requests.
- Backend-enforced role and company access checks.
- Google login and phone OTP are optional later enhancements.

Files:
- A storage interface supporting local development files and S3-compatible object storage when deployed.
- File metadata and permissions stored in PostgreSQL.
- Public product documents separated from private quotations and customer documents.

Testing and code quality:
- pytest for backend unit and integration tests.
- HTTPX for API tests.
- A dedicated PostgreSQL test database for database-dependent checks.
- Playwright for end-to-end browser workflows.
- Ruff for Python linting/formatting.
- ESLint and TypeScript checking for the frontend.

Development tools:
- Git and GitHub.
- uv for Python dependency management.
- pnpm for frontend dependency management.
- Lockfiles committed for reproducible dependencies.
- Select supported stable versions when implementation starts; record exact versions in the repository.

DevOps — later phase:
- Docker and Docker Compose.
- GitHub Actions for automated checks and builds.
- HTTPS, environment-based configuration, database backups, and application logging.
- Deployment provider and infrastructure tooling will be selected later.
- Kubernetes and microservices are outside the initial scope.

4. SYSTEM ARCHITECTURE
--------------------------------------------------------
Browser -> Next.js web interface -> FastAPI REST API -> PostgreSQL
                                              |
                                              -> File storage

- Use one backend application with clearly separated domain modules.
- FastAPI owns business rules, authorisation, calculations, and database writes.
- Next.js owns presentation, navigation, and interactive forms.
- Frontend validation improves usability; backend validation remains authoritative.
- Prefer a single public origin with /api routed to FastAPI when deployed.
- Use database transactions and constraints for important consistency rules.
- Email delivery and scheduled background work may be introduced after the main workflows are complete.

Suggested modules:
Authentication, users, companies, catalogue, education, estimator, enquiries, quotations, visits, installations, troubleshooting, notifications, administration, and audit history.

5. USER ROLES
--------------------------------------------------------
5.1 Visitor
- Browse published products, company profiles, education, and public troubleshooting references.
- Run an unsaved solar estimate.
- Register or access a demo account.

5.2 Customer
- Save estimates and favourite products.
- Request quotations from selected companies.
- Compare offers and accept an eligible quotation.
- Request site visits and track installation progress.
- Submit support requests and read notifications.
- Access only their own private records.

5.3 Company administrator / sales staff
- Maintain their company profile and supported service districts.
- Manage company-specific product offers and indicative prices.
- Review enquiries addressed to their company.
- Create and revise quotations.
- Coordinate site visits and installation milestones.
- Assign work to technicians within their company.
- Access only records belonging to or explicitly shared with their company.

5.4 Technician
- Search model-specific error references and technical documents.
- View assigned visits and installation/support jobs.
- Record progress, observations, and completion evidence.
- Access customer details only as needed for assigned work.

5.5 Platform administrator
- Approve or reject company profiles.
- Manage canonical product records and educational content.
- Maintain estimator assumptions and published calculation configurations.
- Review reports, account status, and audit events.
- View aggregate application activity.

6. FUNCTIONAL REQUIREMENTS
--------------------------------------------------------
FR-01: HOME AND NAVIGATION
- Provide a public landing page and role-specific dashboards.
- Include navigation to panels, inverters, estimator, learning centre, troubleshooting, companies, and support.
- Display curated featured products, companies, and educational content.
- Support responsive layouts, accessible navigation, loading states, empty states, and error states.
- Decorative animations, dark mode, promotions, and news are optional polish.

FR-02: PANEL CATALOGUE
- Store brand, model, wattage, efficiency, cell type, voltage/current specifications, warranty details, and country of manufacture where documented.
- Attach images, datasheet links/files, source references, and verification dates.
- Store company offers and prices separately from canonical product specifications.
- Search by model/brand and filter by supported specification fields.
- Compare up to three panels side by side with explicit units and missing-value labels.
- Allow signed-in customers to save favourites.
- Provide shareable product URLs.
- Label company claims and demo prices clearly.

FR-03: INVERTER CATALOGUE
- Support on-grid, off-grid, and hybrid categories.
- Store brand, model, capacity, MPPT count, supported connectivity, warranty, and sourced compatibility information.
- Attach manuals and manufacturer documentation.
- Search, filter, compare, and favourite inverters.
- Associate error-code references with the exact supported model or model family.
- Do not infer battery compatibility from inverter capacity alone.
- Illustrative monitoring screenshots must be labelled as examples, not live system data.

FR-04: EDUCATION CENTRE
- Publish articles about solar basics, system types, storage, maintenance, and connection schemes.
- Organise articles by category with search and related content.
- Support text, images, diagrams, and permitted embedded videos.
- Record author/reviewer, sources, and last-reviewed date.
- Separate general explanations from time-sensitive tariff information.
- Start with a small reviewed English collection.

FR-05: SOLAR ESTIMATOR
Inputs:
- Monthly electricity consumption in kWh; bill amount may be an optional alternative when an applicable tariff configuration exists.
- Location or district.
- Usable roof area and known shading conditions.
- Approximate daytime consumption or an explicitly displayed default assumption.
- System preference and backup requirement.
- Applicable connection scheme and calculation assumptions.

Outputs:
- Indicative system capacity range.
- Approximate panel count and area requirement.
- Estimated generation range.
- Indicative installation cost range based on labelled price assumptions.
- Estimated savings/payback scenarios when sufficient inputs exist.
- Charts explaining generation and financial assumptions.

Rules:
- Estimates are planning aids, not installation designs or guaranteed savings.
- Display source, effective date, and units for tariff/yield/cost assumptions.
- Implement connection schemes separately; do not apply one generic savings formula to all schemes.
- Start with one documented scenario, then expand scheme coverage.
- Distinguish unknown inputs from zero values.
- Validate impossible/unsupported input combinations.
- Store input and configuration snapshots for saved estimates.
- Updating assumptions must not silently alter previous saved results.
- Do not produce battery sizing without essential load and backup-duration inputs.
- Battery sizing and CO2 calculations may be deferred; any later CO2 estimate must identify its emissions-factor source.

FR-06: COMPANY DIRECTORY
- Store company name, logo, district, address, contact details, website, services, experience, gallery, and declared credentials.
- Search and filter by district and offered service.
- Allow profile submission, administrative review, and publication.
- Keep platform approval distinct from verification of official registration or qualifications.
- Record evidence and review dates for any verification claims.
- Use fictional company identities for the portfolio dataset.
- Reviews and ratings are a later feature requiring moderation and eligibility rules.

FR-07: QUOTATION REQUESTS AND LEADS
- Customers create requests containing requirements and optional saved estimate references.
- Customers explicitly select recipient companies.
- Each company sees only its own delivery of the request and its own correspondence/offers.
- Track statuses such as submitted, viewed, responding, closed, and cancelled.
- Customers can inspect progress and withdraw eligible requests.
- Company staff can record follow-up notes visible only to their company.
- Prevent accidental duplicate submissions.

FR-08: STRUCTURED QUOTATIONS AND COMPARISON
- A quotation contains equipment models, quantities, system capacity, itemised charges, applicable tax fields, discounts, warranty details, exclusions, validity date, and notes.
- Calculate totals on the backend using decimal monetary arithmetic.
- Support draft, sent, revised, accepted, declined, expired, and withdrawn states.
- Preserve immutable snapshots of sent revisions.
- Link acceptance to an exact revision.
- Reject acceptance of expired, withdrawn, superseded, or unauthorised offers.
- Allow only one accepted offer per request using transactional checks.
- Compare offers side by side and highlight missing fields or different inclusions.
- Do not automatically claim that the lowest price is the best offer.
- Generate a downloadable quotation document after the main workflow works.
- Acceptance is a demonstration workflow; no payment or legally binding e-signature implementation is included.

FR-09: SITE VISITS
- Customers request preferred time slots.
- Company staff confirm or propose alternatives and assign technicians.
- Support requested, confirmed, completed, cancelled, and rescheduled states.
- Reject overlapping confirmed visits for the same technician.
- Record visit notes and optional attachments.
- Display local times consistently and retain timezone-aware timestamps.

FR-10: INSTALLATION TRACKING
- Create an installation record after a quotation is accepted.
- Track configurable initial milestones such as site assessment, design confirmation, equipment preparation, installation, inspection, and handover.
- Validate permitted state transitions and required milestone evidence.
- Record actor, timestamp, and reason for changes.
- Allow customers to view progress and shared documents.
- Require staff to record delays and next actions.
- Keep internal staff notes separate from customer-visible updates.

FR-11: TROUBLESHOOTING AND SUPPORT
- Provide model-specific error-code lookup with descriptions and referenced manufacturer documents.
- Include safe customer observations and a request-for-support action.
- Separate customer information from qualified-technician reference material.
- Support issues such as connectivity problems, low generation reports, and manufacturer fault messages without inventing repair instructions.
- Customer support requests include affected equipment, symptoms, attachments, and status history.
- Technicians can update assigned support cases.
- Display clear escalation guidance for electrical hazards; do not present the app as an emergency-response service.
- AI diagnosis, generated wiring instructions, and automated physical control are outside the initial scope.

FR-12: NOTIFICATIONS
- Provide in-app notifications for quotation responses, confirmed visits, and installation/support updates.
- Support read/unread status and links to the relevant record.
- Deduplicate notifications caused by repeated processing.
- Add email and scheduled maintenance reminders later.
- Promotional messaging must be separate from operational notifications and is optional.

FR-13: ACCOUNTS AND SECURITY
- Provide registration, login, logout, session expiry, and account settings.
- Implement access checks on every protected backend operation.
- Public registration must never grant company-administrator or platform-administrator privileges automatically.
- Add password recovery using expiring, single-use tokens when an email-delivery adapter is available.
- Limit repeated authentication attempts.
- Revoke applicable sessions after password changes or account suspension.
- Do not store plaintext passwords, secrets, or session tokens in logs.

FR-14: ADMINISTRATION AND AUDIT
- Manage users, company approvals, catalogue records, and published content.
- Maintain versioned estimator configuration.
- View counts of requests, offers, visits, and installations.
- Audit sensitive actions and business-state changes.
- Prefer archiving records referenced by historical quotations over destructive deletion.

FR-15: LANGUAGE AND ACCESSIBILITY
- Build responsive web layouts for desktop, tablet, and mobile browsers.
- Separate interface strings from components to support translation.
- English is required for the initial release.
- Sinhala and Tamil are planned extensions, with reviewed translations for technical and financial content.
- Support keyboard use, visible focus, labelled fields, readable contrast, and accessible validation messages.
- Provide text/table alternatives for important chart information.

7. NON-FUNCTIONAL REQUIREMENTS
--------------------------------------------------------
Security:
- Deny access by default and enforce ownership/company scope in the backend.
- Validate uploaded file size and type; use generated storage identifiers.
- Authorise private file downloads.
- Keep secrets outside source control.
- Use HTTPS and secure cookie settings in deployment.

Reliability and data integrity:
- Use foreign keys, uniqueness constraints, and transactions.
- Handle concurrent quotation acceptance and scheduling attempts safely.
- Preserve historical quotations, estimator snapshots, and audit records.
- Return consistent API errors without exposing internals.

Performance:
- Paginate list endpoints and index common filters.
- Avoid unbounded queries and oversized image payloads.
- Record benchmark results against the documented demo dataset; do not claim unmeasured production capacity.

Maintainability:
- Separate API handling, business services, and persistence responsibilities.
- Use consistent naming, typed contracts, migrations, and reproducible seeds.
- Document significant architectural decisions.

Usability:
- Provide clear next actions, confirmation for consequential changes, and useful error recovery.
- Show currency, measurement units, timezone, and dates consistently.
- Make fictional data and estimated results visibly identifiable.

8. MAIN DATA ENTITIES
--------------------------------------------------------
User, Session, Company, CompanyMembership, CompanyReview,
Panel, Inverter, ProductDocument, ProductOffer, Favourite,
Article, ArticleTranslation, CalculationConfiguration,
SavedEstimate, QuotationRequest, RequestRecipient,
Quotation, QuotationRevision, QuotationLineItem,
SiteVisit, Installation, InstallationMilestone,
TroubleshootingReference, SupportRequest, SupportUpdate,
Attachment, Notification, AuditEvent.

Important modelling rules:
- Company offers are separate from canonical equipment specifications.
- Users belong to companies through explicit memberships.
- Shared customer requests do not expose competitors' quotations or notes.
- Historical documents retain snapshots of the details originally presented.

9. IMPLEMENTATION PHASES
--------------------------------------------------------
PHASE 1 — CORE PORTFOLIO RELEASE
- Database model, migrations, and seed data.
- Email/password authentication and role/company authorisation.
- Product catalogue, search, and comparison.
- Company directory and approval flow.
- One transparent estimator scenario with saved snapshots.
- Quotation requests, itemised offers, revisions, comparison, and acceptance.
- Basic installation milestones and in-app notifications.
- Administration essentials.
- Critical integration and end-to-end tests.
- Responsive interface and portfolio documentation.

PHASE 2 — WORKFLOW COMPLETION
- Technician workspace and conflict-checked site visits.
- Support tickets and sourced troubleshooting references.
- Educational content management.
- Quotation document export.
- Email/password recovery and scheduled reminders.
- Expanded estimator scenarios after domain validation.

PHASE 3 — OPTIONAL EXTENSIONS
- Reviewed Sinhala and Tamil translations.
- Moderated customer reviews.
- Dark mode and interface animation.
- Google login.
- Promotions and curated news.
- Further company analytics.
- AI document search only if useful, sourced, and independently scoped.

DEVOPS PHASE — AFTER FUNCTIONAL IMPLEMENTATION
- Containerisation, CI checks, deployment, backups, and monitoring.
- Deployment decisions will not block local feature development.

10. OUT OF SCOPE
--------------------------------------------------------
- Native Android/iOS apps and app-store releases.
- Flutter and Firebase as required dependencies.
- Real payments, financing, legally binding contracts, or utility applications.
- Electrical system certification or final installation engineering.
- Live inverter telemetry or hardware control.
- A comprehensive national provider/product database.
- Guaranteed savings, guaranteed generation, or live market prices.
- Mandatory AI/ML, predictive maintenance, and automatic fault repair.
- Microservices and Kubernetes for the first release.

11. ACCEPTANCE CRITERIA
--------------------------------------------------------
- A reviewer can sign in using documented demo accounts for supported roles.
- Customers can complete the estimate -> request -> compare -> accept -> track workflow.
- Company A cannot access Company B's private enquiries, quotations, notes, or files.
- Customers cannot access other customers' private records by changing an identifier.
- Catalogue filters and comparisons display consistent units and missing values.
- Saved estimates retain the assumptions used at creation.
- Quotation totals are calculated and validated by the backend.
- Sent quotation revisions remain accessible and unchanged.
- Expired/superseded offers cannot be accepted.
- Concurrent acceptance attempts cannot create multiple accepted offers for one request.
- Implemented scheduling rejects conflicting technician visits.
- Invalid installation transitions are rejected with understandable errors.
- Private attachments require authorisation.
- Critical workflows pass automated tests.
- The interface works on desktop and mobile browser sizes.
- Sample identities, prices, and estimates are clearly labelled.

12. PORTFOLIO DELIVERABLES
--------------------------------------------------------
- Source repository with clear setup instructions.
- This project scope and a tracked feature checklist.
- Architecture diagram and database relationship diagram.
- Generated API documentation.
- Database migrations and reproducible demo seed command.
- Automated tests for important rules and workflows.
- Demo accounts and a guided demonstration scenario.
- Screenshots or a short walkthrough video.
- Notes on design decisions, known limitations, and future improvements.
- A deployed web demonstration when the later deployment phase is complete.

13. DEMO DATA AND OPERATING COSTS
--------------------------------------------------------
- Begin with approximately 10 panels, 10 inverters, 3 fictional companies, and a few customer scenarios.
- Include pending, revised, expired, and accepted quotations to demonstrate edge cases.
- Use synthetic customer data and non-sensitive example attachments.
- Build and run the core application locally with open-source tools.
- Hosted infrastructure, email, SMS, storage, domains, and third-party services may incur costs.
- Do not make the core demonstration depend on a paid API.

14. REFERENCE SOURCES
--------------------------------------------------------
Original requirements: User-supplied Solar Lanka application specification.

Domain references to validate during implementation:
- Sri Lanka Sustainable Energy Authority programme:
  https://energy.gov.lk/en/soorya-bala-sangramaya
- PUCSL rooftop solar connection schemes:
  https://www.pucsl.gov.lk/rooftop-solar-pv-connection-schemes/
- PUCSL end-user tariff decisions:
  https://www.pucsl.gov.lk/end-user-tariff-decisions/
- Manufacturer datasheets and manuals for each included product.

This document deliberately specifies no fixed electricity tariff or generation guarantee. Use dated, verified configuration when implementing calculations.

========================================================
END OF PROJECT SCOPE
========================================================
