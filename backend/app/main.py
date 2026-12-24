import os
import secrets
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.staticfiles import StaticFiles

from app.core.db import make_engine, migrate
from app.modules.tasks.routes import router as tasks_router

bearer = HTTPBearer(auto_error=False)


def require_token(
    request: Request, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]
) -> None:
    given = credentials.credentials if credentials else ""
    if not secrets.compare_digest(given.encode(), request.app.state.token.encode()):
        raise HTTPException(401, "Missing or wrong token")


def create_app(token: str | None = None, web_dir: Path | None = None) -> FastAPI:
    """Without a token argument, PERSONALOS_TOKEN must be set (used in development)."""
    token = token or os.environ["PERSONALOS_TOKEN"]
    if not token:
        raise ValueError("token must not be empty")
    app = FastAPI(title="PersonalOS")
    app.state.token = token
    app.state.engine = make_engine()
    migrate(app.state.engine)

    api = APIRouter(prefix="/api/v1", dependencies=[Depends(require_token)])
    api.include_router(tasks_router)
    app.include_router(api)

    if web_dir:
        app.mount("/", StaticFiles(directory=web_dir, html=True))
    return app
