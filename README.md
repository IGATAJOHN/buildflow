# PageZuri

An AI website builder: people describe the site they want in a chat, watch it appear in a live
preview, ask for changes, go back to earlier versions, and publish at a platform slug.

- **Frontend**: React 19 + Vite + Fluent UI v9 (repo root, `src/`)
- **Backend**: Supabase Auth, PostgreSQL (RLS), and TypeScript Edge Functions on Deno (`supabase/`)

The frontend uses Supabase Auth, PostgREST, and Edge Functions through the `ApiClient` seam in
`src/api/`. Row-level security scopes private data to the signed-in owner; public site reads use the
`public-site` function.

## How the builder works

1. The chat (`/sites/:id/build`) posts a message to the `generate-site` function, which checks
   ownership and credits, then asks Claude to write or edit the site's HTML, CSS and JavaScript.
2. A successful change is stored as a new version. Failed requests leave the site as it was.
   Restoring an old version copies it to a new one, so history is never lost.
3. Publishing copies the current version. Later changes stay private until the next publish.

Generated code is untrusted. It only runs in a sandboxed iframe **without** `allow-same-origin` and
with a strict content policy (`src/lib/generatedSite.ts`), so it can't reach the user's session.

Sites made before the chat builder have no versions; they still publish from their sections, and the
section editor remains at `/sites/:id/editor`.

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

## AI builder setup

`generate-site` needs an Anthropic API key, kept only on the server. Requests cost money, so set a
spending limit on the key's workspace. Without a key, the chat says the builder isn't set up.

- Local: set `ANTHROPIC_API_KEY` in `supabase/functions/.env` (see `.env.example`, which also lists
  the time limit).
- Hosted: `npx supabase secrets set ANTHROPIC_API_KEY=...`, then apply the migrations before
  deploying the functions.

## Credits and payments

Everyone gets 5 free credits a day on up to 5 days a month, and can buy packs through Paystack. Days
and months start at 1am in Lagos (midnight UTC). Free credits are used first and don't carry over. One completed message uses one
credit; failed ones are free. The balance is calculated from `purchases` and `generations`, never
stored. Credits are only given after our server confirms the payment with Paystack.

- **Prices:** edit the `credit_packs` table (`price_kobo`: 100 kobo = ₦1). Packs start at
  ₦10,000. The free allowance and daily safety limits are in `billing_settings`.
- **Secrets:** `PAYSTACK_SECRET_KEY`, `APP_URL` and optionally `PAYSTACK_SPLIT_CODE`, a split group
  that shares each payment between bank accounts (see `supabase/functions/.env.example`).
- **Webhook:** in Paystack, set the webhook URL to
  `https://<project-ref>.supabase.co/functions/v1/paystack-webhook`.
- **Refunds:** refund in Paystack, then set the purchase's `status` to `refunded`.
- **Before launch:** with an `sk_test_` key, anyone can get credits with Paystack's public test
  cards. Switch to the live key before opening the app to the public, then delete test payments:
  `delete from purchases where is_test;`

## GitHub sync

A site can be linked to one repository. Every new version is committed to its default branch, and
pushes to that branch become new versions, which go live when the site is published.

- Only `.html`, `.css` and `.js` files at the top level sync. Everything else is left alone.
- Changes to different files are combined. If the same file changed on both sides, the owner chooses.
- People can only link repositories they can write to on GitHub. That is checked when they link: if
  they lose access later, the link keeps working until someone unlinks it or removes the app.
- People can have a new repository made in their own account. That happens while they sign in with
  GitHub, because it needs their own token.
- GitHub tokens are never stored.

To set it up, [register a GitHub App](https://github.com/settings/apps/new):

1. **Callback URL** and **Setup URL**: `<APP_URL>/github`. Tick "Redirect on update". Leave "Request
   user authorization (OAuth) during installation" unticked.
2. **Webhook URL**: `https://<project-ref>.supabase.co/functions/v1/github-webhook`, with a long
   random secret.
3. **Repository permissions**: Contents, read and write, and Administration, read and write (only
   used to create repositories; the tokens used for syncing don't include it). **Subscribe to events**: Push.
4. **Where can this app be installed**: any account.
5. Create a client secret and a private key, then set the `GITHUB_*` secrets listed in
   `supabase/functions/.env.example`, and `APP_URL`.

## Layout

```
src/
  api/          ApiClient interface, live Supabase implementation, swap point (index.ts)
  app/          App root, Fluent theme (brand ramp from #176B68), dark mode, auth provider
  components/   App shell, site preview renderer, shared states, dialogs
  features/     sites (dashboard), builder (chat, preview, versions), billing (credits), editor (older sites),
                publishing (+ public site), account (+ sign-in)
  lib/          generated page rendering, slug rules, publish checks, Supabase client/types, formatting, useAsync
  routes/       Route table and auth guard
supabase/
  functions/    generate-site (AI builder), start-checkout, confirm-payment, paystack-webhook, publish-site, public-site, health (+ _shared, tests, openapi.json)
  SCHEMA.md     Table/RLS contract for the migrations
```
