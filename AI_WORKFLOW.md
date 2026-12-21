# AI Workflow

Living document describing how AI assistance is used on this project. Update it as implementation progresses.

## Tools

- GitHub Copilot (agent mode) for scaffolding, implementation and review.

## Process

1. Inspect the workspace before changing anything; never overwrite existing work.
2. Plan and implement in controlled phases (foundation, then CRUD, editor, import, sharing).
3. Verify every phase with typecheck, lint, tests and a production build.
4. Check installed package documentation rather than relying on memory (for example, Next.js 16 renamed `middleware` to `proxy`).

## Log

| Phase                | What AI did                                                                                                           | Verification and limitations recorded                                                                             |
| -------------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Foundation           | Scaffolded Next.js, tooling, schema + RLS migration, app shell, validation/permission helpers                         | Initial schema/RLS application was reported by the project owner; it was not independently verified in this audit |
| Document management  | Added authenticated CRUD routes, dashboard, workspace title editing, Supabase password sign-in                        | User confirmed signing in; automated checks run; no live multi-user RLS test recorded                             |
| Rich-text editor     | Added Tiptap toolbar, viewer read-only mode, validated JSON content, 1 MiB streamed request cap, serialized autosave  | Typecheck, lint, formatting, unit tests and production build run; no live editor/RLS browser test recorded        |
| Text/Markdown import | Added `.txt`, `.md`, and `.markdown` picker, bounded conversion, validation, and authenticated document creation      | Typecheck, lint, formatting, 52 tests, and production build pass; no browser import test recorded                 |
| Document sharing     | Added owner-only collaborator APIs and UI, exact-email RPC migration, role updates/revocation, dashboard owner labels | Project owner confirmed the migration was applied; this audit could not independently verify deployment. Route tests mock Supabase; live RLS/multi-user verification is not recorded |

Issues AI caught in its own work during the foundation phase:

- ESLint 10 was incompatible with `eslint-config-next`; pinned to ESLint 9.
- First RLS draft used a helper that reads `documents`, which would break `INSERT … RETURNING`; restructured.

## Prompts and decisions worth recording

_Add notable prompts, rejected suggestions and manual corrections here._
