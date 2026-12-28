# Sprout Sites

A template-driven website builder: business owners sign in, edit small-business sites with built-in
sections and themes, preview them, and publish or unpublish a public site at a platform slug.

- **Frontend**: React 19 + Vite + Fluent UI v9 (repo root, `src/`)
- **Backend**: Supabase Auth, PostgreSQL (RLS), and TypeScript Edge Functions on Deno (`supabase/`)

The frontend uses Supabase Auth, PostgREST, and Edge Functions through the `ApiClient` seam in
`src/api/`. Row-level security scopes private data to the signed-in owner; public site reads use the
`public-site` function.

## Commands

| Task                | Command                              |
| ------------------- | ------------------------------------ |
| Install             | `npm install`                        |
| Dev server          | `npm run dev`                        |
| Build               | `npm run build`                      |
| Frontend tests      | `npm test`                           |
| Lint / typecheck    | `npm run lint` · `npm run typecheck` |
| Edge Function tests | `npm run test:functions`             |

## Local Supabase

1. Install the Supabase CLI and Docker Desktop, then run `supabase start` from the repository root.
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_ANON_KEY` to the local publishable
   or anon key shown by `supabase status`. Leave `VITE_SUPABASE_URL` empty to use the Vite proxy.
3. Apply migrations with `supabase migration up`, then run `npm run dev`.

The local Supabase config disables email confirmation for signup. UI tests use an isolated fake API
in `src/test/mockApi.ts`; the app itself never falls back to mock data.

## Layout

```
src/
  api/          ApiClient interface, live Supabase implementation, swap point (index.ts)
  app/          App root, Fluent theme (brand ramp from #176B68), dark mode, auth provider
  components/   App shell, site preview renderer, shared states, dialogs
  features/     sites (dashboard), editor, publishing (+ public site), account (+ sign-in)
  lib/          slug rules, publish checks, Supabase client/types, formatting, useAsync
  routes/       Route table and auth guard
supabase/
  functions/    publish-site, public-site, health (+ _shared, tests, openapi.json)
  SCHEMA.md     Table/RLS contract for the migrations
```
