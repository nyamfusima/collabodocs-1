# Submission

_Template: complete before submitting._

## Links

- Repository: https://github.com/nyamfusima/collabodocs-1
- Live deployment: _TBD_

## Setup and run

See [README.md](./README.md).

## Feature status

| Feature                      | Status                                                         |
| ---------------------------- | -------------------------------------------------------------- |
| App shell / navigation       | Done                                                           |
| Database schema + RLS        | Initial schema reported applied; sharing RPC reported applied by project owner, not independently verified in this audit |
| Authentication               | Email/password sign-in done; no sign-up UI                     |
| Document CRUD                | Done (create, list, open, rename, delete)                      |
| Rich-text editing + autosave | Implemented                                                    |
| `.txt` / `.md` import        | Implemented (`.markdown` also supported)                       |
| Sharing (viewer/editor)      | Owner-managed exact-email invites, role changes, and revocation implemented; lookup migration reported applied |

## Architecture and AI usage

See [ARCHITECTURE.md](./ARCHITECTURE.md) and [AI_WORKFLOW.md](./AI_WORKFLOW.md).

## Known limitations and next steps

- Imported files are limited to 2 MiB, and the converted JSON payload must fit the existing 1 MiB API limit.
- The project owner confirmed `supabase/migrations/20261221123000_document_sharing_lookup.sql` was applied; this audit could not independently verify the project migration history. No live multi-user/RLS verification is recorded here.
- Markdown import supports common headings, paragraphs, emphasis, lists, blockquotes, and inline code; advanced Markdown syntax (such as tables and fenced code blocks) is not converted.
