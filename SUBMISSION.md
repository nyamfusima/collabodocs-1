# Submission

_Template: complete before submitting._

## Links

- Repository: https://github.com/nyamfusima/collabodocs-1
- Live deployment: _TBD_

## Setup and run

See [README.md](./README.md).

## Feature status

| Feature                           | Status                                                                                                                                                                            |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App shell / navigation            | Done                                                                                                                                                                              |
| Database schema + RLS             | Initial schema reported applied; sharing RPC reported applied by project owner, not independently verified in this audit                                                          |
| Authentication                    | Email/password sign-in, public registration, password recovery, and confirmation callback implemented; email delivery and callback not verified against the live Supabase project |
| Document CRUD                     | Done (create, list, open, rename, delete)                                                                                                                                         |
| Rich-text editing + autosave      | Implemented                                                                                                                                                                       |
| `.txt` / `.md` import             | Implemented (`.markdown` also supported)                                                                                                                                          |
| Sharing (viewer/commenter/editor) | Owner-managed exact-email invites, role changes, and revocation implemented; lookup migration reported applied                                                                    |
| Version history                   | Implemented; five-minute snapshot throttle and editor-only restore; enhancement migration not live-verified                                                                       |
| Comments                          | Threaded document-level comments; owner/editor/commenter can create/reply/resolve, viewers read; migration not live-verified                                                      |
| Collaborator presence             | Private Realtime active-session indicators only; not live editing; project configuration not live-verified                                                                        |
| Export                            | Markdown download and browser print-to-PDF implemented; PDF output depends on browser                                                                                             |
| Notifications                     | In-app notifications for sharing and comments; recipient-scoped; no invitation/comment email                                                                                      |
| Folders, search, templates        | Owner-only folders, RLS-scoped title/content search, and four document templates implemented; migration not live-verified                                                         |
| Realtime co-editing               | Not implemented                                                                                                                                                                   |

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
- Version history begins after `20261221130000_saas_enhancements.sql` is applied and is not currently pruned. Snapshots are grouped no more frequently than once per five minutes.
- Comments are document-level rather than anchored to text. Presence reports active sessions but does not synchronize edits.
- Commenter access allows commenting and replies without document editing or version-history access. Authors can delete their own comments; owners can moderate threads.
- Notifications are in-app only. Search respects document RLS; folders are owner-only, and deleting a folder preserves its documents at the root.
- The collaboration expansion migration adds a Commenter role, one-level comment replies, recipient-only notifications, owner-only folders, and search/templates. Neither new migration has been applied or live-tested as part of this work.
- Markdown export preserves supported structure and safe web/email links. PDF uses the browser print dialog; users must choose “Save as PDF.”
- Apply the enhancement migration once after checking Supabase migration history, and enable private Supabase Realtime channels before using presence. Live migration, RLS, Realtime, and browser PDF output have not been verified.
