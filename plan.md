## Nonfunctional requirements

- **Access audit:** the server automatically records who granted or revoked which calendar permission, for whom, and when. Covers API and MCP operations through shared logic. Only the owner and explicitly authorized users can read the log; entries cannot be modified through the API. Verification: change permissions and check the log.
- **Recoverability:** MongoDB backups every hour on disk (latest 24 retained), with subsequent changes retained in memory. Verification: delete a separate test database and restore it while keeping the server process running. If the process is lost, changes held only in memory are lost.

## Initial scope and future extensions

- Initially: the owner manages access; separate user lists grant read, edit, and audit-log access. Edit access includes reading, creating, updating, and deleting arrangements, reminders, and tasks.
- Later: audit changes to calendars and their entries; split edit access into separate permissions to create, update, and delete own or any entries.
- MCP is deferred. Controls are informed by SOC 2 criteria; no claim of SOC 2 compliance.
