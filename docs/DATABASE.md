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
| `repeat` | text, nullable | `daily`, `weekdays`, `weekly`, `monthly` or `yearly`. Needs `due_on`. Only the open task of a series has it |
| `repeat_anchor` | date, nullable | The due date the series counts from, so the 31st stays the 31st after February |
| `repeated_from_id` | task id, nullable | The completed task this one follows |
| `parent_id` | task id, nullable | Set on subtasks, one level deep. Deleting a task deletes its subtasks |
| `project_id` | project id, nullable | Cleared when the project is deleted |
| `milestone_id` | milestone id, nullable | Always a milestone of the same project, checked by the API |

### projects

| Column | Type | Notes |
|---|---|---|
| `name`, `icon`, `summary` | text | `icon` is an emoji; `summary` may be empty |
| `status` | text | `planning`, `active`, `paused` or `done`, checked by the API |
| `deadline` | date, nullable | For a class, its last day |
| `kind` | text | `project` or `class` |
| `meeting_days`, `starts_at`, `ends_at`, `location` | JSON list, times, text | When and where a class meets. Weekdays are numbers, 0 is Monday |
| `notes` | JSON | The page's text as a list of BlockNote blocks |

Progress is not stored: it is counted from the project's tasks.

### milestones

`project_id` (deleted with the project), `title`, `due_on` and `completed_at`.

### parts

`project_id` (deleted with the project), `name`, `quantity`, `unit_price_cents` (nullable), `currency` (always `USD` for now), `link` and `status` (`needed`, `ordered` or `here`).

### log_entries and photos

A log entry has `project_id`, `happened_on` and `text`. A photo has `log_entry_id` and `data`, a JPEG file. Both are deleted with their parent.

### tags

`name` is unique, ignoring case. `task_tags` links tags to tasks. A tag is deleted when no task uses it.

### habits and habit_logs

A habit has `name`, `color`, `on_home` (whether the home page shows it, at most 6) and `days`, a JSON list of the weekdays it is planned for (0 is Monday). `habit_logs` has one row per habit and day done (`habit_id`, `done_on`), deleted with the habit. Streaks are calculated, not stored.

### goals

`title`, `due_on` (nullable) and `completed_at`.

### home_layouts

One row, once the user moves a card on the home page. `columns` is JSON: the names of the cards in the left, middle and right column.

### settings

One row, once the user changes a setting: `theme` (`system`, `light` or `dark`), `name` (empty means the Windows account's), `show_quote`, `reminders_on`, `remind_at` and `sleep_goal_minutes`.

### sleeps

A copy of the sleeps in Google Health: `started_at`, `ended_at`, `is_main` (not a nap), `minutes_asleep`, and `minutes_deep`, `minutes_rem` and `minutes_light` (null without stages). Every sync replaces the last 30 days. The energy estimate is calculated, not stored.

### calendar_events

A copy of the main Google calendar, from 90 days back to 400 days ahead: `title`, `location`, `link`, `starts_on`, `ends_on` (the last day), and `starts_at` and `ends_at`, which are null for whole days. Local time. Every sync replaces all rows.

## Planned tables

- **MVP:** `settings`
- **Then:** `attachments`, `links`
- **Finance:** `accounts`, `transactions`, `categories`, `budgets`, `subscriptions`
