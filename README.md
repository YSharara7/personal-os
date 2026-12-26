# PersonalOS

A Windows app that keeps my tasks, classes, projects, habits, goals and calendar on one map, with all of its data stored on my own laptop.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/home-dark.png">
  <img src="docs/images/home.png" alt="The home page: a map with cards for tasks, calendar, projects, habits, classes and backups around a greeting, upcoming exams and goals">
</picture>

*Every picture on this page uses made-up data.*

## Why

I wanted one place for my tasks, classes, engineering projects and habits that I would open every day. It had to work without an account, and the data had to stay mine.

## From sidebars to a map

The first version was a sidebar that switched between lists. It worked, but it felt monotone and robotic, and I only ever saw one section at a time.

So the home page became a map. Each section is a place on it that already shows what matters today. Clicking a card zooms into that section, and going home zooms back out. Every section keeps its own icon and color, so I always know where I am. The result feels smoother and more familiar.

![The app opens with the greeting and goals, the map appears, a task is added by typing "Buy batteries today at 6pm", and the view zooms into projects and back](docs/images/tour.webp)

## What it does

- **Tasks** with subtasks, tags, priorities and repeats. Typing "Buy batteries today at 6pm" sets the date and time.
- **Projects** with milestones, a parts list with prices, notes, and a build log with photos.
- **Classes** with a weekly schedule. Exams show up on the home page two weeks ahead, and assignments two days ahead.
- **Habits** with planned days, streaks and a 26-week history.
- **Calendar** that shows tasks, classes and deadlines together, and syncs with Google Calendar.
- **Backups** that are encrypted, made daily and can be restored in the app.

| Calendar | Project page |
|---|---|
| ![A month with tasks, classes and deadlines in different colors](docs/images/calendar.png) | ![A weather station project with its status, deadline, milestones and tasks](docs/images/project.png) |
| **Habits** | **Class page** |
| ![Four habits with streaks and a grid of the last 26 weeks](docs/images/habits.png) | ![A linear algebra class with its schedule, exams and tasks](docs/images/class.png) |

## How it works

```mermaid
flowchart LR
    W[Desktop window<br>pywebview] --> UI[Interface<br>React, TypeScript]
    UI -->|REST + launch token| API[Local server<br>FastAPI]
    API --> DB[(SQLite)]
    API --> B[Encrypted backups]
    API <-->|OAuth| G[Google Calendar]
```

Some parts that were interesting to solve:

- **A web interface without an open door.** The server only accepts connections from the same laptop, on a random free port. Every data request also needs a token that changes at each launch, so a website or another program can't simply call it. See [`main.py`](backend/app/main.py).
- **Backups that are proven to work.** Each backup is encrypted with AES-256-GCM, using a key derived from a password with scrypt. It is read back and decrypted before it counts. Restoring checks the backup in a temporary copy first and saves the current data before replacing it. See [`backups/service.py`](backend/app/modules/backups/service.py).
- **Dates typed as plain words.** A small parser reads dates, times and weekdays from a task's title and shows what it understood before saving. See [`typedDate.ts`](web/src/typedDate.ts).
- **Repeating tasks that don't drift.** A task due on the 31st moves to the 28th in February, then returns to the 31st in March. See [`repeat.py`](backend/app/modules/tasks/repeat.py).
- **Calendar sync that only sends differences.** The app compares its own calendar in Google with the database and sends only what changed. Events I add there by hand are left alone. See [`calendar/outgoing.py`](backend/app/modules/calendar/outgoing.py).

The backend has 99 automated tests, and the interface logic has 46.

## Built with

Python 3.13, FastAPI, SQLAlchemy, Alembic and SQLite · React, TypeScript, Tailwind CSS and Vite · pywebview and PyInstaller

## Read more

[Architecture](docs/ARCHITECTURE.md) · [Database](docs/DATABASE.md) · [API](docs/API.md) · [Build and run it](docs/SETUP.md)
