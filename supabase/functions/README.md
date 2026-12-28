# Edge Functions

| Function       | Method | Auth                        | Purpose                                        |
| -------------- | ------ | --------------------------- | ---------------------------------------------- |
| `publish-site` | POST   | `Authorization: Bearer` JWT | Validate ownership + checks, publish/unpublish |
| `public-site`  | GET    | none                        | Published snapshot by `?slug=`                 |
| `health`       | GET    | none                        | Database reachability                          |

Contract: [`openapi.json`](./openapi.json). Database expectations: [`../SCHEMA.md`](../SCHEMA.md).

## Layout

- `_shared/` — `errors.ts` (AppError + `ErrorCode`), `http.ts` (CORS, JSON, `withHttp` wrapper with
  error mapping and JSON request logs), `validation.ts` (zod), `types.ts`, `publishing.ts` (pure
  `runPublishChecks` / `buildSnapshot`), `repository.ts` (`SiteRepository` + Supabase impl),
  `auth.ts` (`AuthVerifier` + Supabase impl), `config.ts` (env), `deps.ts` (composition root),
  `test_utils.ts` (in-memory fakes; tests only).
- `<function>/handler.ts` — `createHandler(deps)`, pure and injectable.
- `<function>/index.ts` — composes real deps and calls `Deno.serve`.

Only `config.ts` reads env and only `deps.ts`, `repository.ts`, `auth.ts` touch supabase-js. The
service-role key stays inside the function runtime.

## Commands (run from `supabase/functions`)

```sh
deno task test        # deno test --allow-env
deno task check       # deno check **/*.ts
deno lint
deno fmt --check
supabase functions serve --env-file supabase/functions/.env   # from repo root
```

Error responses always have the shape `{ "error": { "code", "message", "details?" } }` with codes
`UNAUTHORIZED | FORBIDDEN | NOT_FOUND | VALIDATION_FAILED | METHOD_NOT_ALLOWED | INTERNAL_ERROR`.
