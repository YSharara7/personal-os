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
| `GET /tasks` | List tasks: open ones first by due date and time, highest priority, then newest; then completed ones, latest first. `view` narrows it to `today`, `upcoming`, `overdue` (open tasks only) or `completed`, `tag` to one tag `project_id` to one project, and `due_from` and `due_to` to due dates in that range. Subtasks come inside their task, never on their own |
| `GET /tasks/counts` | Number of open tasks in `all`, `today`, `upcoming` and `overdue` |
| `POST /tasks` | Create: `title`, optional `project_id`, `milestone_id` (one of that project's), `due_on`, `due_time` and `repeat` (`daily`, `weekdays`, `weekly`, `monthly`, `yearly`; both need a date), `priority` (1 low, 2 medium, 3 high) and `tags` (names, created when new) |
| `POST /tasks/{id}/subtasks` | Add a subtask: `title` |
| `PATCH /tasks/{id}` | Change `title`, `completed`, `due_on`, `due_time`, `repeat`, `priority`, `project_id`, `milestone_id` or `tags`. Null clears all but the first two and `tags`; changing the project clears the milestone, and clearing the date clears the time and repeat. Completing a repeating task adds the next one, and undoing that takes it back unless it was changed; `tags` replaces the whole list. Subtasks only have `title` and `completed` |
| `DELETE /tasks/{id}` | Delete permanently, with its subtasks |
| `GET /tags` | Every tag in use, with its number of open tasks |
| `GET /projects` | All projects and classes, newest first, with task counts and `next_milestone` (the open one due first) but without notes |
| `GET /projects/deadlines` | Dated milestones and the last dates of projects and classes from `due_from` to `due_to`, except finished ones |
| `POST /projects` | Create: `name`, optional `icon` (an emoji) and `kind` (`project` or `class`, which can't change later) |
| `GET /projects/{id}` | One project with its `notes`, `milestones`, `parts` and `log_entries` |
| `PATCH /projects/{id}` | Change `name`, `icon`, `summary`, `status` (`planning`, `active`, `paused`, `done`), `deadline`, `notes`, or a class's `meeting_days` (0 is Monday), `starts_at`, `ends_at` and `location` |
| `DELETE /projects/{id}` | Delete with its milestones, parts, notes and log. Its tasks stay |
| `POST /projects/{id}/milestones` | Add a milestone: `title`, optional `due_on` |
| `PATCH /milestones/{id}` | Change `title`, `due_on` or `completed` |
| `DELETE /milestones/{id}` | Delete. Its tasks stay in the project |
| `POST /projects/{id}/parts` | Add a part: `name` |
| `PATCH /parts/{id}` | Change `name`, `quantity`, `unit_price_cents` (null clears it), `link` or `status` (`needed`, `ordered`, `here`) |
| `DELETE /parts/{id}` | Delete |
| `POST /projects/{id}/log-entries` | Add a log entry: `text`, `happened_on` |
| `PATCH /log-entries/{id}` | Change `text` or `happened_on` |
| `DELETE /log-entries/{id}` | Delete with its photos |
| `POST /log-entries/{id}/photos` | Add a photo. The body is a JPEG file, 5 MB at most |
| `GET /photos/{id}` | The JPEG file |
| `DELETE /photos/{id}` | Delete |
| `GET /habits` | All habits, oldest first, with `streak`, `longest_streak` and `done_on`, the days done in the last 26 weeks |
| `POST /habits` | Create: `name`, optional `days` (weekdays it is planned for, 0 is Monday; every day by default). It gets the next color |
| `PATCH /habits/{id}` | Change `name`, `days`, `color` or `on_home` (at most 6 habits) |
| `DELETE /habits/{id}` | Delete with its history |
| `PUT /habits/{id}/logs/{date}` | Mark a day as done. Not possible for a day to come |
| `DELETE /habits/{id}/logs/{date}` | Mark a day as not done |
| `GET /goals` | All goals: open ones first, then by date |
| `POST /goals` | Create: `title`, optional `due_on` |
| `PATCH /goals/{id}` | Change `title`, `due_on` or `completed` |
| `DELETE /goals/{id}` | Delete |
| `GET /weights` | Every weight, oldest first |
| `PUT /weights/{date}` | Save the weight of a day: `pounds`. Replaces an earlier one. Not possible for a day to come |
| `DELETE /weights/{date}` | Delete the weight of a day |
| `GET /weight-goal` | The goal, or null |
| `PUT /weight-goal` | Set it: `pounds`, optional `reach_by` |
| `DELETE /weight-goal` | Delete it |
| `GET /workouts` | Workouts with their exercises, latest first |
| `POST /workouts` | Create: `name`, `done_on` (not a day to come), optional `minutes` and `exercises` (each with `name`, `sets`, `reps` and optional `pounds`) |
| `PUT /workouts/{id}` | Replace a workout and its exercises |
| `DELETE /workouts/{id}` | Delete with its exercises |
| `GET /calendar` | Google Calendar status: `connected`, `can_send` (may also send to Google), `connecting`, `synced_at`, `error` and `sign_in_ended` (the user must sign in again) |
| `POST /calendar/connect` | Open Google's sign-in in the browser: `client_id`, `client_secret`, or no body to sign in again with the stored client. Poll the status until `connecting` is false |
| `POST /calendar/sync` | Copy the events now, and send what changed |
| `DELETE /calendar/connection` | Disconnect, and delete the copied events and the PersonalOS calendar in Google. Also cancels a sign-in |
| `GET /calendar/events` | Events on any day from `due_from` to `due_to` |
| `GET /user` | `name` of the Windows account, for the greeting |
| `GET /backups` | Backup status and the saved backups, newest first |
| `POST /backups` | Back up now |
| `PUT /backups/password` | Set the `password` for new backups (10 characters or more), then back up |
| `POST /backups/{name}/restore` | Replace all data with a backup, using its `password` |
