# Database schema

Created by the migrations in `supabase/migrations/`. The Edge Functions (`functions/_shared/types.ts`,
`functions/_shared/repository.ts`) and the React frontend rely on exactly these names.

## Collection → table mapping

| Frontend collection | Table           | Access path                                                        |
| ------------------- | --------------- | ------------------------------------------------------------------ |
| sites               | `public.sites`    | PostgREST (owner, RLS) + `publish-site` / `public-site` functions |
| pages               | `public.pages`    | PostgREST (owner, RLS); read by `publish-site` (service role)     |
| sections            | `public.sections` | PostgREST (owner, RLS); read by `publish-site` (service role)     |
| versions            | `public.site_versions` | PostgREST (owner, read only); written by `generate-site` and `restore_version` |
| chat messages       | `public.chat_messages` | PostgREST (owner, read only); written by `generate-site` and `restore_version` |
| (none)              | `public.generations`   | Service role only                                             |

## `public.sites`

| Column               | Type          | Constraints / default                                                         |
| -------------------- | ------------- | ----------------------------------------------------------------------------- |
| `id`                 | `uuid`        | PK, `default gen_random_uuid()`                                               |
| `owner_id`           | `uuid`        | NOT NULL, FK → `auth.users(id)` ON DELETE CASCADE, `default auth.uid()`        |
| `name`               | `text`        | NOT NULL, default `''`                                                        |
| `slug`               | `text`        | NOT NULL, UNIQUE, CHECK `slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'` and length 3–63 |
| `description`        | `text`        | NOT NULL, default `''`                                                        |
| `status`             | `text`        | NOT NULL, default `'draft'`, CHECK in (`'draft'`, `'published'`)              |
| `theme`              | `jsonb`       | NOT NULL, default `'{"preset":"evergreen","accent":"citrus"}'`                |
| `published_snapshot` | `jsonb`       | NULL                                                                          |
| `published_at`       | `timestamptz` | NULL                                                                          |
| `current_version_id` | `uuid`        | NULL, FK → `site_versions(id)` ON DELETE SET NULL; NULL until the AI builder has made a version |
| `created_at`         | `timestamptz` | NOT NULL, default `now()`                                                     |
| `updated_at`         | `timestamptz` | NOT NULL, default `now()` (+ `BEFORE UPDATE` trigger setting `now()`, except when publishing or unpublishing) |

`theme` shape: `{ preset: 'evergreen'|'harbor'|'sunrise'|'slate', accent: 'citrus'|'coral'|'sage'|'sky' }`.

`published_snapshot` shape (written only by `publish-site`):

```json
{
  "name": "string",
  "theme": { "preset": "evergreen", "accent": "citrus" },
  "pages": [
    {
      "title": "Home",
      "path": "home",
      "isHome": true,
      "sections": [{ "kind": "hero", "heading": "…", "body": "…", "data": {} }]
    }
  ]
}
```

Sites with a current version also have `"files": { "index.html": "…", "styles.css": "…" }` and an
empty `pages` list.

## `public.pages`

| Column     | Type      | Constraints / default                               |
| ---------- | --------- | --------------------------------------------------- |
| `id`       | `uuid`    | PK, `default gen_random_uuid()`                     |
| `site_id`  | `uuid`    | NOT NULL, FK → `sites(id)` ON DELETE CASCADE        |
| `title`    | `text`    | NOT NULL                                            |
| `path`     | `text`    | NOT NULL (e.g. `home`, `services`); UNIQUE (`site_id`, `path`) |
| `position` | `integer` | NOT NULL, default 0                                 |
| `is_home`  | `boolean` | NOT NULL, default false; at most one per site (partial unique index `WHERE is_home`) |

## `public.sections`

| Column     | Type      | Constraints / default                                          |
| ---------- | --------- | -------------------------------------------------------------- |
| `id`       | `uuid`    | PK, `default gen_random_uuid()`                                |
| `page_id`  | `uuid`    | NOT NULL, FK → `pages(id)` ON DELETE CASCADE (required for the `pages → sections` PostgREST embed) |
| `kind`     | `text`    | NOT NULL, CHECK in (`'hero'`, `'services'`, `'contact'`, `'text'`) |
| `heading`  | `text`    | NOT NULL, default `''`                                         |
| `body`     | `text`    | NOT NULL, default `''`                                         |
| `position` | `integer` | NOT NULL, default 0                                            |
| `visible`  | `boolean` | NOT NULL, default true                                         |
| `data`     | `jsonb`   | NOT NULL, default `'{}'`                                       |

At most one `hero` per page (partial unique index); it is always the first section.

`data` per kind: `services` → `{ "items": string[] }`; `contact` →
`{ "address": string, "phone": string, "email"?: string }`; `hero`/`text` → `{}`.

## `public.site_versions`

Never changed after they are created.

| Column       | Type          | Constraints / default                                       |
| ------------ | ------------- | ----------------------------------------------------------- |
| `id`         | `uuid`        | PK, `default gen_random_uuid()`                             |
| `site_id`    | `uuid`        | NOT NULL, FK → `sites(id)` ON DELETE CASCADE                |
| `number`     | `integer`     | NOT NULL; UNIQUE (`site_id`, `number`), counts up from 1    |
| `files`      | `jsonb`       | NOT NULL, object of file name → content                     |
| `summary`    | `text`        | NOT NULL, default `''`; the start of the request            |
| `created_at` | `timestamptz` | NOT NULL, default `clock_timestamp()`                       |

## `public.chat_messages`

| Column       | Type          | Constraints / default                                       |
| ------------ | ------------- | ----------------------------------------------------------- |
| `id`         | `uuid`        | PK, `default gen_random_uuid()`                             |
| `site_id`    | `uuid`        | NOT NULL, FK → `sites(id)` ON DELETE CASCADE                |
| `role`       | `text`        | NOT NULL, CHECK in (`'user'`, `'assistant'`)                |
| `content`    | `text`        | NOT NULL                                                    |
| `version_id` | `uuid`        | NULL, FK → `site_versions(id)` ON DELETE SET NULL; the version this reply made |
| `created_at` | `timestamptz` | NOT NULL, default `clock_timestamp()`                       |

## `public.generations`

One row per AI request, used for limits and cost. Rows outlive their site, so deleting a site
doesn't reset the limits.

| Column                          | Type          | Constraints / default                                |
| ------------------------------- | ------------- | ---------------------------------------------------- |
| `id`                            | `uuid`        | PK, `default gen_random_uuid()`                      |
| `owner_id`                      | `uuid`        | NOT NULL, FK → `auth.users(id)` ON DELETE CASCADE    |
| `site_id`                       | `uuid`        | NULL, FK → `sites(id)` ON DELETE SET NULL            |
| `status`                        | `text`        | NOT NULL, default `'running'`, CHECK in (`'running'`, `'succeeded'`, `'failed'`) |
| `input_tokens`, `output_tokens` | `integer`     | NOT NULL, default 0                                  |
| `created_at`, `finished_at`     | `timestamptz` | `finished_at` is NULL while running                  |

## `public.credit_packs`

Packs on sale: `id` (text PK), `name`, `credits`, `price_kobo`, `active`, `position`.

## `public.purchases`

| Column       | Type          | Constraints / default                                                |
| ------------ | ------------- | -------------------------------------------------------------------- |
| `id`         | `uuid`        | PK, `default gen_random_uuid()`                                      |
| `owner_id`   | `uuid`        | NULL, FK → `auth.users(id)` ON DELETE SET NULL (payment record stays) |
| `reference`  | `text`        | NOT NULL, UNIQUE, default `'bf-' || gen_random_uuid()`; shared with Paystack |
| `pack_name`, `credits`, `price_kobo` | | Copied from the pack when checkout starts             |
| `status`     | `text`        | NOT NULL, default `'pending'`, CHECK in (`'pending'`, `'paid'`, `'refunded'`) |
| `is_test`    | `boolean`     | NOT NULL, default false; paid in Paystack's test mode                |
| `created_at`, `paid_at` | `timestamptz` | `paid_at` is NULL until paid                              |

## `public.billing_settings`

One row: `free_per_day` (5), `free_days_per_month` (5), `daily_free_prompts` (100, across everyone's
free requests) and
`daily_failed_prompts` (10 per account).

## `public.github_connections`

One row per user who started connecting GitHub: their `login`, the `repositories` they could write
to at `refreshed_at`, and the sign-in under way (`auth_*`, never readable by clients), with the
new repository to create when it finishes (`auth_create`). No tokens.

## `public.github_links`

The repository a site syncs with; each repository can be linked once. `last_sha` and
`last_version_id` are the commit and version that last matched, which is what changes are compared
with. `status` is `idle`, `waiting`, `conflict` or `error`. `claim_id`, `claimed_at` and `pending`
keep syncs of one site from overlapping.

## Functions (RPC, owner only)

`create_site_with_home`, `create_page_with_default_section`, `update_section_and_touch`,
`create_section(p_page_id, p_kind)`, `delete_section(p_section_id)` and
`reorder_sections(p_page_id, p_section_ids)` run with the caller's rights, so RLS applies.
`reorder_sections` needs every section id of the page, in the new order.

`restore_version(p_version_id)` copies an earlier version to a new current one. It is
`security definer`, because owners can't write versions directly, and checks ownership itself.

`get_credits()` returns the caller's `{ balance, free, free_days, free_left, bought_left, resets_at }`.

## Functions (service role only)

- `start_generation` reserves an AI request and stores the user's message. It returns `ok`, `busy`
  (one request at a time per site), `no_credits`, `too_many_failures` or `free_limit`.
- `credit_details` works out the free credits left today, the bought credits left (paid purchases −
  running and succeeded generations that weren't free) and when free ones return. `credit_balance` is
  the two added together. `generations.is_free` records which kind each request used.
- `complete_purchase` marks a pending purchase paid if the amount and currency are right. Repeat
  calls change nothing.
- `finish_generation` stores the reply, the token use and, if files changed, the new version.

- `claim_github_sync` and `release_github_sync` start and end a sync; one that was cut off can be
  taken over after two minutes.
- `import_github_version` saves files from GitHub as a new version, unless an AI request is running
  or the site has changed meanwhile.

## Row Level Security

- RLS is enabled on every table.
- `sites`: owner may `select/insert/update/delete` where `owner_id = auth.uid()`.
  Clients must **not** be able to set `status`, `published_snapshot` or `published_at`
  directly — revoke UPDATE on those columns from `authenticated` (column privileges) or
  enforce with a trigger; only the `publish-site` function (service role) changes them.
- `pages`: owner access via `exists (select 1 from sites s where s.id = site_id and s.owner_id = auth.uid())`.
- `sections`: owner access via the page → site join.
- `site_versions`, `chat_messages`: owner may `select` only. `generations`, `billing_settings`: no client access.
- `credit_packs`: signed-in users may `select` active packs. `purchases`: owner may `select` only.
- `github_connections`, `github_links`: owner may `select` the non-secret columns only.
- No `anon` policies: public visitors read published content only through `public-site`.

Recommended indexes: `pages(site_id, position)`, `sections(page_id, position)`
(`sites.slug` is already indexed by its UNIQUE constraint).
