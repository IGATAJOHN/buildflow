# Expected database schema (for the integrate step)

Migrations are **not** part of the scaffold; the integrate step creates them in
`supabase/migrations/`. The Edge Functions (`functions/_shared/types.ts`,
`functions/_shared/repository.ts`) and the React frontend rely on exactly these names.

## Collection → table mapping

| Frontend collection | Table           | Access path                                                        |
| ------------------- | --------------- | ------------------------------------------------------------------ |
| sites               | `public.sites`    | PostgREST (owner, RLS) + `publish-site` / `public-site` functions |
| pages               | `public.pages`    | PostgREST (owner, RLS); read by `publish-site` (service role)     |
| sections            | `public.sections` | PostgREST (owner, RLS); read by `publish-site` (service role)     |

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

## Functions (RPC, owner only)

`create_site_with_home`, `create_page_with_default_section`, `update_section_and_touch`,
`create_section(p_page_id, p_kind)`, `delete_section(p_section_id)` and
`reorder_sections(p_page_id, p_section_ids)` run with the caller's rights, so RLS applies.
`reorder_sections` needs every section id of the page, in the new order.

## Row Level Security (expected)

- Enable RLS on all three tables.
- `sites`: owner may `select/insert/update/delete` where `owner_id = auth.uid()`.
  Clients must **not** be able to set `status`, `published_snapshot` or `published_at`
  directly — revoke UPDATE on those columns from `authenticated` (column privileges) or
  enforce with a trigger; only the `publish-site` function (service role) changes them.
- `pages`: owner access via `exists (select 1 from sites s where s.id = site_id and s.owner_id = auth.uid())`.
- `sections`: owner access via the page → site join.
- No `anon` policies: public visitors read published content only through `public-site`.

Recommended indexes: `pages(site_id, position)`, `sections(page_id, position)`
(`sites.slug` is already indexed by its UNIQUE constraint).
