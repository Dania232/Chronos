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

## GET /api/users/me

## PATCH /api/users/me

# Calendars

## GET /api/calendars

## POST /api/calendars

## GET /api/calendars/:calendar_id

## PATCH /api/calendars/:calendar_id

## DELETE /api/calendars/:calendar_id

## PATCH /api/calendars/:calendar_id/preferences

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
