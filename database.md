# Database

MongoDB with Mongoose. Keep Usof field names where practical. `_id` is an ObjectId; expose it as a string `id` in API responses.

## users

| Field | Type | Purpose |
|---|---|---|
| `_id` | ObjectId | User identifier. |
| `login` | String, required | Unique login, maximum 50 characters. |
| `email` | String, required | Unique email, maximum 100 characters. |
| `region` | String, required, no default | ISO 3166-1 alpha-2 country code, e.g. `UA`; selects national holidays. |
| `timezone` | String, required, no default | Valid IANA time zone, e.g. `Europe/Kyiv`; determines displayed local time. |
| `password_hash` | String, required | bcrypt password hash, cost 10. |
| `is_confirmed` | Boolean, default `false` | Email confirmation status. |
| `confirm_token` | String, default `null` | Email confirmation token; random 32 bytes encoded as hex. |
| `reset_token` | String, default `null` | Password recovery token; random 32 bytes encoded as hex. |
| `reset_token_expires` | Date, default `null` | Password recovery token expiration, one hour after issuance. |
| `created_at` | Date, default current time | Registration time. |

Indexes: unique `login`; unique `email`.

`password_confirmation` is not stored. Password hashes and confirmation/recovery tokens are excluded from profile responses. Confirmation-token expiry is not yet specified. No global `role` field; access belongs to individual calendars. No `full_name` field. Login is immutable. Users can update only their own `region` and `timezone`; neither can be cleared. Changing a time zone changes presentation, not the stored instant of an existing timed event.

## revoked_tokens

| Field | Type | Purpose |
|---|---|---|
| `_id` | ObjectId | Record identifier. |
| `token_hash` | String, required | Unique SHA-256 hash of a JWT revoked at logout. |
| `expires_at` | Date, required | JWT expiration time. |

Indexes: unique `token_hash`; TTL on `expires_at` with `expireAfterSeconds: 0`. TTL cleanup is asynchronous and does not replace checking JWT expiration. Unlike Usof's Unix-seconds field, this is a Date.

## calendars

| Field | Type | Purpose |
|---|---|---|
| `_id` | ObjectId | Calendar identifier. |
| `owner_id` | ObjectId, required | Reference to `users._id`. |
| `name` | String, required | Nonempty calendar name, trimmed. Initial main-calendar name: `My calendar`. |
| `description` | String, default `""` | Calendar description. |
| `color` | String, default `#446b5a` | Base event color in `#RRGGBB` format. |
| `is_main` | Boolean, default `false` | `true` for the automatically created main calendar. |
| `created_at` | Date, default current time | Creation time. |

Indexes: `owner_id` for calendar lists; unique `owner_id` restricted to documents where `is_main: true`, preventing multiple main calendars for one user.

Only the owner can change calendar metadata or delete the calendar. The main calendar cannot be deleted or hidden. Ownership and `is_main` cannot be changed through calendar updates.

## calendar_preferences

| Field | Type | Purpose |
|---|---|---|
| `_id` | ObjectId | Record identifier. |
| `calendar_id` | ObjectId, required | Reference to `calendars._id`. |
| `user_id` | ObjectId, required | Reference to `users._id`. |
| `hidden` | Boolean, default `false` | Hides the calendar only for this user. |
| `event_color` | String, default `null` | Color of this user's events in this calendar, in `#RRGGBB` format. `null` uses the calendar's base color. |

Index: unique pair (`calendar_id`, `user_id`). A missing preference record means the defaults above; create it on the first settings update.

Event color priority: individual event color, then its author's `event_color` for that calendar, then the calendar's `color`. All participants see the resulting color. Visibility remains personal.

Deleting an additional calendar removes its events, access records, personal preferences, and related invitations. Pending invitations and scheduled notifications must not remain usable after deletion. Permission and event models will be specified in their respective sections.

MongoDB references do not enforce foreign keys. Creating a user and their main calendar uses a transaction; Docker configures a single-node replica set (`rs0`) to support it. This enables transactions, not database high availability.


## Calendar permission collections

`calendar_readers`, `calendar_editors`, and `calendar_auditors` each contain `_id`, required `calendar_id` and `user_id` ObjectId references. Each has a unique (`calendar_id`, `user_id`) index and a `user_id` lookup index. Ownership is stored only on the calendar, not duplicated as membership. Edit includes read; audit alone does not expose calendar entries.

## events

| Field | Type | Purpose |
| :--- | :--- | :--- |
| `_id` | ObjectId | Event identifier |
| `calendar_id` | ObjectId, required | Parent calendar |
| `author_id` | ObjectId, required | Creator; immutable |
| `responsible_id` | ObjectId or null | Responsible participant; defaults to creator on creation |
| `name` | String, required | Trimmed name |
| `description` | String, default empty | Details |
| `type` | String, required | `arrangement`, `reminder`, `task`; immutable |
| `start_at`, `end_at` | Date | Arrangement interval; end defaults to start + 30 minutes |
| `remind_at` | Date | Reminder moment |
| `due_at` | Date | Task deadline |
| `completed` | Boolean, default false | Task completion |
| `color` | String or null | Individual color override |
| `notification_at` | Date | Due time derived from event type |
| `notification_sent_at` | Date or null | Delivery completed or no delivery required |
| `notification_claimed_until` | Date or null | Worker lease/retry time |
| `notification_version` | Number, default 0 | Avoids marking a rescheduled notification as delivered |
| `created_at` | Date | Creation time |

Indexes: `calendar_id`; (`calendar_id`, `notification_at`); (`notification_sent_at`, `notification_at`). API validates category-specific fields. Dates represent UTC instants, not local wall-clock strings. Overlaps are allowed. Internal notification fields are excluded from event responses.

## invitations

Fields: `_id`, `calendar_id`, nullable `event_id`, `inviter_id`, recipient `email`, `permissions` array, unique secret `token` (32 random bytes as hex), `expires_at` (seven days), nullable `accepted_by`, `created_at`. Token is excluded from ordinary queries. Indexes: `calendar_id`, (`event_id`, `accepted_by`), unique `token`. Accepted event invitations grant access only to that event. Expiry limits acceptance, not previously granted access. Calendar/event deletion removes related invitations.

## audit_logs

Fields: `_id`, indexed `calendar_id`, `actor_id`, `target_user_id`, `old_permissions`, `new_permissions`, `created_at`. Records are written transactionally with permission changes. No API exists to modify/delete them. Direct database administration is outside this application-level protection. Logs are retained after calendar deletion; no deleted-calendar audit reader is currently exposed.

## holiday_cache

Fields: string `_id` (`COUNTRY-YEAR`), `data` array of holiday dates/names/country codes, `fetched_at`. Data comes from Nager.Date; refresh interval is 24 hours, with cached fallback on source failure.

## Backup and recovery

Every hour the backend writes a compressed Extended JSON snapshot of all application collections, preserving ObjectIds, Dates, and index definitions. Snapshots use a read transaction; files are written atomically under the separate `backups/` bind mount, with the latest 24 retained. New writes are buffered in RAM through a MongoDB change stream. Recovery restores the latest snapshot, replays buffered document changes, and recreates indexes. Database/collection drops pause automatic backups to protect the last copy; normal API requests are blocked during detected loss/recovery. Maintenance commands use an internal Unix socket, not public API routes.

This protects the agreed scenario of database deletion while the backend remains alive. A backend crash loses buffered changes; backups on the same physical disk do not protect against losing that disk. Exactly-once external email delivery and point-in-time recovery across backend process loss are not claimed.
