# Architecture

## Stack and responsibilities

| Layer          | Technology                       | Responsibility                                                              |
| -------------- | -------------------------------- | --------------------------------------------------------------------------- |
| Presentation   | Next.js App Router, React        | Pages and components in `src/app` and `src/components`                      |
| Application    | Route Handlers                   | `src/app/api/*`: parse input, authenticate, call the database, shape output |
| Authentication | Supabase Auth + `@supabase/ssr`  | Cookie-based sessions; identity verified server-side per request            |
| Database       | Supabase PostgreSQL              | Persistence in `supabase/migrations`                                        |
| Authorization  | Postgres RLS + `lib/permissions` | RLS enforces; permission helpers keep app/UI logic consistent               |
| Validation     | Zod                              | Request schemas in `lib/validations`; environment in `lib/env.ts`           |

## Layout

```
src/app/(auth)/login            password sign-in (Supabase Auth)
src/app/(workspace)/…           authenticated shell: dashboard, documents/[id]
src/app/api/documents[/id]      document CRUD Route Handlers (auth + RLS)
src/app/api/shares              placeholder returning 501 after auth (sharing milestone)
src/components/{layout,ui,…}    presentation only
src/lib/supabase                browser client, server client, proxy session refresh, requireUser()
src/lib/{validations,permissions,utils}
src/proxy.ts                    Next.js 16 proxy (formerly middleware)
```

## Security decisions

- **Identity comes from the session only.** `requireUser()` calls `supabase.auth.getUser()`, which validates the JWT with Supabase Auth. No handler reads a user id from the request. Shares are created by recipient email and resolved server-side.
- **Server clients act as the user**, so Row Level Security applies to every query. The service-role key is optional, server-only (`env.server.ts` imports `server-only`), and unused so far.
- **Proxy** refreshes the session cookie and redirects anonymous users from `/dashboard` and `/documents`. It is a convenience, not the security boundary: route handlers and RLS enforce access.
- **Errors** are `AppError`s mapped to a consistent `{ error: { code, message } }` body by `handleRouteError`; unexpected errors are logged and returned generically.

## Row Level Security design

Naive policies recurse: `documents` policies read `document_shares`, whose policies read `documents`. To avoid this:

- Cross-table checks use `SECURITY DEFINER` functions in a non-exposed `private` schema (`is_document_owner`, `has_document_share`, `is_collaborator`). They read tables as the owner, bypassing RLS, and use `auth.uid()` internally.
- `documents` policies check `owner_id` inline so `INSERT … RETURNING` works (a function would not see the row being inserted).
- Column-level grants make `owner_id`, ids and timestamps non-writable by clients, so ownership cannot be reassigned or forged.

| Action                    | Owner | Editor | Viewer |
| ------------------------- | :---: | :----: | :----: |
| Read document             |  yes  |  yes   |  yes   |
| Update title/content      |  yes  |  yes   |   no   |
| Delete document           |  yes  |   no   |   no   |
| Grant/change/revoke share |  yes  |   no   |   no   |

Owners cannot share a document with themselves, and `(document_id, shared_with_user_id)` is unique.

## Trade-offs

- Database types are hand-written in `src/types`; generate them with `supabase gen types` once a project exists.
- Looking up a user by email to share with is deferred to the sharing phase; it needs a dedicated function so profiles are not enumerable.
- UI components follow shadcn/ui conventions (`components.json`, `cn`, cva) and are added by hand as needed rather than via the CLI.
