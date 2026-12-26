import asyncio
import getpass
import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.staticfiles import StaticFiles

from app.core.db import make_engine, migrate
from app.modules.backups.routes import router as backups_router
from app.modules.backups.service import back_up_if_due
from app.modules.calendar import service as calendar
from app.modules.calendar.routes import router as calendar_router
from app.modules.goals.routes import router as goals_router
from app.modules.habits.routes import router as habits_router
from app.modules.home.routes import router as home_router
from app.modules.projects.build_routes import router as build_router
from app.modules.projects.routes import milestones_router
from app.modules.projects.routes import router as projects_router
from app.modules.reminders import service as reminders
from app.modules.sleep.routes import router as sleep_router
from app.modules.tasks.routes import router as tasks_router
from app.modules.tasks.routes import tags_router

bearer = HTTPBearer(auto_error=False)


def require_token(
    request: Request, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]
) -> None:
    given = credentials.credentials if credentials else ""
    if not secrets.compare_digest(given.encode(), request.app.state.token.encode()):
        raise HTTPException(401, "Missing or wrong token")


async def notice_change(request: Request) -> None:
    """What the calendar shows may have changed, so the reminders and Google's copy are updated soon."""
    if request.method != "GET":
        request.app.state.calendar_changed.set()


@asynccontextmanager
async def lifespan(app: FastAPI):
    async def back_up_daily():
        while True:
            await asyncio.to_thread(back_up_if_due, app)
            await asyncio.sleep(3600)

    async def sync_calendar():
        changed: asyncio.Event = app.state.calendar_changed
        while True:
            changed.clear()
            await asyncio.to_thread(reminders.update, app)
            await asyncio.to_thread(calendar.sync, app)
            try:
                await asyncio.wait_for(changed.wait(), 900)
                await asyncio.sleep(3)  # several quick changes are sent together
            except TimeoutError:
                pass

    tasks = [asyncio.create_task(back_up_daily()), asyncio.create_task(sync_calendar())]
    await asyncio.sleep(0)  # lets the first check start even if the app closes right away
    yield
    for task in tasks:
        task.cancel()


def create_app(token: str | None = None, web_dir: Path | None = None) -> FastAPI:
    """Without a token argument, PERSONALOS_TOKEN must be set (used in development)."""
    token = token or os.environ["PERSONALOS_TOKEN"]
    if not token:
        raise ValueError("token must not be empty")
    app = FastAPI(title="PersonalOS", lifespan=lifespan)
    app.state.token = token
    app.state.engine = make_engine()
    app.state.backup_error = None
    app.state.calendar = calendar.State()
    app.state.calendar_changed = asyncio.Event()
    # What Windows was last given. None until the first time.
    app.state.reminders = None
    migrate(app.state.engine)

    api = APIRouter(prefix="/api/v1", dependencies=[Depends(require_token)])
    on_calendar = [Depends(notice_change)]
    api.include_router(tasks_router, dependencies=on_calendar)
    api.include_router(tags_router)
    api.include_router(projects_router, dependencies=on_calendar)
    api.include_router(milestones_router, dependencies=on_calendar)
    api.include_router(build_router)
    api.include_router(habits_router)
    api.include_router(goals_router)
    api.include_router(home_router)
    api.include_router(calendar_router)
    api.include_router(sleep_router)
    api.include_router(backups_router)

    @api.get("/user", tags=["user"])
    def read_user() -> dict[str, str]:
        """The Windows account name, for the greeting."""
        return {"name": getpass.getuser()}

    app.include_router(api)

    if web_dir:
        app.mount("/", StaticFiles(directory=web_dir, html=True))
    return app
