# API

REST under `/api/v1`. While the app runs, `/docs` on its address shows the full generated reference.

## Conventions

- Every `/api/v1` request needs `Authorization: Bearer <token>`. The token changes at each launch; permanent API keys are not built yet.
- Request bodies are validated, and unknown fields are rejected.
- Errors are FastAPI's format: `{"detail": ...}`, a message or, for a 422, a list of problems.
- Lists take `limit` (default 100, maximum 500) and `offset`.
- Times are ISO 8601 in UTC. Calendar dates (`due_on`) are `YYYY-MM-DD` in the laptop's local time.

## Endpoints

| Method and path | Does |
|---|---|
| `GET /tasks` | List tasks: open ones first by due date, highest priority, then newest; then completed ones, latest first. `view` narrows it to `today`, `upcoming`, `overdue` (open tasks only) or `completed` |
| `GET /tasks/counts` | Number of open tasks in `all`, `today`, `upcoming` and `overdue` |
| `POST /tasks` | Create: `title`, optional `due_on` and `priority` (1 low, 2 medium, 3 high) |
| `PATCH /tasks/{id}` | Change `title`, `completed`, `due_on` or `priority`. Null clears the last two |
| `DELETE /tasks/{id}` | Delete permanently |
| `GET /backups` | Backup status and the saved backups, newest first |
| `POST /backups` | Back up now |
| `PUT /backups/password` | Set the `password` for new backups (10 characters or more), then back up |
| `POST /backups/{name}/restore` | Replace all data with a backup, using its `password` |
