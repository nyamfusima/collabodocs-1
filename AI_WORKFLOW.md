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

| Phase      | What AI did                                                                                   | What was verified / corrected by a human |
| ---------- | --------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Foundation | Scaffolded Next.js, tooling, schema + RLS migration, app shell, validation/permission helpers | _to be filled in_                        |

Issues AI caught in its own work during the foundation phase:

- ESLint 10 was incompatible with `eslint-config-next`; pinned to ESLint 9.
- First RLS draft used a helper that reads `documents`, which would break `INSERT … RETURNING`; restructured.

## Prompts and decisions worth recording

_Add notable prompts, rejected suggestions and manual corrections here._
