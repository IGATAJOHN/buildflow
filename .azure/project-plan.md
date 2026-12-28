# Project Plan

**Status**: Integrating
**Created**: 2026-12-17
**Mode**: NEW

---

## 1. Project Overview

**Goal**: Build a template-driven website builder where business owners can sign in, create and edit small-business sites, preview changes, and publish or unpublish a public site at a platform-managed slug. The first release uses built-in text-and-theme sections rather than media uploads or custom domains. The project is designed so that every module is independently testable.

**App Type**: SPA + API

**API Login**: Yes

**Mode**: NEW

**Deployment Plan**: No deployment plan found

---

## 2. Backend - Supabase

| Component           | Technology                                      |
| ------------------- | ----------------------------------------------- |
| **Language**        | TypeScript                                      |
| **Runtime**         | Deno                                            |
| **Framework**       | Supabase (PostgreSQL, Auth, and Edge Functions) |
| **Package Manager** | Deno                                            |
| **Test Runner**     | Deno.test                                       |
| **Mocking Library** | `@std/testing/mock`                             |
| **Test Command**    | deno test                                       |
| **Orchestration**   | docker-compose                                  |

Use Supabase Auth for owner accounts, PostgreSQL for sites/pages/sections, and Row Level Security to scope private records to the signed-in owner. TypeScript Edge Functions handle publish/unpublish validation and return only published site data to public visitors. Do not expose the Supabase service-role key to the browser. The MVP has no custom domains, media uploads, MCP integrations, or third-party publishing targets.

---

## 3. Frontend — Web App

| Component           | Technology   |
| ------------------- | ------------ |
| **Language**        | TypeScript   |
| **Framework**       | React + Vite |
| **Package Manager** | npm          |
| **Test Runner**     | Vitest       |
| **Mocking Library** | vi.mock      |
| **Test Command**    | npm test     |

---

## 4. Services Required

| Azure Service                | Role in App                                                                                     | Environment Variable                          | Default Value (Local)                                             | Classification |
| ---------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------- | -------------- |
| Azure Static Web Apps        | Host the React SPA and serve client-side routes                                                 | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | `http://127.0.0.1:54321`; local publishable key from Supabase CLI | Essential      |
| Supabase (external platform) | Owner authentication, PostgreSQL persistence, Row Level Security, and TypeScript Edge Functions | `SUPABASE_URL`, `SUPABASE_ANON_KEY`           | `http://127.0.0.1:54321`; local keys from Supabase CLI            | Essential      |

---

## 5. Prerequisites

The local Supabase stack is used for backend development and tests; its emulators run in containers. Unknown tools should be confirmed before starting local development.

### Run

| Tool         | Service(s) | Installed | Version  |
| ------------ | ---------- | --------- | -------- |
| Node.js      | \*         | ✅        | v22.12.0 |
| npm          | \*         | ✅        | 10.9.0   |
| Supabase CLI | backend    | ❓        | Unknown  |
| Deno         | backend    | ❓        | Unknown  |

### Debug

| Tool           | Service(s) | Installed | Version |
| -------------- | ---------- | --------- | ------- |
| Docker         | backend    | ❓        | Unknown |
| Docker Compose | backend    | ❓        | Unknown |
| Microsoft Edge | frontend   | ❓        | Unknown |

---

## 6. Design System & UI

**Component Library**: Fluent UI v9
**Style Direction**: A confident, approachable site-building workspace: a deep-ink navigation rail, warm neutral canvas, crisp cards, and a restrained teal action color. Keep the editor dense enough for practical work while making the public-site preview feel calm and welcoming.
**Typography**: Inter, system-ui

### Color Palette

| Token     | Hex       | Usage                                                           |
| --------- | --------- | --------------------------------------------------------------- |
| `primary` | `#176B68` | Site-builder actions, selected navigation, and publish controls |
| `accent`  | `#EAA45B` | Preview highlights and secondary calls to action                |
| `surface` | `#F5F7F6` | Workspace canvas behind editor panels and site lists            |
| `text`    | `#182B2A` | Workspace headings, site names, and editable content            |
| `muted`   | `#657674` | Helper text, last-edited times, and preview metadata            |
| `border`  | `#DCE5E2` | Editor boundaries, form outlines, and content separators        |

### Pages

| Page              | Route                    | Purpose                                                                | Layout                                                  |
| ----------------- | ------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------- | --------------------- |
| Sites Dashboard   | `/sites`                 | Find, create, and resume the owner's business websites                 | `header, sidebar, main, card-list, actions`             |
| Site Editor       | `/sites/:siteId/editor`  | Edit a site's pages and section content with an adjacent preview       | `header, sidebar, split(form                            | main), tabs, actions` |
| Publish & Preview | `/sites/:siteId/publish` | Review the public rendering and publish or unpublish the current draft | `header, sidebar, main, two-column(main+actions), tabs` |
| Account           | `/account`               | Review owner profile, sign-in security, and builder preferences        | `header, sidebar, main, form, actions`                  |

### Sample Content

Sites Dashboard — business websites:
| Site | Slug | Last edited | Status |
|------|------|-------------|--------|
| Northline Cycle Repair | northline-cycle | Dec 16, 2026 | Published |
| Juniper & Grain Bakery | juniper-grain | Dec 15, 2026 | Draft |
| Harborlight Yoga Studio | harborlight-yoga | Dec 12, 2026 | Published |
| Alder Street Dental | alder-street-dental | Dec 10, 2026 | Draft |

Site Editor — Northline Cycle Repair sections:
| Section | Heading | Content summary | State |
|---------|---------|-----------------|-------|
| Hero | Ride farther, repair local | Neighborhood bike repair and seasonal tune-ups | Saved |
| Services | Ready for every mile | Flat repair, tune-up, and commuter safety check | Saved |
| Contact | Stop by the workshop | 18 Northline Ave, Portland, OR · (503) 555-0148 | Unsaved changes |

Publish & Preview — Northline Cycle Repair checks:
| Check | Current value | Requirement | State |
|-------|---------------|-------------|-------|
| Site name | Northline Cycle Repair | Present | Ready |
| Home page content | Hero, services, and contact | At least one visible section | Ready |
| Public address | northline-cycle | Unique platform slug | Published |

Account — owner preferences:
| Setting | Value | State |
|---------|-------|-------|
| Owner name | Morgan Lee | Saved |
| Sign-in email | morgan@northlinecycle.example | Verified |
| Email updates | Product and publishing notices | Enabled |

Site Editor empty state — no additional pages have been added to the Northline Cycle Repair site yet.

---

## 7. Project Structure

```text
webagent/
├── .azure/
│   ├── project-plan.md
│   └── .preview-temp/
├── public/
├── src/
│   ├── app/
│   ├── components/
│   ├── features/
│   │   ├── account/
│   │   ├── editor/
│   │   ├── publishing/
│   │   └── sites/
│   ├── lib/
│   │   └── supabase/
│   ├── routes/
│   └── test/
├── supabase/
│   ├── functions/
│   │   ├── publish-site/
│   │   └── public-site/
│   └── migrations/
├── staticwebapp.config.json
├── package.json
└── vite.config.ts
```

---

## 8. Route Definitions

The SPA uses React routes for its screens; data access uses Supabase Auth, PostgREST, and Edge Functions. Enforce owner access with Row Level Security and require an authenticated owner for publishing.

| #   | Method | Path                                           | Description                                        | Request Body           | Response Body                              | Status Codes            |
| --- | ------ | ---------------------------------------------- | -------------------------------------------------- | ---------------------- | ------------------------------------------ | ----------------------- |
| 1   | POST   | `/auth/v1/signup`                              | Create an owner account through Supabase Auth      | `{ email, password }`  | `{ user, session }`                        | 200, 400, 422           |
| 2   | POST   | `/auth/v1/token?grant_type=password`           | Sign in an owner through Supabase Auth             | `{ email, password }`  | `{ access_token, refresh_token, user }`    | 200, 400, 401           |
| 3   | GET    | `/rest/v1/sites?select=*&owner_id=eq.{userId}` | List sites visible to the authenticated owner      | —                      | `[{ id, name, slug, status, updated_at }]` | 200, 401, 403           |
| 4   | POST   | `/rest/v1/sites`                               | Create an owner-scoped site draft                  | `{ name, slug }`       | `{ id, name, slug, status }`               | 201, 401, 409, 422      |
| 5   | PATCH  | `/rest/v1/sites?id=eq.{siteId}`                | Save site settings and draft content metadata      | `{ name, theme, ... }` | `[{ id, updated_at }]`                     | 200, 401, 403, 404, 422 |
| 6   | POST   | `/functions/v1/publish-site`                   | Validate ownership and publish or unpublish a site | `{ siteId, publish }`  | `{ siteId, slug, status, publishedAt }`    | 200, 401, 403, 404, 422 |
| 7   | GET    | `/functions/v1/public-site?slug={slug}`        | Read the published snapshot for a public site      | —                      | `{ name, theme, pages, publishedAt }`      | 200, 404, 500           |

---

## 9. Next Steps

1. Run **azure-project-scaffold** to execute this plan
2. Run **azure-project-integrate** to wire the frontend to live data, smoke-test the backend, and create the migrations
3. Run **azure-debug-plan** → **azure-debug-generate** for Docker emulators and VS Code debugging
4. Run the **azure-deploy** agent when ready; it uses **azure-app-onboard** for architecture, cost estimation, IaC generation, provisioning, and health verification
