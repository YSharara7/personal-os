# Database

Data principles, schema and migration rules.

**Status:** SQLite through SQLAlchemy, with Alembic migrations that run when the app starts.

## Principles

- Each fact has one source of truth. Store derived data only when there is a measured need.
- Let the database enforce its rules: foreign keys, unique constraints, not-null.
- Every main table inherits `Base`: `id` (UUID), `created_at`, `updated_at`.
- Store timestamps in UTC with `UtcDateTime`. Store the time zone too when local time matters.
- Store money as whole cents plus a currency.
- Missing health data stays missing. It is never zero.
- Imported rows keep their source and external ID, unique together, to block duplicates.
- Writes that must succeed together share a transaction.
- Change the schema only through migrations committed to Git. A test checks that they match the models.
- Back up data before a destructive migration.

## Schema

### tasks

| Column | Type | Notes |
|---|---|---|
| `title` | text | 1 to 500 characters, checked by the API |
| `completed_at` | UTC datetime, nullable | Null means open |
| `due_on` | date, nullable | A calendar day with no time or zone |
| `due_time` | time, nullable | Clock time on the laptop, without a zone. Needs `due_on` |
| `priority` | integer, nullable | 1 low, 2 medium, 3 high, checked by the API. Null means none |
| `parent_id` | task id, nullable | Set on subtasks, one level deep. Deleting a task deletes its subtasks |

### tags

`name` is unique, ignoring case. `task_tags` links tags to tasks. A tag is deleted when no task uses it.

## Planned tables

- **MVP:** `projects`, `habits`, `habit_logs`, `journal_entries`, `settings`
- **Then:** `goals`, `milestones`, `calendar_events`, `attachments`, `links`
- **Health:** `metrics`, `measurements`, `sleep_sessions`, `exercises`, `workouts`, `workout_sets`
- **Finance:** `accounts`, `transactions`, `categories`, `budgets`, `subscriptions`
