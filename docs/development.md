# Development and verification

## Engage

The application organizes personal and shared arrangements, reminders, and tasks. Requirements were extracted from Chronos.pdf and the live presentation scenario, then reviewed with the project owner. Extra scope was limited to scheduled responsibility emails, permission auditing, and backup/recovery. MCP was deferred.

## Investigate

FullCalendar was selected to reuse calendar rendering, navigation, overlap handling, and interactions. React handles forms and application state; Express provides the HTTP API; Mongoose describes MongoDB documents. Separate permission collections implement read/edit/audit membership without global administrator roles. Luxon and the FullCalendar Luxon adapter handle named time zones; UTC instants are stored in MongoDB. Nager.Date was checked against Ukraine's Easter on April 12, 2026.

Docker isolates frontend/Nginx, backend, MongoDB, and Mailpit. A single-node MongoDB replica set enables transactions and change streams. It provides no replica failover.

## Act: application workflow

1. Registration validates input, hashes the password with bcrypt, and creates an unconfirmed user and main calendar transactionally. Confirmation and recovery use one-time random tokens. Login issues a 24-hour JWT; logout stores its SHA-256 hash for revocation.
2. The frontend requests accessible calendars and the current date period. It converts API entries into FullCalendar events. Server permission checks apply to each request; hidden state and author colors are personal settings.
3. Owners and editors create/update/delete calendar entries. Owners alone manage access and assign other responsible participants. Calendar/event invitations arrive by email; acceptance checks the confirmed recipient identity.
4. Permission changes and audit entries commit together. Read-only event invitations are separate from calendar membership. The frontend polls shared state rather than using WebSocket.
5. The notification worker claims due records with a lease, checks current event/calendar/user access, sends mail, and records delivery. Changes to time/responsibility reschedule delivery. Completed tasks and deleted resources are skipped.
6. Backup snapshots preserve documents and indexes. A change stream retains subsequent document mutations in RAM. Database removal pauses backups; maintenance recovery restores the snapshot, replays mutations, and rebuilds indexes.

## Verification performed

Checks were executed through HTTP requests, local Mailpit, MongoDB inspection, and Chrome. No permanent test suite was added.

- Registration, confirmation, duplicate accounts, blocked unconfirmed login, JWT uniqueness/lifetime, logout isolation, password recovery, expired/reused tokens, malformed JSON, and SMTP failure rollback.
- Profile required fields, profile reads/updates, invalid values, immutable fields, and secret-field exclusion.
- Calendar CRUD/defaults, main-calendar restrictions, ownership/read/edit checks, audit-only isolation, hidden calendars, concurrent preference upserts, and deletion of related records.
- Three event types, overlap range selection, color precedence, email invitations, recipient identity checks, limited event access, permission revocation, and transactional permission auditing.
- Scheduled arrangement, reminder, and task emails were actually received by the assigned participant in Mailpit; completed, deleted, and rescheduled entries were not sent at their old due time.
- Ukraine's 2026 Easter was returned correctly by the holiday endpoint.
- An isolated database was backed up, changed by insertion/update/deletion, dropped, and restored while its backend process stayed alive. Restored ObjectId/Date types and a unique index were verified.

Browser checks also passed password recovery through the emailed frontend form, event preview/editing, personal hiding in two sessions, synchronization of deletion, named time-zone changes without shifting stored instants, registration/confirmation/login, separate-page reminder creation, empty-space dialog creation, invitation acceptance in a second browser context, shared-calendar visibility, week/month/year switching, and mobile layout without horizontal overflow.

Browser verification and screenshots cover the user-facing flows; known limits and setup details are documented in README. This document describes actual work and does not certify universal correctness, security compliance, or production readiness.
