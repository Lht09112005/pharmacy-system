# Pharmacy System

A web application for the day-to-day operation of a single retail pharmacy. It provides a Vietnamese-language interface for managers, warehouse staff, and sales staff, backed by a NestJS API and PostgreSQL.

The project includes medicine and supplier records, goods receipts, batch inventory, point-of-sale transactions, stocktakes, notifications, and reporting. Its workflows include pharmacy-specific controls such as expiry checks and first-expiring, first-out (FEFO) stock allocation. These features do not constitute regulatory certification or a claim of production readiness.

## Contents

- [Features and scope](#features-and-scope)
- [Technology and architecture](#technology-and-architecture)
- [Repository structure](#repository-structure)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Environment configuration](#environment-configuration)
- [Database setup](#database-setup)
- [Running locally](#running-locally)
- [Roles and workflows](#roles-and-workflows)
- [Available scripts](#available-scripts)
- [Testing and quality checks](#testing-and-quality-checks)
- [Production builds and deployment](#production-builds-and-deployment)
- [Troubleshooting](#troubleshooting)
- [Current limitations](#current-limitations)
- [Contributing](#contributing)
- [License](#license)

## Features and scope

- **Authentication and authorization:** JWT authentication, HTTP-only cookies and bearer tokens, multiple roles per account, and server-side account and staff activity checks.
- **Catalogs:** medicines, suppliers, customers, staff, packaging information, base units, and purchase/sales unit conversions.
- **Goods receipts:** draft creation, creator-only editing, manager confirmation, cancellation, and batch/expiry validation before stock is received.
- **Inventory:** batch quantities, expiry and low-stock alerts, and FEFO allocation for sales.
- **Point of sale:** draft and held transactions, payment confirmation, invoices, and staff attribution for sales and dispensing instructions.
- **Stocktakes:** batch counting, submission for review, manager approval or recheck, and stock-version checks when inventory changes during review.
- **Notifications:** recipient-filtered pending tasks and results, Server-Sent Events (SSE), and read state separated by account.
- **Reports:** sales, cost of goods sold, gross profit, and inventory movements.

The scope is one pharmacy. Multi-branch operations, accounts receivable/payable, and completed-transaction returns are outside the current scope. The application is not an automated prescribing or clinical decision system.

## Technology and architecture

| Layer | Main technologies |
| --- | --- |
| Frontend | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 3 |
| Backend | NestJS 12, TypeScript, Passport JWT |
| Persistence | PostgreSQL, Prisma ORM 6, versioned SQL migrations |
| Quality tooling | Vitest, Supertest, TypeScript, ESLint, Oxlint, GitHub Actions |

```text
Browser / Next.js frontend
        | REST requests and authenticated SSE
        v
NestJS API (/api/v1)
        | Prisma queries and transactions
        v
PostgreSQL
```

The backend enforces permissions and business rules; frontend visibility is not the security boundary. Receipt confirmation, sale confirmation, and stocktake approval use serializable database transactions with bounded retries. Some approval and notification state also uses local files; see [Current limitations](#current-limitations).

## Repository structure

```text
.
??? .github/
?   ??? pull_request_template.md
?   ??? workflows/ci.yml
??? .nvmrc
??? backend/
?   ??? prisma/
?   ?   ??? migrations/
?   ?   ??? schema.prisma
?   ?   ??? seed.ts
?   ??? src/
?   ?   ??? common/
?   ?   ??? config/
?   ?   ??? modules/
?   ?   ??? prisma/
?   ??? test/
?   ??? package.json
??? frontend/
?   ??? public/
?   ??? src/
?   ?   ??? app/
?   ?   ??? components/
?   ?   ??? features/
?   ?   ??? lib/
?   ??? package.json
??? README.md
```

The applications have separate dependency manifests and lockfiles. Run npm commands in the corresponding application directory. API routes and role guards are defined in [backend/src/modules](backend/src/modules); the data model is in [schema.prisma](backend/prisma/schema.prisma).

## Prerequisites

- **Node.js 22.22.3**, as pinned in [.nvmrc](.nvmrc), for the repository's standard development and CI environment. Both manifests permit `^22.22.3 || >=24.15.0`.
- **npm 11.9.0 or later.** Check npm separately from Node.js.
- **PostgreSQL** with a dedicated development database and permission to apply the checked-in migrations. The repository contains Compose configurations using PostgreSQL 16 and 17; it does not establish a single tested minimum server version.
- **Git** and a browser.
- **Docker is optional** if PostgreSQL is provided another way. The Compose files are not interchangeable; review their versions, ports, volumes, and local access configuration before choosing one.

Check your tools:

```sh
node --version
npm --version
git --version
```

## Installation

Clone the repository:

```sh
git clone https://github.com/Lht09112005/pharmacy-system.git
cd pharmacy-system
```

Install the locked dependencies for both applications:

```sh
cd backend
npm ci
cd ../frontend
npm ci
cd ..
```

Use the checked-in lockfiles. Do not delete them or bypass engine/dependency errors with force flags. Dependencies and Prisma engines may require network access during setup.

## Environment configuration

Create local configuration files from the tracked templates. From the repository root, use the commands for your shell.

**PowerShell:**

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env.local
```

**Bash:**

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Only copy when the destination does not already exist. Review the templates and replace their local access configuration before use; do not treat example values as shared deployment settings. The applications read their own configuration files when launched from their respective directories.

### Backend variables

| Variable | Requirement and behavior | Configuration guidance |
| --- | --- | --- |
| `DATABASE_URL` | Required by environment validation and Prisma. | Set `<DATABASE_CONNECTION_STRING>` using privately supplied database access details. |
| `FRONTEND_ORIGIN` | Required by environment validation; added to the API's CORS allowlist. | Use `http://localhost:3002` for the local frontend commands below. |
| `PORT` | Optional; defaults to `3001`. Must be a valid port number. | Change the frontend API URL if this changes. |
| `APP_TIMEZONE` | Optional; defaults to `Asia/Ho_Chi_Minh`. Other values are currently rejected. | Keep this value for business-date calculations. |
| `JWT_SECRET` | The code has a development fallback. Set an explicit private secret for each environment. | Use `<GENERATE_A_RANDOM_SECRET_LOCALLY>`; do not rely on the fallback outside isolated development. |
| `JWT_EXPIRES_IN` | Optional; defaults to `1d`. | Set the desired JWT lifetime, for example `8h`. |
| `NODE_ENV` | Controls runtime behavior, including secure authentication cookies in production and the seed check in test mode. | Production requires `production`; it does **not** disable automatic seeding. |

Placeholders are explanatory and must be replaced before running the application. The current backend CORS configuration also includes local development origins on ports 3000, 3001, and 3002; setting `FRONTEND_ORIGIN` adds an origin rather than removing those entries.

### Frontend variables

| Variable | Requirement and behavior | Local value |
| --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | Optional; defaults to the local backend API URL. Include `/api/v1`. | `http://localhost:3001/api/v1` |

`NEXT_PUBLIC_*` values are exposed to browser code and may be embedded during the frontend build. Never use these variables for secrets. Rebuild the frontend when changing its deployment API URL.

Obtain application access and database configuration privately from the project administrator. Do not publish credentials, tokens, connection strings, local environment files, or real customer/patient data in commits, issues, or pull requests.

## Database setup

### New development database

Use a database dedicated to this project. After configuring `backend/.env`, run from `backend/`:

```sh
npm run prisma:generate
npm run prisma:validate
npx prisma migrate deploy
```

Client generation creates local application code; migration deployment applies database changes. The migration command is available through the locally installed Prisma CLI even though there is no separate npm migration script.

### Existing database

Review incoming migrations and back up important data before applying them. Use `npx prisma migrate deploy` to apply pending migrations, then regenerate the Prisma Client if the schema changed. Do not reset the database, modify shared migrations, or seed as a routine update step.

### Automatic seeding and startup writes

**Read this before starting the backend against an existing database.**

The current [Prisma service](backend/src/prisma/prisma.service.ts) synchronizes database sequences during initialization. Outside test mode, it also invokes a demo snapshot seed if any of these counts are below their thresholds:

- 28 medicines;
- 35 medicine batches;
- 20 completed invoices.

The snapshot uses upserts, including updates to existing records with matching identifiers. It is not an empty-database-only initializer. It can introduce demo records or overwrite some existing catalog/customer information.

An explicit `npm run prisma:seed` command exists for intentionally loading demo data into a disposable development/test database. It is not required in the normal installation or update command sequence above. Arrange initial application access privately with the administrator.

The automatic seed check is skipped when `NODE_ENV=test` or `VITEST` is set, but sequence synchronization still runs. There is no dedicated production seed-disable option in the current implementation. Do not use test mode as a production workaround. Resolve this startup behavior before deploying against operational data.

## Running locally

Use a disposable development database for the current automatic-seeding behavior. Start the applications in separate terminals from the repository root.

**Terminal 1 ? backend:**

```sh
cd backend
npm run start:dev
```

**Terminal 2 ? frontend:**

```sh
cd frontend
npm run dev -- --port 3002
```

| Service | Local address |
| --- | --- |
| Web application | `http://localhost:3002` |
| REST API base | `http://localhost:3001/api/v1` |
| API liveness | `http://localhost:3001/api/v1/health` |
| Database readiness | `http://localhost:3001/api/v1/health/ready` |

The frontend development script does not pin port 3002; the explicit argument above keeps the browser URL consistent with the environment configuration. Check terminal output for the actual bound port.

The liveness endpoint reports that the API can respond. It does not prove database connectivity. The readiness endpoint queries PostgreSQL and returns a service-unavailable response when the database cannot be reached. Neither check verifies all business workflows.

## Roles and workflows

Permissions are enforced by API guards and service-level checks. A staff member can hold multiple roles, but ownership restrictions still apply.

| Role | Summary of relevant permissions |
| --- | --- |
| `QUAN_LY` ? Manager | Manage staff and suppliers, review goods receipts and stocktakes, and access management reports. Sales mutations require the sales role as well. |
| `QUAN_LY_KHO` ? Warehouse staff | Work with medicines and inventory, look up suppliers, create goods receipts, edit their own draft receipts, and prepare/submit stocktakes. Cannot create suppliers or confirm receipt imports. |
| `BAN_THUOC` ? Sales staff | Work with sales, customer and prescription records, and look up medicines and stock availability. Cannot create suppliers or approve goods receipts. |

This is a workflow summary; endpoint guards in the backend define the full permission set.

### Suppliers

Only managers can create or update suppliers. Warehouse staff can select existing suppliers when preparing a receipt. The quick-create supplier control follows the same manager-only restriction.

### Goods receipts

1. A manager or warehouse staff member creates a receipt in `NHAP` (draft) status. Draft creation does not increase stock.
2. Only its creator may edit its supplier, medicines, batches, expiry dates, quantities, or prices. The backend compares the authenticated `staffId` with the receipt's creator; account IDs and extra roles do not bypass this check.
3. A manager reviewing another staff member's receipt sees read-only content and may confirm or cancel it under the existing API permissions. Confirmation uses persisted receipt contents rather than first saving an edit from that screen.
4. Managers can edit their own drafts. Confirmation changes the receipt to `HOAN_TAT` and updates inventory through the existing transaction flow.
5. Cancellation changes a draft to `DA_HUY`. The cancellation endpoint remains available to both manager and warehouse roles; creator-only restrictions apply to editing, not to cancellation.
6. Completed or cancelled receipts cannot be edited. Completed receipts cannot be cancelled through the normal sequential flow; see the concurrency limitation below.

### Stocktakes and notifications

Stocktakes move from counting to manager review; changed batch versions can require a recheck before approval. Pending notifications are selected by role and recipient. Receipt review tasks go to eligible managers excluding the receipt creator; receipt results go to the creator when another staff member performs the action.

The notification bell uses authenticated snapshots and SSE updates. Read state is stored per account in the browser. This is not cross-device read-state synchronization or a durable delivery guarantee.

## Available scripts

Run each command in the directory shown. See the [backend manifest](backend/package.json) and [frontend manifest](frontend/package.json) for exact definitions.

### Backend (`backend/`)

| Command | Purpose |
| --- | --- |
| `npm run start` | Start through the Nest CLI. |
| `npm run start:dev` | Start with file watching. |
| `npm run start:debug` | Start in debug/watch mode. |
| `npm run build` | Compile the backend into `dist/`. |
| `npm run start:prod` | Run the compiled backend; requires a build and runtime environment configuration. |
| `npm run typecheck` | Check TypeScript without emitting application code. |
| `npm run lint` | Run Oxlint against source and tests. |
| `npm run format` | Rewrite source/test formatting with Prettier; review its changes. |
| `npm test` | Run the Vitest unit and business-rule suites. |
| `npm run test:watch` | Run Vitest interactively. |
| `npm run test:cov` | Run tests with coverage collection. |
| `npm run test:debug` | Run tests with the debugger and file parallelism disabled. |
| `npm run test:e2e` | Run the separate HTTP smoke-test suite. |
| `npm run prisma:generate` | Generate Prisma Client from the schema. |
| `npm run prisma:validate` | Validate the Prisma schema. |
| `npm run prisma:seed` | Load the demo snapshot; potentially modifies existing records. |
| `npm run deploy` | Invokes `nest deploy`; not a documented, configured deployment procedure for this repository. |

### Frontend (`frontend/`)

| Command | Purpose |
| --- | --- |
| `npm run dev -- --port 3002` | Start the development server on the documented local port. |
| `npm run build` | Create the production build. |
| `npm run start -- --port 3002` | Serve a previously built application. |
| `npm run typecheck` | Check TypeScript without emitting application code. |
| `npm run lint` | Run ESLint. |

There is no frontend test script in the current manifest.

## Testing and quality checks

After installing dependencies, generating Prisma Client, and supplying the backend environment configuration, run:

**From `backend/`:**

```sh
npm run prisma:validate
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run build
```

**From `frontend/`:**

```sh
npm run typecheck
npm run lint
npm run build
```

The business-rule acceptance suite uses an in-memory Prisma implementation to exercise transactions, inventory, FEFO, and related rules. Permission and notification tests use mocks, with additional HTTP/SSE coverage. Passing these suites does not establish PostgreSQL concurrency behavior in a real deployment.

The separate E2E suite currently checks API liveness through an initialized Nest application. It requires `DATABASE_URL` and `FRONTEND_ORIGIN` to satisfy environment validation. It does not require a successful database readiness check. Application initialization can still attempt sequence synchronization: use isolated test configuration rather than an operational database.

Use a separate PostgreSQL database and browser sessions to verify complete login, receipt, sales, stocktake, and notification workflows. Build success is not a substitute for those checks.

[GitHub Actions CI](.github/workflows/ci.yml) installs locked dependencies and runs backend schema validation, typecheck, lint, tests, and build, plus frontend typecheck, lint, and build. It uses the Node version in `.nvmrc`; it does not provision a PostgreSQL service for a full database integration suite.

## Production builds and deployment

The repository supports local production builds, but does not provide a verified end-to-end production deployment procedure. In particular, the startup seed behavior described above must be addressed before connecting operational data.

Build from the application directories:

```sh
cd backend
npm run prisma:generate
npm run build
cd ../frontend
npm run build
cd ..
```

After the startup-data behavior has been reviewed and resolved, the compiled applications can be started in separate terminals. For example, in **PowerShell**, from the repository root:

```powershell
cd backend
$env:NODE_ENV = 'production'
npm run start:prod
```

```powershell
cd frontend
npm run start -- --port 3002
```

These commands are not a complete deployment recipe. Supply private environment configuration, an appropriate database, backups, reviewed migrations, HTTPS, and the intended frontend origin. Production authentication cookies are marked secure; check cookie behavior against the actual domain arrangement. Configure any reverse proxy to support long-lived SSE connections.

Set `NEXT_PUBLIC_API_BASE_URL` before building the frontend. Preserve the backend's required local state appropriately, or resolve its file-backed design before using ephemeral storage or multiple API instances. Do not assume the development Compose files or the `deploy` script supply these deployment requirements.

## Troubleshooting

| Symptom | Checks and next steps |
| --- | --- |
| `EBADENGINE` or unsupported runtime | Compare `node --version` and `npm --version` with `.nvmrc` and both manifests. Use a supported runtime, then retry `npm ci`. |
| Missing required environment variable | Confirm the correct application directory and local configuration file. The backend requires `DATABASE_URL` and `FRONTEND_ORIGIN`. Do not post their private values in logs or issues. |
| Prisma Client missing or out of date | Run `npm run prisma:generate` in `backend/`. Check access to the Prisma engine download service if generation fails. |
| Database readiness returns an error | Check that PostgreSQL is running, the private connection configuration is correct, network access is allowed, and migrations have been applied. Liveness alone is insufficient. |
| Browser API or CORS failure | Compare the browser origin, `FRONTEND_ORIGIN`, API port, and `NEXT_PUBLIC_API_BASE_URL`, including `/api/v1`. Restart development services after configuration changes; rebuild for public frontend deployment-variable changes. |
| Address already in use | Identify the process using the port or select an available port, then update the matching origin/API configuration. |
| Test runner cannot spawn a process | Check operating-system, sandbox, and security-tool permissions. Do not disable application authentication or change business code to bypass a tooling restriction. |

Do not reset the database, delete migrations, or remove real data as a troubleshooting shortcut.

## Current limitations

- **Receipt cancellation versus confirmation:** cancellation reads status and then updates separately. Concurrent cancellation and confirmation can potentially leave a cancelled receipt whose inventory was already received.
- **Pending medicine approval and rollback:** receipt confirmation clears pending medicine approval state inside the transaction callback, but that state is held outside the database transaction. A later failure or retry can leave the approval state inconsistent with rolled-back database changes.
- **Local file state:** pending medicine approvals and notification history rely partly on local files. Persistence and coordination across multiple backend processes are not guaranteed by PostgreSQL transactions.
- **Startup data changes:** automatic demo seeding is not limited to empty databases and can run in production mode. Review the [database setup](#database-setup) section before using existing data.
- **Validation coverage:** automated mocks and the HTTP smoke test do not cover every browser flow or concurrent PostgreSQL scenario.

The first two items are risks identified through code review; they are not claims of reproduction in a real concurrent PostgreSQL test. They remain present in the current receipt service. This README does not imply that they have been fixed.

## Contributing

Keep changes focused on a specific task. Read the existing implementation, preserve shared migrations, and discuss schema, dependency, or cross-module changes with the team before broadening scope.

Use English Conventional Commit messages that describe actual changes, for example:

```text
fix(goods-receipts): enforce creator ownership on draft updates
test(notifications): cover recipient routing
docs(readme): clarify local setup
```

Run the relevant checks and report what passed, what was not run, and known limitations. Follow the [pull request template](.github/pull_request_template.md) when preparing a PR. Never include local secrets, private reports, or real patient/customer records in a contribution.

## License

No repository-level license file is currently tracked. The backend package is marked `UNLICENSED`. Do not assume an open-source license or redistribution rights from repository visibility; obtain permission from the project owner before reuse or redistribution.
