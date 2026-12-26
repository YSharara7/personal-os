# Architecture

How the system fits together.

## Overview

One Windows process, one user, one laptop:

1. `desktop/main.py` creates a random token, updates the database schema, and starts FastAPI on `127.0.0.1` with a free port.
2. It opens a WebView2 window (pywebview) on that address, passing the token after the `#` in the URL.
3. The React interface in that window calls `/api/v1` with the token.
4. FastAPI reads and writes one SQLite file. Closing the window stops the server.

## Parts

| Folder | Responsibility |
|---|---|
| `backend/app/core` | Database engine, base model, migrations at startup |
| `backend/app/modules/<name>` | One feature: `models.py`, `schemas.py`, `routes.py` |
| `backend/app/main.py` | Builds the app, checks the token, registers modules |
| `backend/migrations` | Alembic schema changes |
| `web/` | React, TypeScript and Tailwind interface, built by Vite |
| `desktop/` | Window launcher, and `build.ps1` to package and install |

To add a module: create its folder, register its router in `app/main.py`, import its models in `migrations/env.py`, and add a migration.

## Where data lives

- `%LOCALAPPDATA%\PersonalOS`: `personalos.db` and `personalos.log`. `PERSONALOS_DATA_DIR` overrides it for development and tests.
- `%LOCALAPPDATA%\Programs\PersonalOS`: the installed app. Safe to delete and rebuild.

- `OneDrive\PersonalOS Backups`: encrypted backups. With `PERSONALOS_DATA_DIR` set, they go in its `backups` folder instead.

## Backups

- `app/modules/backups` checks every hour while the app is open and backs up if there is none from today. Each file is read back and decrypted before it counts.
- Restoring first updates and checks the backup in a temporary copy, then saves the current data as `before-restore-<time>.db` in the data folder (not encrypted, like the live database), then replaces the live data.

## Google Calendar

- Google Calendar owns events; PersonalOS keeps a local copy of the main calendar (`app/modules/calendar`), refreshed every 15 minutes while the app is open. If a sync fails, the last copy stays.
- It also keeps a calendar named PersonalOS in the user's Google account, with dated tasks, active classes, milestones and deadlines (`outgoing.py`). Each sync compares it with the database and sends only the differences, a few seconds after a change. PersonalOS owns those events, so edits to them in Google don't come back. Events the user adds to that calendar are left alone.
- The user signs in with their normal browser, which returns to a temporary address on this laptop (OAuth with PKCE). The client belongs to the user's own Google project.

## Security

- The server accepts connections from this laptop only, and every `/api/v1` request needs the token, which changes at each launch.
- There is no app password. The Windows login and disk encryption protect the data file.
- Database errors are logged without their values, so personal data stays out of the log.
- The backup key is in Windows Credential Manager, never in a file. So are the Google client and refresh token.
