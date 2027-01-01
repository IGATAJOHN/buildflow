# Integration Plan (hand-off from scaffold → azure-project-integrate)

**Created**: 2026-12-17 · **Plan status**: Integration in progress · **API Login**: Yes (Supabase Auth)

## Frontend (React + Vite + Fluent UI v9) — repo root

- Install: `npm install` · Dev: `npm run dev` (Vite, `host: true`, `allowedHosts: true`, `strictPort: false`) · Build: `npm run build` · Test: `npm test` (Vitest via `scripts/vitest.mjs`, which normalizes a lower-case Windows drive letter) · Lint: `npm run lint`
- **API seam to swap**: `src/api/index.ts` → replace `mockClient` with a Supabase-backed `ApiClient` (e.g. `src/api/supabaseClient.ts` + `src/lib/supabase/client.ts` using `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`). Interface: `src/api/types.ts`. Errors: `src/api/errors.ts` (`ApiError` codes, incl. `CONFLICT` for duplicate slug/email and `VALIDATION_FAILED` with `details.checks`).
- **Mock files to delete after swap**: `src/api/mockClient.ts`, `src/api/mockClient.test.ts`, `src/mocks/data.ts`, `src/api/previewState.ts`, `src/components/PreviewStateSwitcher.tsx` (+ its use in `src/app/App.tsx`), and repoint `src/test/mockApi.ts` (page tests use it; keep a fake `ApiClient` for tests).
- No file outside `src/api/` imports mocks (enforced by ESLint `no-restricted-imports`).
- Frontend types: `src/types/domain.ts` (camelCase). Map snake_case columns in the live client.

## ApiClient → backend mapping

| ApiClient method                               | Backend                                                                                                                                         |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `createAccount`                                | `POST /auth/v1/signup` (`supabase.auth.signUp`, store `name` in user metadata)                                                                  |
| `signIn`                                       | `POST /auth/v1/token?grant_type=password` (`signInWithPassword`)                                                                                |
| `signOut` / `getCurrentUser` / `updateProfile` | `auth.signOut` / `auth.getUser` / `auth.updateUser` (name + `email_updates` in metadata; email change → re-verify)                              |
| `listSites`                                    | `GET /rest/v1/sites?select=*` (RLS scopes to owner)                                                                                             |
| `createSite`                                   | `POST /rest/v1/sites` + create home page and hero section (single RPC/transaction recommended); 409 on slug → `CONFLICT`                        |
| `updateSite`                                   | `PATCH /rest/v1/sites?id=eq.{siteId}` (name, description, theme)                                                                                |
| `getSiteContent`                               | `GET /rest/v1/sites?id=eq.{id}&select=*,pages(*,sections(*))`                                                                                   |
| `updateSection`                                | `PATCH /rest/v1/sections?id=eq.{id}`                                                                                                            |
| `createPage`                                   | `POST /rest/v1/pages` (+ default text section)                                                                                                  |
| `listActivity`                                 | **No table yet** — decide: derive from `sites.updated_at` / `published_at`, or add a `site_activity` table written by triggers + `publish-site` |
| `publishSite`                                  | `POST /functions/v1/publish-site` `{ siteId, publish }` with user JWT                                                                           |
| `getPublicSite`                                | `GET /functions/v1/public-site?slug=` (no auth)                                                                                                 |

Public site route in the SPA: `/s/:slug` (reads only `public-site`).

## Backend (Supabase Edge Functions, Deno) — `supabase/`

- Functions: `publish-site` (verify_jwt = true), `public-site`, `health` (verify_jwt = false). Each has `handler.ts` (`createHandler(deps)`), `index.ts` (composition root), `handler.test.ts`. Shared code: `supabase/functions/_shared/`.
- Run locally: `supabase start` then `supabase functions serve` (API `http://127.0.0.1:54321`, DB 54322, Studio 54323). Health: `GET /functions/v1/health`.
- Tests: `npm run test:functions` or `deno task verify` in `supabase/functions` (check + lint + fmt + test). Deno is available via the `deno` npm devDependency.
- Function env: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (server-only, provided by the Supabase runtime), `ALLOWED_ORIGIN` (default `*`). See `supabase/functions/.env.example`.
- OpenAPI: `supabase/functions/openapi.json`. Publish check ids: `site-name`, `home-page`, `home-content`, `slug-format` (mirrored client-side in `src/lib/publishChecks.ts`).
- `SupabaseSiteRepository` has no automated tests yet (needs a real DB) — smoke-test after migrations.

## Database — Supabase PostgreSQL

- Migration tool: Supabase CLI; directory `supabase/migrations/` (create it). Schema contract: **`supabase/SCHEMA.md`** (tables `sites`, `pages`, `sections`, constraints, jsonb shapes, RLS).
- RLS: owner-only CRUD on all three tables; clients must not write `status`, `published_snapshot`, `published_at` (column privileges or trigger) — only `publish-site` (service role) does.
- **Create NO seed data.**

## Services

| Service                                                                        | Classification |
| ------------------------------------------------------------------------------ | -------------- |
| Supabase (Auth, PostgreSQL, Edge Functions)                                    | Essential      |
| Azure Static Web Apps (hosts SPA; `staticwebapp.config.json` has SPA fallback) | Essential      |

## Open items

- `.azure/.preview-temp/` (planning mock-ups) is still on disk (git-ignored); delete when no longer needed.
- Bundle is ~1 MB (Fluent UI); consider route-level code splitting.

## Integration Progress (2026-12-18)

Completed in source:

- Confirmed `20261217000000_create_site_builder_schema.sql` defines the required schema and owner RLS; added `20261218000000_create_site_operations.sql` for atomic site/page creation and section updates. No seed data was added.
- Added the typed Supabase client for Auth, PostgREST, and Edge Functions; `src/api/index.ts` now selects it. Added local Vite proxy routes and `.env.example` guidance.
- Removed the production mock client, sample-data module, and preview-state switcher. UI tests retain an isolated fake in `src/test/mockApi.ts`.
- Frontend build, lint, and tests passed (51 tests); Edge Function tests passed (54 tests).

Still blocked / not verified:

- The Supabase CLI and Docker are not installed, and local Supabase ports 54321–54323 are not responding. The migrations have not been applied locally; the Edge Function host/endpoints have not been smoke-tested against PostgreSQL; frontend-to-backend end-to-end traffic has not been demonstrated.
- To finish these gates, install the Supabase CLI and Docker Desktop, run `supabase start`, configure `.env.local` from `supabase status`, apply migrations, then probe the health/auth/PostgREST/function routes and verify the Vite app reaches the running backend.

## Resume Verification (2026-12-28)
- Re-ran `npm run build`, `npm run lint`, and `npm test`: all passed (51 frontend tests).
- Re-ran `npm run test:functions`: all 54 Edge Function tests passed.
- Confirmed the live Supabase client and Vite `/auth/v1`, `/rest/v1`, and `/functions/v1` proxies remain configured; mock references are limited to the isolated test fake and tests.
- Runtime gates remain blocked: `supabase` and `docker` commands are unavailable, and ports 54321–54323 are closed. Migrations remain unapplied locally; backend smoke tests and frontend-to-backend end-to-end traffic remain unverified. Keep project status `Integrating` until these gates pass.

## Resume Verification (2026-12-29)
- Re-ran `npm run build`: passed.
- Re-ran `npm run lint`: passed.
- Re-ran the frontend tests serially: 51/51 passed.
- Re-ran `npm run test:functions`: 54/54 passed.
- Confirmed both schema migrations are non-empty and no seed-data files were added.
- Confirmed the production source has no mock-client, mock-data, or preview-state imports; mock usage remains isolated to `src/test/mockApi.ts` for tests.
- Supabase CLI version 3.8.0 is available through `npx supabase`.
- Docker Desktop is not installed or running. Installation through `winget` could not start in this environment. Ports 54321–54323 remain closed.
- Runtime gates remain blocked: migrations have not been applied locally, Edge Functions have not been smoke-tested against PostgreSQL, and frontend-to-backend end-to-end traffic has not been demonstrated. Keep project status `Integrating`.
