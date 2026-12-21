# AI Workflow

Living document describing how AI assistance is used on this project. Update it as implementation progresses.

## Tools

- GitHub Copilot (agent mode) for scaffolding, implementation and review.

## Process

1. Inspect the workspace before changing anything; never overwrite existing work.
2. Plan and implement in controlled phases (foundation, CRUD, editor, import, sharing, and account flows).
3. Verify every phase with typecheck, lint, tests and a production build.
4. Check installed package documentation rather than relying on memory (for example, Next.js 16 renamed `middleware` to `proxy`).

## Log

| Phase                | What AI did                                                                                                                                               | Verification and limitations recorded                                                                                                                             |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundation           | Scaffolded Next.js, tooling, schema + RLS migration, app shell, validation/permission helpers                                                             | Initial schema/RLS application was reported by the project owner; it was not independently verified in this audit                                                 |
| Document management  | Added authenticated CRUD routes, dashboard, workspace title editing, Supabase password sign-in                                                            | Project owner reports successful sign-in with two accounts; not independently repeated during this audit                                                          |
| Rich-text editor     | Added Tiptap toolbar, viewer read-only mode, validated JSON content, 1 MiB streamed request cap, serialized autosave                                      | Project owner reports Viewer restrictions, Editor edits/saves, refresh persistence, and revoked-access checks; API tests mock Supabase and do not verify live RLS |
| Text/Markdown import | Added `.txt`, `.md`, and `.markdown` picker, bounded conversion, validation, and authenticated document creation                                          | Automated tests and production build passed at this phase; project owner reports TXT and Markdown imports worked manually                                         |
| Document sharing     | Added owner-only collaborator APIs and UI, exact-email RPC migration, role updates/revocation, dashboard owner labels                                     | Project owner reports two-account access/role/revocation checks; lookup migration application was owner-confirmed but not independently verified                  |
| Public account flows | Added self-service registration, Auth confirmation callback, password recovery and password update                                                        | Validation, metadata, and callback tests use mocked Supabase Auth; live email delivery and callback were not verified                                             |
| SaaS enhancements    | Added throttled history/restore, threaded comments and Commenter role, private presence, notifications, folders/search/templates, and Markdown/PDF export | Unit/API and migration-contract tests are mocked/static; live migration, RLS, Realtime, and browser PDF behavior remain unverified                                |

## Verification record

The manual checks above are owner-reported and were not independently repeated during this audit. Automated API route and account-flow tests mock Supabase; they are not live database, email delivery, end-to-end RLS, Realtime, or production tests. Migration-contract tests inspect SQL text but do not execute migrations. Export tests validate generated output but do not automate browser print-to-PDF. No production deployment or production smoke test is claimed. In-app notifications do not send email. Presence does not provide realtime co-editing.

Issues AI caught in its own work during the foundation phase:

- ESLint 10 was incompatible with `eslint-config-next`; pinned to ESLint 9.
- First RLS draft used a helper that reads `documents`, which would break `INSERT … RETURNING`; restructured.

## Prompts and decisions worth recording

_Add notable prompts, rejected suggestions and manual corrections here._
