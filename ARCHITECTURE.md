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
src/app/(auth)/register         self-service registration
src/app/(auth)/forgot-password  password recovery request
src/app/(auth)/reset-password   authenticated recovery session password update
src/app/auth/callback           Supabase email-confirmation and recovery code exchange
src/app/(workspace)/…           authenticated shell: dashboard, documents/[id]
src/app/api/documents[/id]      document CRUD Route Handlers (auth + RLS)
src/app/api/shares[/id]          owner-authorized collaborator list/add/update/remove
src/components/{layout,ui,…}    presentation only
src/components/editor           Tiptap document editor and formatting toolbar
src/lib/supabase                browser client, server client, proxy session refresh, requireUser()
src/lib/auth                    registration and password-recovery validation/workflows
src/lib/editor                   serialized, debounced autosave controller
src/lib/import                   bounded TXT/Markdown to Tiptap JSON conversion
src/lib/{validations,permissions,utils}
src/proxy.ts                    Next.js 16 proxy (formerly middleware)
```

## Security decisions

- **Identity comes from the session only.** `requireUser()` calls `supabase.auth.getUser()`, which validates the JWT with Supabase Auth. No handler reads a user id from the request. Shares are created by recipient email and resolved server-side.
- **Account creation uses Supabase Auth.** Registration sends `full_name` as Auth user metadata; the existing `on_auth_user_created` trigger creates the profile with `ON CONFLICT (id) DO NOTHING`. The browser never writes profile IDs or document ownership.
- **Email callback destinations are constrained.** Confirmation goes to the dashboard; recovery goes only to `/reset-password`. Both routes derive the origin from `NEXT_PUBLIC_APP_URL`, exchange the one-time Auth code through the SSR client, and recovery requires a verified session before password changes.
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

## Editor persistence

- Tiptap serializes documents as JSON and stores them in `documents.content` (JSONB).
- Owners and editors can change content; viewers receive a non-editable editor. The API resolves the caller's access from the verified session and share row, and RLS remains the database enforcement layer.
- Content updates use the existing authenticated `PATCH /api/documents/[id]`; no privileged Supabase client is used.
- Autosave waits one second after the latest edit, allows only one write in flight, then submits any newer content after that write completes. This ordering prevents stale requests from overwriting newer edits.
- Pending content is flushed when the editor unmounts where feasible. Small same-origin requests use `keepalive`; larger payloads continue as normal requests during client-side navigation. A browser `beforeunload` warning protects pending edits during full page exits. Save confirmation appears only after the API confirms the write; errors remain visible and can be retried.
- The request body is capped at 1 MiB while streaming and JSON nesting is bounded. The Tiptap JSON validator limits documents to 20,000 nodes and 100 levels of node nesting to bound pathological inputs.
- Automated route tests mock the Supabase boundary; they do not prove live database RLS behaviour.
- Registration and password-recovery tests mock Supabase Auth. Email delivery, live callback exchanges, and production Auth settings have not been verified.

## Text and Markdown import

- The dashboard validates `.txt`, `.md`, and `.markdown` file extensions and compatible MIME types where provided, rejects invalid UTF-8 and empty files, and caps source files at 2 MiB.
- Import converts plain-text lines and a common Markdown subset to Tiptap JSON in the browser, validates the result with the document-content schema, then creates it through the existing authenticated `POST /api/documents` route.
- The serialized JSON request must still fit the shared 1 MiB request-body cap. Raw HTML is retained as text; it is never interpreted as markup. Tables, fenced code blocks, links, and other advanced Markdown are not converted to rich-text nodes.
- Import tests cover conversion and validation; the successful document-creation route test mocks Supabase and does not establish live persistence. The project owner reports that TXT and Markdown imports worked in manual testing; this audit did not repeat those checks.

## Document sharing

- `document_shares` relates a document to a profile by `document_id` and `shared_with_user_id`, with `viewer` or `editor` permission. A unique constraint prevents duplicate shares for the same document/user pair.
- Authenticated APIs list collaborators, add by exact email, update permission, and revoke access. Every operation first verifies the target document is visible and owned by the caller; RLS independently enforces owner-only share writes.
- `20261221123000_document_sharing_lookup.sql` adds `public.resolve_document_share_recipient`. It is `SECURITY DEFINER`, fixes `search_path`, checks `auth.uid()` is the document owner, returns at most one matching profile, and is executable only by `authenticated`. It does not expose `auth.users` or provide bulk enumeration.
- Dashboard rows show the current user's role and, when RLS permits, the owner's profile name or email. The sharing dialog exposes current collaborators only to the owner.
- The project owner confirmed the lookup migration was applied; this audit could not independently verify deployment. API tests mock Supabase and do not verify deployed PostgreSQL RLS.

## Verification notes

- The project owner reports manual checks with two separate accounts: both authenticated; a Viewer could access a shared document but could not edit or save; promoting the Viewer to Editor allowed editing and saving; edits persisted after refresh; and revoking access prevented further access. These checks were not independently repeated during this audit.
- Automated API tests mock Supabase and are not live database or end-to-end RLS tests. No production deployment or production smoke test is claimed.
- Autosave persists document changes but does not provide realtime co-editing.

## Trade-offs

- Database types are hand-written in `src/types`; generate them with `supabase gen types` once a project exists.
- Recipient lookup depends on the owner-only RPC migration; its application was confirmed by the project owner but was not independently verified in this audit.
- UI components follow shadcn/ui conventions (`components.json`, `cn`, cva) and are added by hand as needed rather than via the CLI.
