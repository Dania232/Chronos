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

## calendars: registration fields

| Field | Type | Purpose |
|---|---|---|
| `_id` | ObjectId | Calendar identifier. |
| `owner_id` | ObjectId, required | Reference to `users._id`. |
| `name` | String, required | Initial main-calendar name: `My calendar`. |
| `is_main` | Boolean, default `false` | `true` for the automatically created main calendar. |
| `created_at` | Date, default current time | Creation time. |

Index: unique `owner_id` restricted to documents where `is_main: true`, preventing multiple main calendars for one user. Other calendar fields will be added separately.

MongoDB references do not enforce foreign keys. Creating a user and their main calendar uses a transaction; Docker configures a single-node replica set (`rs0`) to support it. This enables transactions, not database high availability.
