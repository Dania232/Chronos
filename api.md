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

**Description:** Confirms the email address and consumes the token. Required before signing in. GET does not confirm the account.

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

**Description:** Sends a password recovery token valid for one hour. Returns the same success response for an unknown email.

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

## GET /api/calendars/:calendar_id/events

## POST /api/calendars/:calendar_id/events

## GET /api/events/:event_id

## PATCH /api/events/:event_id

## DELETE /api/events/:event_id

# Calendar access

## GET /api/calendars/:calendar_id/members

## PUT /api/calendars/:calendar_id/members/:user_id/permissions

## DELETE /api/calendars/:calendar_id/members/:user_id

# Invitations

## POST /api/calendars/:calendar_id/invitations

## POST /api/events/:event_id/invitations

## GET /api/invitations/:invite_token

## POST /api/invitations/:invite_token/accept

# Holidays

## GET /api/holidays

# Audit log

## GET /api/calendars/:calendar_id/audit-log
