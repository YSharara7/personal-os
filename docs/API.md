# API

REST under `/api/v1`. While the app runs, `/docs` on its address shows the full generated reference.

## Conventions

- Every `/api/v1` request needs `Authorization: Bearer <token>`. The token changes at each launch; permanent API keys are not built yet.
- Request bodies are validated, and unknown fields are rejected.
- Errors are FastAPI's format: `{"detail": ...}`, a message or, for a 422, a list of problems.
- Lists take `limit` (default 100, maximum 500) and `offset`.
- Dates and times are ISO 8601 in UTC.

## Endpoints

| Method and path | Does |
|---|---|
| `GET /tasks` | List tasks, open ones first, then newest first |
| `POST /tasks` | Create: `title` |
| `PATCH /tasks/{id}` | Change `title` or `completed` |
| `DELETE /tasks/{id}` | Delete permanently |
