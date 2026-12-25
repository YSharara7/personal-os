# API

REST under `/api/v1`. While the app runs, `/docs` on its address shows the full generated reference.

## Conventions

- Every `/api/v1` request needs `Authorization: Bearer <token>`. The token changes at each launch; permanent API keys are not built yet.
- Request bodies are validated, and unknown fields are rejected.
- Errors are FastAPI's format: `{"detail": ...}`, a message or, for a 422, a list of problems.
- Lists take `limit` (default 100, maximum 500) and `offset`.
- Times are ISO 8601 in UTC. Calendar dates (`due_on`, `YYYY-MM-DD`) and clock times (`due_time`, `HH:MM`) are in the laptop's local time.

## Endpoints

| Method and path | Does |
|---|---|
| `GET /tasks` | List tasks: open ones first by due date and time, highest priority, then newest; then completed ones, latest first. `view` narrows it to `today`, `upcoming`, `overdue` (open tasks only) or `completed`, and `tag` to one tag. Subtasks come inside their task, never on their own |
| `GET /tasks/counts` | Number of open tasks in `all`, `today`, `upcoming` and `overdue` |
| `POST /tasks` | Create: `title`, optional `due_on`, `due_time` (needs a date), `priority` (1 low, 2 medium, 3 high) and `tags` (names, created when new) |
| `POST /tasks/{id}/subtasks` | Add a subtask: `title` |
| `PATCH /tasks/{id}` | Change `title`, `completed`, `due_on`, `due_time`, `priority` or `tags`. Null clears the date, time and priority, and clearing the date clears the time; `tags` replaces the whole list. Subtasks only have `title` and `completed` |
| `DELETE /tasks/{id}` | Delete permanently, with its subtasks |
| `GET /tags` | Every tag in use, with its number of open tasks |
| `GET /backups` | Backup status and the saved backups, newest first |
| `POST /backups` | Back up now |
| `PUT /backups/password` | Set the `password` for new backups (10 characters or more), then back up |
| `POST /backups/{name}/restore` | Replace all data with a backup, using its `password` |
