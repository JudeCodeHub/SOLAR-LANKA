# Solar Lanka — Technology Stack

A personal portfolio project built as a responsive full-stack web application. Native mobile applications are outside scope. This document updates the technology choices in the earlier project scope: Clerk replaces custom password/session management, ImageKit handles catalogue media, and Inngest handles background workflows.

## 1. Core application

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend framework | Next.js App Router + React | Public pages, navigation, and interactive dashboards |
| Frontend language | TypeScript | Typed components and API integration |
| Backend framework | FastAPI | REST APIs, business rules, calculations, and permissions |
| Backend language | Python | Application services and background workflow implementation |
| Database | PostgreSQL | Users, memberships, catalogue, estimates, quotations, and installation records |
| ORM | SQLAlchemy | Database access and transaction management |
| Migrations | Alembic | Versioned database schema changes |
| Backend validation | Pydantic | Validate API inputs and define response schemas |
| API documentation | OpenAPI / FastAPI Swagger UI | Explore and document endpoints |

## 2. Frontend libraries

| Technology | Use in Solar Lanka |
|---|---|
| Tailwind CSS | Responsive styling and design tokens |
| shadcn/ui | Accessible component foundations for dialogs, forms, tables, and navigation |
| Zustand | Shared client state such as the product comparison tray and estimator wizard progress |
| TanStack Query | Fetching, caching, updating, and invalidating FastAPI data |
| React Hook Form | Form state and submission handling |
| Zod | Client-side form validation |
| Recharts | Estimator and dashboard charts |
| Lucide React | Interface icons |
| Native Fetch API | HTTP transport for a shared typed API client |

State responsibilities:

- Use component state for local interactions.
- Use URL parameters for shareable filters, searches, and pagination.
- Use Zustand for client state shared across components.
- Use TanStack Query for server records; avoid copying its cache into Zustand.
- Clerk owns authentication state. Do not persist authentication tokens in Zustand/local storage.
- Backend validation is authoritative even when Zod validates the same form in the browser.

## 3. Authentication — Clerk

Clerk handles sign-up, login, session management, and supported account-management flows.

Integration:

1. The Next.js frontend integrates Clerk's UI and session SDK.
2. API requests carry the appropriate Clerk session token.
3. FastAPI verifies the token using Clerk's supported Python integration and configured verification options.
4. The verified Clerk subject maps to a local application user.
5. FastAPI checks local roles, company membership, ownership, and record status before processing the operation.

Store application roles and company memberships in PostgreSQL. Do not accept user-selected administrator privileges. Configure issuer, expiry, authorized parties, and audience checks as applicable to the chosen Clerk token setup.

Use verified, idempotently processed webhooks if account lifecycle synchronisation is implemented. Define how suspended/deleted users lose application access.

Clerk replaces the earlier proposal for custom password hashing, password recovery, and database-backed login sessions. Do not implement two competing authentication systems.

Reference: https://clerk.com/articles/how-to-add-authentication-to-a-python-backend

## 4. Request protection — Arcjet

Use Arcjet for selected rate-limiting, bot-detection, and request-protection rules.

Candidate protected operations:

- Public enquiry submissions.
- Quotation requests.
- Upload authorisation requests.
- Expensive estimator or document-generation requests.

Arcjet does not replace authentication, authorisation, input validation, database constraints, or safe file handling.

Integration boundary:

- Arcjet checks execute on a server, not in browser code.
- The documented Next.js integration can protect Next.js server route handlers.
- Protection on Next.js alone does not protect an independently reachable FastAPI endpoint.
- Before implementation, verify the supported Python integration or use a protected Next.js gateway for the relevant routes.
- If using a gateway, prevent direct public bypass to those backend routes. CORS alone does not prevent bypass.
- FastAPI continues verifying identity and permissions even behind a gateway.
- Define timeouts and outage behaviour for the protection service.

Reference: https://github.com/arcjet/arcjet-js

## 5. Background workflows — Inngest

Use the Inngest Python SDK with FastAPI for asynchronous and scheduled work.

Initial jobs:

- Generate quotation PDFs after submission.
- Create notifications and request email delivery.
- Send reminders for pending quotations before expiry.
- Send site-visit reminders.
- Run scheduled maintenance reminders when that feature exists.

Engineering requirements:

- Keep immediate consistency rules, such as accepting a quotation, inside a database transaction.
- Use durable event publication, such as a database outbox, where losing an event would leave the workflow incomplete.
- Make side effects idempotent using stable operation identifiers and database uniqueness checks.
- Recheck current record state before sending delayed reminders.
- Record failures and support safe retries.
- Authenticate production Inngest callbacks using its supported signing mechanism.
- Do not assume a retry means a side effect happened only once.

Inngest coordinates jobs; an email provider is still required to deliver email. Celery, RabbitMQ, and a second job platform are not required for the initial design.

Reference: https://www.inngest.com/docs/getting-started/python-quick-start

## 6. Media — ImageKit

Use ImageKit for product photographs, company logos, installation galleries, and resized/optimised image delivery.

Upload flow:

1. The frontend requests upload permission from FastAPI.
2. FastAPI checks identity, role, intended record ownership, and upload policy.
3. The backend generates the upload authorisation required by the selected ImageKit API.
4. The frontend uploads the media.
5. FastAPI verifies the resulting asset before attaching it to the application record.
6. PostgreSQL stores the provider file identifier, ownership, visibility, and relevant metadata.

Requirements:

- Keep ImageKit private API keys on the server.
- Restrict supported file types and sizes; client validation alone is insufficient.
- Use provider file identifiers for updates/deletion instead of trusting arbitrary submitted URLs.
- Keep public catalogue images separate from private customer evidence and documents.
- If using ImageKit for private files, verify its private-file and signed-delivery configuration and issue links only after authorisation.
- Private quotation PDFs may use private object storage instead if that better meets access-control requirements; provider selection remains open.
- Avoid maintaining multiple media providers without a concrete need.

References:

- https://imagekit.io/docs/integration/javascript
- https://imagekit.io/docs/media-delivery-basic-security

## 7. Supporting capabilities — provider not yet selected

| Capability | Status | Requirement |
|---|---|---|
| Transactional email | Select when email notifications are implemented | Deliver messages triggered by background jobs; use a local mail sink during development |
| Private document storage | Select after evaluating ImageKit's document-access requirements | Store quotation PDFs and customer documents with controlled downloads |
| Error monitoring | Select during deployment preparation | Capture backend/frontend failures with sensitive information filtered |
| Hosted PostgreSQL | Select during deployment preparation | Persistent database, backups, connection limits, and migration support |
| Application hosting | Deferred | Support Next.js and FastAPI with HTTPS and secure configuration |
| PDF generation | Select during quotation-export implementation | Produce consistent server-generated documents from quotation snapshots |

These are planned capabilities, not committed vendor integrations. Hosting and service quotas must be checked before deployment; no unlimited free usage is assumed.

## 8. Testing and code quality

| Tool | Purpose |
|---|---|
| pytest | Backend unit and integration tests |
| HTTPX | API request tests |
| Dedicated PostgreSQL test database | Real transaction, constraint, and isolation tests |
| Playwright | End-to-end customer, company, and administrator workflows |
| Ruff | Python linting and formatting |
| ESLint | Frontend code quality |
| TypeScript compiler | Type checking |

High-value tests:

- Company A cannot read Company B's private records.
- Invalid or missing tokens are rejected.
- Expired or superseded quotations cannot be accepted.
- Concurrent acceptance cannot create multiple accepted offers.
- Repeated background events do not duplicate notifications or documents.
- Private attachments are accessible only to authorised users.
- Saved estimates retain their original configuration.
- Technician visits cannot overlap when confirmed.

## 9. Development and package management

- Git and GitHub for version control.
- pnpm for frontend dependencies.
- uv for Python dependencies and environments.
- Committed lockfiles for reproducible installs.
- Environment templates containing variable names and dummy values only.
- Reproducible migrations and fictional demo-data seeding.
- Supported stable library versions selected and pinned when implementation begins.
- Generated frontend types from OpenAPI may be introduced to reduce API contract drift.

## 10. DevOps — later phase

- Docker and Docker Compose for reproducible services.
- GitHub Actions for linting, type checking, tests, and builds.
- HTTPS and secure secret management.
- Structured application logging and selected error monitoring.
- Database backups and a tested restore procedure.
- Deployment health checks and a documented rollback procedure.

Hosting vendors and infrastructure-as-code tooling remain undecided. Kubernetes, microservices, and additional caches are not initial requirements.

## 11. Responsibility map

```text
Browser: Next.js + React
  |
  |-- Zustand: comparison selections and shared interface state
  |-- TanStack Query: API data cache
  |-- Clerk: sign-in and frontend session integration
  |
  v
Protected server entry point
  |-- Arcjet: selected request-abuse controls
  |
  v
FastAPI
  |-- Verify Clerk identity
  |-- Enforce roles, ownership, and company isolation
  |-- Execute calculations and business workflows
  |-- PostgreSQL via SQLAlchemy: persistent records and transactions
  |-- ImageKit: authorised media operations
  |-- Inngest: background workflows
         |-- PDF generation
         |-- Notification creation
         |-- Email provider, once selected
```

The exact Arcjet ingress arrangement must be confirmed before exposing protected backend routes publicly.

## 12. Implementation order

1. Next.js, FastAPI, PostgreSQL, SQLAlchemy, and Alembic.
2. Clerk authentication and backend permissions.
3. Core UI, forms, and TanStack Query integration.
4. Zustand for shared comparison and wizard state.
5. Catalogue media with ImageKit.
6. Estimator and quotation workflows, with critical automated tests.
7. Inngest for document generation and reminders.
8. Arcjet rules and verification that protected routes cannot be bypassed.
9. Email, private document delivery, and additional integrations as needed.
10. Deployment, monitoring, and operational documentation.

Security requirements apply throughout development; the order above is not a reason to postpone access checks or input validation.

## 13. Portfolio evidence

Demonstrate why each tool exists, how failures are handled, and which rules are enforced by your own code. Include an architecture diagram, database model, OpenAPI documentation, tests, seeded demo accounts, and a complete customer-to-installation walkthrough.

The intended stack is:

**Next.js + TypeScript + Tailwind CSS + shadcn/ui + Zustand + TanStack Query + React Hook Form + Zod + Recharts + Lucide React + FastAPI + Pydantic + PostgreSQL + SQLAlchemy + Alembic + Clerk + Arcjet + Inngest + ImageKit.**

Supporting development tools: **pytest, HTTPX, Playwright, Ruff, ESLint, Git/GitHub, pnpm, and uv.**

Later DevOps tools: **Docker, Docker Compose, and GitHub Actions.**
