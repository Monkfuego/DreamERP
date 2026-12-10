# DreamERP

**India-first Business Operating System & Trade Network** for inventory-led B2B distributors and wholesalers.

DreamERP connects procurement, multi-branch inventory, consignment landed-cost accounting, 3-way invoice matching, TallyPrime interoperability, and owner margin intelligence on a single operational record—while remaining fast and accessible on lower-end hardware and intermittent networks.

---

## Architecture & Monorepo Layout

DreamERP is structured as a **modular monolith** backed by PostgreSQL Row-Level Security (RLS), serving thin clients over a single REST + OpenAPI-typed boundary:

| Path | Package | Description |
| :--- | :--- | :--- |
| `apps/api` | `@dream-erp/api` | NestJS modular monolith (Identity, Masters, Procurement, Inventory, Landed Cost, Accounting Bridge, Reporting, Offline Sync). |
| `apps/web` | `@dream-erp/web` | Vite + React + TypeScript PWA. Classic white-and-silver business-suite UI with role-first workspaces, keyboard navigation (`Ctrl+K`), and persistent font scaling (`13px`–`18px`). |
| `apps/desktop` | `@dream-erp/desktop` | Tauri v2 desktop wrapper for offline-capable branch/warehouse operations. |
| `packages/api-contracts` | `@dream-erp/api-contracts` | Shared TypeScript DTOs, role definitions, and request/response contracts. |
| `packages/sync-client` | `@dream-erp/sync-client` | Outbox-based `SyncEngine` with optimistic concurrency and conflict surfacing. |
| `infra/` | — | Docker Compose stack (PostgreSQL 16, Redis 7, MinIO, Meilisearch, Keycloak 26 OIDC), DB init scripts, and RLS SQL policies. |

---

## Implemented Vertical Slice

The current codebase implements the end-to-end **Purchase-to-Stock-to-Cost-to-Owner-Insight** workflow:

1. **Supplier Quotations & Comparison** (`/api/v1/procurement/quotes`) — Capture multi-line quotes with freight terms and compare total landed cost.
2. **Purchase Orders & Approval Limits** (`/api/v1/procurement/purchase-orders`) — Raise POs from approved quotes (retaining quote version) with server-side `approvalLimitPaise` enforcement.
3. **Goods Receipts & Stock Ledger** (`/api/v1/inventory/grns`, `movements`, `valuation`) — Partial/batch receipts, provisional offline capture via `SyncEngine` outbox, and an append-only `StockMovement` ledger.
4. **Landed-Cost Engine** (`/api/v1/landed-cost/allocate`) — Deterministic consignment allocation across `VALUE`, `QUANTITY`, `WEIGHT`, `VOLUME`, or `MANUAL` with exact paise remainder handling and separate tracking of recoverable GST ITC vs. capitalized stock cost.
5. **3-Way Invoice Match & TallyPrime Bridge** (`/api/v1/accounting/invoices`, `journals`, `tally-export`) — Matches supplier invoices against PO & posted GRNs (flagging discrepancies), records payments, posts balanced double-entry journals, and exports TallyPrime Release 7.0 JSON vouchers.
6. **Owner Cockpit & Audit Trail** (`/api/v1/reporting/owner-dashboard`, `audit-logs`) — Live stock valuation, pending approvals, open payables, unified transaction timeline, and immutable audit history.

---

## Financial & Security Invariants

- **Integer Paise Arithmetic**: All monetary calculations use `BigInt` paise (`1 INR = 100 paise`) to prevent floating-point drift.
- **Double-Entry Balance**: `assertBalancedJournal()` rejects any journal entry where total debits ≠ total credits or any line is negative.
- **Tenant Isolation**: PostgreSQL RLS (`infra/migrations/001_rls_policies.sql`) enforces `app.tenant_id` at the database layer via `PrismaService.withTenant()`.
- **Idempotency & Concurrency**: PO, GRN, Invoice, and Sync batch mutations accept `idempotencyKey` and version checks so retries never duplicate financial postings.

---

## Running Locally

### Option A: Quick Local Preview (No Docker Required)

The API automatically falls back to an in-memory vertical-slice store seeded with realistic Indian B2B distributor data (`Apex MedSupply Distributors Pvt Ltd`) if PostgreSQL is not running locally.

```powershell
# 1. Install dependencies (one-time)
Copy-Item .env.example .env
pnpm install
pnpm db:generate

# 2. Start API (http://localhost:3001) and Web UI (http://localhost:5173)
pnpm --filter @dream-erp/api dev
pnpm --filter @dream-erp/web dev
```

### Option B: Full Infrastructure Mode (Docker + PostgreSQL RLS + Keycloak)

```powershell
# 1. Start PostgreSQL 16, Redis 7, MinIO, Meilisearch, and Keycloak 26
pnpm infra:up

# 2. Generate Prisma client, run migrations, and apply RLS policies
pnpm db:generate
pnpm db:migrate
psql $env:DATABASE_URL -f infra/migrations/001_rls_policies.sql

# 3. Start development servers
pnpm dev
```

---

## Verification Commands

```powershell
# Typecheck all packages
pnpm typecheck

# Run API unit & vertical-slice integration tests
pnpm --filter @dream-erp/api test

# Build production API and Web bundles
pnpm --filter @dream-erp/api build
pnpm --filter @dream-erp/web build
```
