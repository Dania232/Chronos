# Authentication

Requests use `Content-Type: application/json`. Successful operations return `200 OK`.

#### Common response fields

| Field | Type | Description |
| :--- | :--- | :--- |
| `status` | String | `"success"` |
| `status_code` | Number | `1` |

#### Error Response Body

| Field | Type | Description |
| :--- | :--- | :--- |
| `status` | String | `"error"` |
| `error_code` | Number | HTTP error status |
| `message` | String | Error description |

Unexpected server failures return `500`; oversized JSON bodies return `413`.

## POST /api/auth/register

**Description:** Registers an unconfirmed account, creates its main calendar, and sends an email confirmation token.

#### Request Body

| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `login` | String | Yes | Unique login, 1–50 characters after trimming, without `@` |
| `email` | String | Yes | Valid unique email, maximum 100 characters; stored lowercase |
| `password` | String | Yes | Password, 1–72 UTF-8 bytes |
| `password_confirmation` | String | Yes | Must match `password` |
| `region` | String | Yes | ISO 3166-1 alpha-2 country code, e.g. `UA`; no default |
| `timezone` | String | Yes | Valid IANA time zone, e.g. `Europe/Kyiv`; no default |

#### Response Body

```json
{ "status": "success", "status_code": 1 }
```

**Errors:** `400` invalid input; `409` login or email already used; `503` email service unavailable.

## POST /api/auth/register/:confirm_token

**Description:** Confirms the email address and consumes the token. Required before signing in. The email opens `/confirm-email/:confirm_token` on the frontend; its confirmation button submits this POST. GET does not confirm the account.

#### URL Parameters

| Parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `confirm_token` | String | Yes | Confirmation token received by email |

**Request Body:** None.

#### Response Body

```json
{ "status": "success", "status_code": 1 }
```

**Errors:** `400` invalid or already used token.

## POST /api/auth/login

**Description:** Authenticates a confirmed account using login or email and returns a JWT valid for 24 hours.

#### Request Body

| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `login` | String | Conditional | Login or email; required if `email` is omitted; takes precedence if both are supplied |
| `email` | String | Conditional | Email; required if `login` is omitted |
| `password` | String | Yes | Account password |

#### Response Body

```json
{ "status": "success", "status_code": 1, "token": "<JWT>" }
```

**Errors:** `400` invalid input; `401` wrong credentials; `403` email not confirmed.

## POST /api/auth/logout

**Description:** Revokes the supplied JWT until its expiration. Other sessions remain valid.

#### Headers

| Header | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `Authorization` | String | Yes | `Bearer <token>` |

**Request Body:** None.

#### Response Body

```json
{ "status": "success", "status_code": 1 }
```

**Errors:** `401` missing, invalid, expired, or revoked token, or account no longer available.

## POST /api/auth/password-reset

**Description:** Sends a link to the frontend `/password-reset/:confirm_token` form, valid for one hour. Returns the same success response for an unknown email.

#### Request Body

| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `email` | String | Yes | Valid email address, maximum 100 characters |

#### Response Body

```json
{ "status": "success", "status_code": 1 }
```

**Errors:** `400` invalid email; `503` email service unavailable.

## POST /api/auth/password-reset/:confirm_token

**Description:** Sets a new password and consumes the recovery token. Existing JWT sessions remain valid, as in Usof.

#### URL Parameters

| Parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `confirm_token` | String | Yes | Password recovery token received by email |

#### Request Body

| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `password` | String | Yes | New password, 1–72 UTF-8 bytes |
| `password_confirmation` | String | Yes | Must match `password` |

#### Response Body

```json
{ "status": "success", "status_code": 1 }
```

**Errors:** `400` invalid passwords or invalid, expired, or already used token.

# Users

Both methods require `Authorization: Bearer <token>` and operate only on the authenticated user's profile.

## GET /api/users/me

**Description:** Returns the current user's profile without password hashes or confirmation/recovery tokens.

**Request Body:** None.

#### Response Body (`200 OK`)

Common success fields plus `data`:

| Field | Type | Description |
| :--- | :--- | :--- |
| `data.id` | String | User identifier |
| `data.login` | String | Immutable login |
| `data.email` | String | Email address |
| `data.region` | String | Country code |
| `data.timezone` | String | Time zone |
| `data.is_confirmed` | Boolean | Email confirmation status |
| `data.created_at` | String | Registration time in ISO 8601 format |

**Errors:** `401` authentication unavailable.

## PATCH /api/users/me

**Description:** Updates the current user's region and/or time zone. Login, email, password, and other fields cannot be changed through this endpoint.

#### Request Body

| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `region` | String | No | ISO 3166-1 alpha-2 country code, e.g. `UA` |
| `timezone` | String | No | Valid IANA time zone, e.g. `Europe/Kyiv` |

Supply at least one field; neither may be empty or null. Unknown fields are rejected. A region change selects the corresponding holiday calendar; a time-zone change does not shift existing timed events to a different instant.

**Response Body (`200 OK`):** Same as `GET /api/users/me`, with updated values.

**Errors:** `400` empty update, invalid values, or unsupported fields; `401` authentication unavailable.

# Calendars

All methods require `Authorization: Bearer <token>`. `calendar_id` is a MongoDB ObjectId string.
Common errors: `401` authentication unavailable; `400` invalid ID/input; `404` calendar missing or unavailable to the caller; `403` accessible calendar, but the requested operation is forbidden.

#### Calendar response object

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | String | Calendar identifier |
| `owner_id` | String | Owner's user identifier |
| `name` | String | Calendar name |
| `description` | String | Calendar description |
| `color` | String | Base event color, `#RRGGBB` |
| `is_main` | Boolean | Whether this is the main calendar |
| `can_edit` | Boolean | Whether the caller can create/edit/delete events |
| `created_at` | String | Creation time in ISO 8601 format |
| `preferences.hidden` | Boolean | Hidden for the current user; default `false` |
| `preferences.event_color` | String or null | Color of the current user's events; default `null`, falling back to the base color |

## GET /api/calendars

**Description:** Lists owned calendars and calendars with read or edit permission. Includes hidden calendars so they can be shown again. Audit-log access alone does not grant access to calendar contents.

**Request Body:** None.

**Response Body (`200 OK`):** Common success fields plus `data`, an array of calendar objects. Returns an empty array if no calendars are available.

## POST /api/calendars

**Description:** Creates an additional calendar owned by the authenticated user.

#### Request Body

| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `name` | String | Yes | Nonempty name after trimming |
| `description` | String | No | Defaults to `""` |
| `color` | String | No | `#RRGGBB`; defaults to `#446b5a` |

`owner_id` and `is_main` are server-controlled. Unknown fields are rejected.

**Response Body (`200 OK`):** Common success fields plus `data`, the created calendar object.

## GET /api/calendars/:calendar_id

**Description:** Returns calendar metadata and the caller's personal preferences. Requires ownership, read permission, or edit permission.

**Request Body:** None.

**Response Body (`200 OK`):** Common success fields plus `data`, a calendar object.

## PATCH /api/calendars/:calendar_id

**Description:** Only the owner can change calendar metadata, including for their main calendar. Permission to edit events does not allow editing calendar metadata.

#### Request Body

| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `name` | String | No | Nonempty name after trimming |
| `description` | String | No | Empty string clears the description |
| `color` | String | No | Base event color, `#RRGGBB` |

At least one field is required. Unknown fields and null values are rejected.

**Response Body (`200 OK`):** Common success fields plus `data`, the updated calendar object.

## DELETE /api/calendars/:calendar_id

**Description:** Only the owner can delete an additional calendar. Also removes its events, access records, personal preferences, and related invitations; no pending notifications are sent for deleted events. The main calendar cannot be deleted (`403`).

**Request Body:** None.

**Response Body (`200 OK`):** `{ "status": "success", "status_code": 1 }`.

## PATCH /api/calendars/:calendar_id/preferences

**Description:** Updates only the caller's personal settings. Requires ownership, read permission, or edit permission; other participants' settings are unaffected.

#### Request Body

| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `hidden` | Boolean | No | Hide/show for the caller; `true` is forbidden for the main calendar (`403`) |
| `event_color` | String or null | No | `#RRGGBB` for events authored by the caller; `null` restores the calendar's base color |

At least one field is required. Unknown fields are rejected. Color priority: individual event color, author's selected color, calendar's base color; all participants see the same resulting event color.

**Response Body (`200 OK`):** Common success fields plus `data`, the calendar object with updated personal preferences.

# Events

All methods require Bearer authentication. Owners and editors can create, edit, and delete any entry in the calendar; readers can view entries. An accepted invitation to a specific event grants read-only access to that event, not to the rest of its calendar.

Dates are ISO 8601 strings with `Z` or an explicit offset; stored as UTC instants. Common errors: `400` invalid fields/dates/IDs, `401` authentication unavailable, `403` insufficient permissions, `404` unavailable calendar/event. Overlapping events are allowed.

#### Event fields

| Field | Type | Creation | Description |
| :--- | :--- | :--- | :--- |
| `name` | String | Required | Nonempty name |
| `type` | String | Required | `arrangement`, `reminder`, or `task`; immutable after creation |
| `description` | String | Optional | Defaults to an empty string |
| `start_at` | String | Arrangements | Required start time |
| `end_at` | String | Arrangements | After start; defaults to 30 minutes after start if omitted |
| `remind_at` | String | Reminders | Required reminder time |
| `due_at` | String | Tasks | Required deadline |
| `completed` | Boolean | Tasks, optional | Defaults to `false` |
| `color` | String or null | Optional | `#RRGGBB`; `null` uses author/calendar color |
| `responsible_id` | String or null | Optional | Defaults to the author; only the calendar owner can assign someone else or clear it. Must be a confirmed calendar participant with read/edit access |

Unknown fields and time/completion fields belonging to another event type are rejected. Calendar and author are server-controlled and immutable. Assignment does not grant extra permissions.

Responses include common success fields and `data`: the fields above plus `id`, `calendar_id`, `author_id`, `created_at`, `effective_color`, and `can_edit`. Internal delivery state is not exposed.

## GET /api/calendars/:calendar_id/events

**Description:** Returns an array of entries for the visible calendar period.

| Query parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `from` | String | Yes | Inclusive start, ISO 8601 with offset |
| `to` | String | Yes | Exclusive end, after `from` |

Arrangements intersecting the period are included even if they start before it. Reminders/tasks are selected by reminder time/deadline. Returns `200` with `data: []` if empty.

## POST /api/calendars/:calendar_id/events

**Description:** Creates one of the three event types using the fields above. Both frontend creation flows use this method. Returns `200` with the created event.

## GET /api/events/:event_id

**Description:** Returns `200` with event details for calendar readers/editors/owner or the accepted event invitee.

## PATCH /api/events/:event_id

**Description:** Updates supplied editable fields and returns `200` with the updated event. At least one field is required; `type`, calendar, and author cannot change. Task completion requires event-editing permission.

## DELETE /api/events/:event_id

**Description:** Deletes the event and its invitations; prevents subsequent scheduled delivery. Returns `200` with common success fields.

#### Scheduled email behavior

The backend checks due entries every five seconds, including after restart. It emails the responsible user's current address at arrangement start, reminder time, or task deadline. Completed tasks, deleted entries/calendars, users without calendar access, and entries without a responsible user are not sent. Entries created/rescheduled into the past are marked as not requiring delivery. Changing future time/responsibility reschedules delivery; changes to description alone do not resend a delivered email. SMTP failures retry after 30 seconds. Emails already handed to SMTP cannot be recalled. Delivery is not guaranteed exactly once if the process crashes between SMTP acceptance and saving delivery status.

# Calendar access

Requires Bearer authentication. Rights are separate `read`, `edit`, and `audit` memberships; `edit` includes reading. Ownership is independent and cannot be transferred through these methods.

## GET /api/calendars/:calendar_id/members

**Description:** Calendar readers/editors/owner can list members. Returns `200` with `data` array: `id`, `login`, `email`, `permissions`, `is_owner`, `event_color`. Permission arrays show explicitly granted permissions; the owner has all three.

## PUT /api/calendars/:calendar_id/members/:user_id/permissions

**Description:** Only the owner can replace another confirmed user's entire permission set.

| Body field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `permissions` | Array of strings | Yes | Unique values from `read`, `edit`, `audit`; empty array revokes access |

Writes changed permission sets and their audit record in one transaction. An unchanged set produces no new audit entry. Owner permissions cannot be changed. Losing all read/edit permissions clears responsibility for that user's entries in this calendar. Returns common success fields.

## DELETE /api/calendars/:calendar_id/members/:user_id

**Description:** Only the owner can revoke all permissions, remove personal preferences, and invalidate that user's related invitations. The next request is checked against current permissions even if the JWT is still valid. Returns common success fields.

**Errors:** `400` invalid permissions/IDs or attempt to change the owner; `401` authentication unavailable; `403` forbidden action; `404` unavailable calendar/user.

# Invitations

## POST /api/calendars/:calendar_id/invitations

**Description:** The owner emails a seven-day invitation to a calendar. Requires Bearer authentication.

| Body field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `email` | String | Yes | Recipient address; registration can happen later |
| `permissions` | Array of strings | No | Nonempty subset of `read`, `edit`, `audit`; defaults to `["read"]` |

## POST /api/events/:event_id/invitations

**Description:** The owner or an event editor emails an invitation to view this event only. Requires Bearer authentication. Body: required `email` string. These emails are separate from scheduled responsibility notifications.

Both creation methods return common success fields; tokens are delivered by email, not returned in the response. Frontend link: `/invitations/:invite_token`. Errors: `400` invalid fields, `401` authentication unavailable, `403` forbidden action, `404` unavailable resource, `503` email failure.

## GET /api/invitations/:invite_token

**Description:** Public preview using the random token. Returns `200` with `data`: `kind` (`calendar`/`event`), `name`, `inviter`, recipient `email`, `permissions`, `expires_at`, `accepted`. Does not grant access or accept the invitation.

## POST /api/invitations/:invite_token/accept

**Description:** Requires a confirmed account whose email matches the recipient. No body. Calendar acceptance sets the invited permissions and writes the audit record; event acceptance grants read-only access to that event. Repeating an accepted invitation does not regrant revoked rights.

**Response (`200`):** Common success fields plus `data.calendar_id` and nullable `data.event_id`.

Preview/accept errors: `400` invalid token format; `401` authentication required for acceptance; `403` different recipient; `404` missing invitation or deleted target; `410` unaccepted invitation expired.

# Holidays

## GET /api/holidays

**Description:** Requires Bearer authentication. Retrieves national holidays from Nager.Date, cached in MongoDB for 24 hours. Holidays are read-only all-day entries in the frontend. If fetching fails, cached data can still be returned with `stale: true`; other calendars remain usable.

| Query parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `country` | String | No | ISO country code; defaults to the user's region |
| `year` | Number | No | 1900–2100; defaults to current UTC year |

**Response (`200`):** Common success fields, `country`, `year`, `stale`, and `data: [{ date: "YYYY-MM-DD", name, country }]`.

**Errors:** `400` invalid/unsupported country or year; `401` authentication unavailable; `503` source unavailable and no cache. Ukraine's Easter for 2026 is verified as April 12.

# Audit log

## GET /api/calendars/:calendar_id/audit-log

**Description:** Requires Bearer authentication and ownership or separate `audit` permission. Logs only permission changes at this stage; there are no public write/update/delete methods. A calendar invitation grant is attributed to the user who issued it.

| Query parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `page` | Number | No | Positive page number; default 1 |
| `limit` | Number | No | 1–100; default 50 |

**Response (`200`):** Common success fields; `page`, `limit`, `total`; `data` array with `id`, `calendar_id`, `actor`, `target_user` (user ID and login), `old_permissions`, `new_permissions`, `created_at`, newest first. Audit records survive calendar deletion; access to a deleted calendar's log is not exposed by this API.

**Errors:** `400` invalid ID/pagination; `401` authentication unavailable; `403` audit permission missing; `404` calendar missing.
