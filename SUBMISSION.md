# Submission

_Template: complete before submitting._

## Links

- Repository: https://github.com/nyamfusima/collabodocs-1
- Live deployment: _TBD_

## Setup and run

See [README.md](./README.md).

## Feature status

| Feature                      | Status                                                                                                                                                                            |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App shell / navigation       | Done                                                                                                                                                                              |
| Database schema + RLS        | Initial schema reported applied; sharing RPC reported applied by project owner, not independently verified in this audit                                                          |
| Authentication               | Email/password sign-in, public registration, password recovery, and confirmation callback implemented; email delivery and callback not verified against the live Supabase project |
| Document CRUD                | Done (create, list, open, rename, delete)                                                                                                                                         |
| Rich-text editing + autosave | Implemented                                                                                                                                                                       |
| `.txt` / `.md` import        | Implemented (`.markdown` also supported)                                                                                                                                          |
| Sharing (viewer/editor)      | Owner-managed exact-email invites, role changes, and revocation implemented; lookup migration reported applied                                                                    |
| Realtime co-editing          | Not implemented                                                                                                                                                                   |

## Architecture and AI usage

See [ARCHITECTURE.md](./ARCHITECTURE.md) and [AI_WORKFLOW.md](./AI_WORKFLOW.md).

## Known limitations and next steps

- Imported files are limited to 2 MiB, and the converted JSON payload must fit the existing 1 MiB API limit.
- The project owner reports manual verification with two accounts: successful authentication; Viewer access without edit/save; promotion to Editor followed by successful edit/save and persistence after refresh; and revocation blocking further document access. TXT and Markdown imports also worked in manual testing. These checks were not independently repeated in this audit.
- Registration validation, Supabase Auth request metadata, confirmation-required state, callback success/error routing, and authenticated registration-page redirection are covered by automated tests using mocked Auth responses. Email delivery and confirmation against the live Supabase project have not been tested; configure the Supabase Email provider and callback redirect URLs as described in README.md before enabling registration in production.
- Password recovery validation, generic responses, callback routing, and authenticated recovery-page access are covered by mocked Auth tests. Live recovery email delivery and password update have not been tested.
- Automated API tests mock Supabase and do not verify live PostgreSQL RLS. Production deployment and production smoke testing have not been verified. The project owner confirmed `supabase/migrations/20261221123000_document_sharing_lookup.sql` was applied; this audit could not independently verify the project migration history.
- Realtime co-editing is not implemented.
- Markdown import supports common headings, paragraphs, emphasis, lists, blockquotes, and inline code; advanced Markdown syntax (such as tables and fenced code blocks) is not converted.
