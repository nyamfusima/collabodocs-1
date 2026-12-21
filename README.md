# CollabDocs

CollabDocs is a collaborative document workspace for creating, editing, importing, saving, and sharing documents.

The repository includes an authenticated document workspace with persistent document management and rich-text editing.

## Project status

| Area                                     | Status                                                          |
| ---------------------------------------- | --------------------------------------------------------------- |
| Next.js application shell and navigation | Implemented                                                     |
| Supabase client and server setup         | Implemented                                                     |
| Environment variable validation          | Implemented                                                     |
| Database schema and Row Level Security   | Implemented in migrations                                       |
| Authentication                           | Password sign-in and session refresh are implemented            |
| Document CRUD                            | Create, list, open, rename, and delete are implemented          |
| Rich-text editor and autosave            | Implemented with Tiptap JSON persistence                        |
| Text and Markdown import                 | `.txt`, `.md`, and `.markdown` supported                        |
| Viewer/editor document sharing           | Implemented; lookup migration reported applied by project owner |
| Realtime co-editing                      | Not implemented                                                 |

Live Supabase connectivity requires credentials from a real Supabase project.

## Features

### Foundation

- Responsive workspace layout with dashboard and document routes
- Protected workspace routes with Supabase session refresh
- Zod validation for environment variables and API input
- PostgreSQL schema for profiles, documents, and document shares
- Row Level Security for owner, editor, and viewer permissions
- Consistent API errors and owner-authorized sharing routes
- Vitest unit and mocked API coverage for environment, permissions, validation, editing, import, and sharing
- Tiptap formatting toolbar with headings, emphasis, lists, blockquotes, undo/redo
- Debounced content autosave through the authenticated document API
- Read-only editor for viewer permission; owners and editors can make changes
- Owner-managed collaborator invites, role changes, and access revocation
- Import plain text and Markdown files as editable Tiptap documents
- One MiB maximum JSON request body and bounded Tiptap node count/depth

Import supports `.txt`, `.md`, and `.markdown` files up to 2 MiB. The converted document must also fit the existing 1 MiB JSON API limit and Tiptap node validation. The project owner confirmed that `supabase/migrations/20261221123000_document_sharing_lookup.sql` was applied to the Supabase project; this audit could not independently verify deployment. Recipients need an existing CollabDocs account.

## Verification

The automated suite currently passes 52 tests. API route tests mock Supabase; they do not exercise live PostgreSQL Row Level Security or verify production behavior.

The project owner reports the following manual checks with two separate accounts. They were not independently repeated during this audit:

- Both accounts authenticated successfully.
- A Viewer could access a shared document but could not edit or save it.
- Promoting that user to Editor enabled editing and saving; the changes remained after refresh.
- Revoking access prevented further document access.
- TXT and Markdown imports worked.

These reports do not establish production deployment or production smoke testing. Realtime co-editing is not implemented.

## Tech stack

| Concern             | Technology                                     |
| ------------------- | ---------------------------------------------- |
| Framework           | Next.js 16 App Router, React 19                |
| Language            | TypeScript                                     |
| Styling             | Tailwind CSS 4                                 |
| UI                  | shadcn/ui-style components, Radix Slot, Lucide |
| Editor              | Tiptap                                         |
| Authentication      | Supabase Auth                                  |
| Database            | Supabase PostgreSQL                            |
| Session integration | `@supabase/ssr`                                |
| Validation          | Zod                                            |
| Testing             | Vitest                                         |

## Getting started

### Prerequisites

- Node.js 20.9 or newer
- npm
- A Supabase project
- Optional: Supabase CLI

### Installation

```bash
npm install
cp .env.example .env.local
```

Fill in the public Supabase values in `.env.local`.

### Environment variables

| Variable                        | Scope              | Required | Purpose                                                   |
| ------------------------------- | ------------------ | :------: | --------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Browser and server |   Yes    | Supabase project URL                                      |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser and server |   Yes    | Public key protected by Row Level Security                |
| `NEXT_PUBLIC_APP_URL`           | Browser and server |    No    | Application base URL; defaults to `http://localhost:3000` |
| `SUPABASE_SERVICE_ROLE_KEY`     | Server only        |    No    | Optional privileged key; not currently used               |

The service-role key bypasses Row Level Security and must never be prefixed with `NEXT_PUBLIC_` or exposed to browser code.

### Database setup

The migration is stored at [`supabase/migrations/20261221120000_initial_schema.sql`](./supabase/migrations/20261221120000_initial_schema.sql).

Apply all migration files in timestamp order with the Supabase SQL editor, including:

1. Open the SQL editor in the Supabase dashboard.
2. Run `20261221120000_initial_schema.sql` if it has not already been applied.
3. Run `20261221123000_document_sharing_lookup.sql` to enable safe recipient lookup.

Or use the Supabase CLI:

```bash
supabase login
supabase init
supabase link --project-ref <project-ref>
supabase db push
```

The initial migration creates the `profiles`, `documents`, and `document_shares` tables, ownership policies, document sharing permissions, indexes, constraints, and authentication-related triggers. The sharing migration adds a fixed-search-path function that resolves one exact recipient email only when called by the document owner.

For security and data-model details, see [Architecture](./ARCHITECTURE.md).

### Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Without valid Supabase credentials, the UI shell can render, but authentication and data operations are unavailable.

## Available scripts

| Command                | Purpose                                        |
| ---------------------- | ---------------------------------------------- |
| `npm run dev`          | Start the Next.js development server           |
| `npm run build`        | Create a production build                      |
| `npm run start`        | Start a production build locally               |
| `npm run typecheck`    | Generate route types and run TypeScript checks |
| `npm run lint`         | Run ESLint                                     |
| `npm test`             | Run the Vitest suite once                      |
| `npm run test:watch`   | Run Vitest in watch mode                       |
| `npm run format`       | Format the repository with Prettier            |
| `npm run format:check` | Check repository formatting                    |

## Project structure

```text
src/app/                 Next.js pages and API route handlers
src/components/          Layout, dashboard, editor, sharing, and UI components
src/hooks/               React hooks
src/lib/                 Supabase, permissions, validation, environment, and utilities
src/tests/               Vitest tests
src/types/               Shared application types
supabase/migrations/     Database migrations
public/                  Static public assets
```

## Security model

- Server-side authentication validates the current Supabase user before protected operations.
- Supabase Row Level Security enforces document ownership and share access.
- Security-definer database functions avoid recursive RLS checks across share and document policies.
- Browser clients use the Supabase anon key; the service role key is not used by the current foundation.
- API input is validated and errors use a consistent response shape.
- Document API bodies are limited to 1 MiB; Tiptap documents are limited to 20,000 nodes and 100 levels of nesting.
- Imported Markdown supports headings 1–3, paragraphs, bold, italic, lists, blockquotes, and inline code; raw HTML is treated as text.
- Content autosave uses the session-scoped PATCH endpoint. See [Verification](#verification) for the distinction between owner-reported manual checks and automated tests.

## Deployment

The project can be deployed to Vercel:

1. Import the repository in Vercel.
2. Select the Next.js framework preset.
3. Add the public environment variables from `.env.example`.
4. In Supabase, add the Vercel URL to the Authentication redirect allow-list.
5. Deploy the project.

The service-role key is not required for the current implementation.

## Additional documentation

- [Architecture](./ARCHITECTURE.md)
- [AI workflow](./AI_WORKFLOW.md)
- [Submission notes](./SUBMISSION.md)
