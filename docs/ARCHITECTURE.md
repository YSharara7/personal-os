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

## Security

- The server accepts connections from this laptop only, and every `/api/v1` request needs the token, which changes at each launch.
- There is no app password. The Windows login and disk encryption protect the data file.
- Database errors are logged without their values, so personal data stays out of the log.
- Planned: Google secrets go in Windows Credential Manager, never in files.

## Planned, not built

- Google Calendar owns events; PersonalOS keeps a local copy. Read-only first.
- Encrypted daily backups to a folder the user chooses.
