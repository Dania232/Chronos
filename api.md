# Authentication

## POST /api/auth/register

## POST /api/auth/register/:confirm_token

## POST /api/auth/login

## POST /api/auth/logout

## POST /api/auth/password-reset

## POST /api/auth/password-reset/:confirm_token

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
