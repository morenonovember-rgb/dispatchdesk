# DispatchDesk

Commercial logistics and shipment management SaaS application built with **Next.js 15 (App Router)**, **TypeScript (strict)**, **Tailwind CSS v4**, **Zod**, and **Supabase (PostgreSQL + Auth + Row-Level Security)**.

## Architecture Overview

- **Dual-Mode Repository Layer (`src/lib/repositories/`)**
  - **Supabase Mode** (default when `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set): Uses `@supabase/ssr` with the authenticated user's JWT-scoped client so PostgreSQL Row-Level Security enforces tenant isolation in depth. `SUPABASE_SERVICE_ROLE_KEY` is never referenced or exposed.
  - **Explicit Demo Mode** (only when Supabase env vars are unset and `DISPATCHDESK_DEMO_MODE=true`): Runs an isolated, seeded multi-tenant in-memory store with the same RBAC, unique-constraint, cross-tenant rejection, and append-only audit log rules.
  - **Fail-Closed**: When Supabase env vars are unset and demo mode is not enabled, protected API routes return HTTP `503 Service Unavailable`.

- **Canonical Multi-Tenant Schema (`supabase/migrations/`)**
  - `0001_initial_schema.sql`: `organizations`, `profiles`, `organization_members`, `shipments`, `delivery_exceptions`, `shipment_events` (composite foreign keys `(organization_id, shipment_id)` prevent cross-tenant linking at the DB layer).
  - `0002_rls_policies.sql`: `ENABLE` + `FORCE ROW LEVEL SECURITY` on all 6 tables, non-recursive `SECURITY DEFINER` helpers pinned with `SET search_path = public`, atomic `create_organization_with_owner()` RPC, and append-only `shipment_events` (no `UPDATE` or `DELETE` policies).
  - `seed.sql`: Idempotent seed data for two demo logistics tenants.

## Role-Based Access Control (RBAC)

| Capability | `viewer` | `dispatcher` | `admin` | `owner` |
| :--- | :---: | :---: | :---: | :---: |
| View shipments, exceptions, timelines, reports | Yes | Yes | Yes | Yes |
| Export sanitized CSV reports | Yes | Yes | Yes | Yes |
| Create/update shipments & dispatch notes | — | Yes | Yes | Yes |
| Report, escalate, and resolve exceptions | — | Yes | Yes | Yes |
| Delete shipments | — | — | Yes | Yes |
| Invite/manage `viewer`, `dispatcher`, `admin` members | — | — | Yes | Yes |
| Assign/modify/remove `owner` role & delete org | — | — | — | Yes |

## Quickstart (Local Demo Mode)

```bash
pnpm install
DISPATCHDESK_DEMO_MODE=true pnpm dev
```

Open `http://localhost:3000/login` and select any seeded demo account (password: `demo1234`):
- `owner@apexfreight.io` — Owner, Apex Freight Logistics
- `dispatcher@apexfreight.io` — Dispatcher, Apex Freight Logistics
- `viewer@apexfreight.io` — Viewer, Apex Freight Logistics
- `owner@pacificmeridian.io` — Owner, Pacific Meridian Cargo

## Connecting Supabase

1. Copy `.env.example` to `.env.local` and set:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-or-publishable-key>
   DISPATCHDESK_DEMO_MODE=false
   ```
2. Apply migrations in order:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_policies.sql`
   - (Optional) `supabase/seed.sql`
3. Run `pnpm dev` or deploy to your Next.js host.

## Verification Commands

```bash
pnpm test        # Vitest unit, API integration, security/RLS audit, and component tests
pnpm typecheck   # tsc --noEmit
pnpm lint        # ESLint (Next.js core-web-vitals + TypeScript)
pnpm build       # Production Next.js build
```
