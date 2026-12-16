# Chronos

A shared calendar for arrangements, reminders, and tasks. Create separate calendars, choose colors, invite people by email, and control read, edit, and audit-log access.

Built with React, Vite, FullCalendar, Node.js, Express, MongoDB/Mongoose, and Docker. FullCalendar provides the calendar grid, date navigation, overlap layout, and dragging; application data, permissions, invitations, and email scheduling are implemented in the backend.

## Requirements and launch

Install Docker Engine/Desktop and Docker Compose. No host Node.js or MongoDB installation is required for the containerized launch.

```sh
git clone git@github.com:Dania232/Chronos.git
cd Chronos
cp .env.example .env
```

Replace `JWT_SECRET` in `.env` with a long random secret, then run:

```sh
docker compose up --build -d
```

- Application: http://localhost:8080
- Local email inbox: http://localhost:8025

Register with a country code, such as `UA`, and an IANA time zone, such as `Europe/Kyiv`. Open the confirmation email in Mailpit, follow its link, and click the confirmation button. Then sign in. There is no global administrator or preconfigured account.

`APP_URL` must match the application address you use, so email links return to the same browser origin. Ports are configurable through `.env`. Default port bindings are local-only. MongoDB and the backend have no published host ports.

## Screenshots

![Calendar and overlapping events](docs/screenshots/calendar-desktop.png)

![Permission-change audit](docs/screenshots/audit-desktop.png)

![Mobile interface](docs/screenshots/calendar-mobile.png)

## Using the application

- Registration creates a main calendar that cannot be hidden or deleted. Additional calendars can be created, edited, hidden personally, and deleted by their owner.
- Use the creation button for a separate event page, or click empty calendar space for a dialog. Meetings have start/end times; reminders have a scheduled time; tasks have a deadline and completion checkbox.
- Calendar owners can assign a responsible participant. That person receives email at meeting start, reminder time, or an unfinished task's deadline. The server checks every five seconds and retries temporary mail failures.
- Calendar settings let each participant choose their authored events' color. An individual event color overrides the author's choice, which overrides the calendar's base color.
- Invite people from calendar access settings or an event's details. Recipients register if needed, confirm their email, sign in with the invited email, and accept the invitation. Event-only invitations do not expose the rest of the calendar.
- Rights are independent lists: read, edit (including reading), and audit-log access. Only the owner changes permissions or calendar metadata. Changes are synchronized by polling every five seconds.
- National holidays are fetched from Nager.Date and cached. Holiday visibility, event-type filtering, and text search are available in the calendar. Search covers the visible date period. Year, month, week, and day views are available.

## Email configuration

By default Mailpit receives messages locally; it **does not deliver them to real external inboxes**. For real delivery, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and a sender allowed by your provider in `MAIL_FROM`, then recreate the backend:

```sh
docker compose up -d backend
```

`SMTP_SECURE=true` means implicit TLS, typically port 465. With `false`, Nodemailer can upgrade using STARTTLS when offered, typically port 587. Production delivery depends on the selected provider's authentication and sender policies.

## Backup and recovery

The backend creates compressed data/index snapshots every hour in `backups/`, retaining the latest 24. Changes after the snapshot are buffered in backend RAM using MongoDB change streams. The snapshot uses Extended JSON to preserve ObjectIds and Dates. MongoDB runs as a single-node replica set to support transactions and change streams; this is not a highly available cluster.

```sh
docker compose exec backend npm run backup
docker compose exec backend npm run backup:status
```

After database deletion, while the same backend process is still alive:

```sh
docker compose exec backend npm run restore
```

Restore replaces application collections with the latest snapshot plus buffered changes. Maintenance is accessible only through an internal Unix socket, not public HTTP routes. Database/collection removal pauses automatic backups and normal API requests until recovery. A recovery check was performed against a separate disposable database, not the working application database.

A backend restart loses the RAM buffer. Disk snapshots remain; backups on the same physical disk do not protect against losing that disk. Do not use `docker compose down -v` if you want to retain the MongoDB volume. Scheduled SMTP delivery cannot guarantee exactly once across a process crash after SMTP acceptance.

## Structure and commands

```text
frontend/          React frontend and its Dockerfile
backend/           API, models, scheduled jobs, maintenance CLI, Dockerfile
infra/nginx/       Nginx configuration
compose.yaml       Frontend, backend, MongoDB, Mailpit
backups/           Private local backups, excluded from Git
```

```sh
docker compose logs -f backend
docker compose down
```

The backend and frontend use separate lock-files and `npm ci` in their Docker builds. Local frontend development: `cd frontend`, `npm ci`, `npm run dev`; its default API proxy expects a backend on host port 3000. The Compose launch is the supported complete setup; backend port 3000 is intentionally not published by default.

## Documentation

- [Functional requirements](functional-requirements.md)
- [API](api.md)
- [Database model](database.md)
- [Assignments and scheduled emails](event-assignments.md)
- [Nonfunctional requirements and scope](plan.md)
- [Development and verification](docs/development.md)
- [Presentation checklist](docs/demo.md)
- [LinkedIn draft](docs/share-draft.md), to review and publish manually

Third-party licenses: [FullCalendar](docs/licenses/FullCalendar-MIT.txt), [React](docs/licenses/React-MIT.txt). Bundled frontend dependency notices are included in `frontend/public/THIRD-PARTY-LICENSES.txt` and served at `/THIRD-PARTY-LICENSES.txt`. Other dependencies retain their respective licenses. The project does not claim SOC 2 compliance. MCP is deferred.
