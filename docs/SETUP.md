# Setup

How to install, run and test on Windows. Run everything from the repo root in PowerShell, in a normal (not administrator) terminal.

## Requirements

- Git, Node 24 and pnpm
- [uv](https://docs.astral.sh/uv/), which also installs Python 3.13
- WebView2 runtime, included in Windows 11

## Get the code

```
git clone https://github.com/YSharara7/personal-os.git
```

## Build and install the app

```
powershell -ExecutionPolicy Bypass -File desktop\build.ps1
```

This installs PersonalOS for the current user and adds it to the Start menu. Run it again to update; your data is not touched. Add `-NoInstall` to only build it. The first build takes about two minutes.

## Move to a new laptop

1. Sign in to OneDrive and wait for `PersonalOS Backups` to appear.
2. Build and install the app, then open Backups.
3. Choose Restore on the newest backup and enter the password it was made with.
4. Choose a backup password, so this laptop makes backups too.

## Tests

```
uv run --directory backend pytest
pnpm --dir web test
pnpm --dir web build
```

The last command also type-checks the interface.

## Development with live reload

Use a separate data folder so you don't touch your real data:

```
$env:PERSONALOS_DATA_DIR = "$env:TEMP\personalos-dev"
$env:PERSONALOS_TOKEN = "dev"
uv run --directory backend uvicorn --factory app.main:create_app --reload
```

In a second terminal run `pnpm --dir web dev`, then open http://localhost:5173/#token=dev

## New migration

With the same `PERSONALOS_DATA_DIR` set, change the models, then run this and read the generated file:

```
uv run --directory backend alembic revision --autogenerate -m "describe the change"
```

## Secrets

The app needs none to build or run. Google Calendar is optional: create a desktop OAuth client in your own Google Cloud project and enter it in the app, which keeps it in Windows Credential Manager. Never commit secrets.
