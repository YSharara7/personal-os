import os
import uuid
from datetime import UTC, datetime
from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi import Request
from sqlalchemy import DateTime, Engine, TypeDecorator, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column

# backend/ in the repo; the bundle root in the packaged app.
ROOT = Path(__file__).parents[2]


def utcnow() -> datetime:
    return datetime.now(UTC)


class UtcDateTime(TypeDecorator):
    """SQLite drops time zones, so store UTC and put the zone back on read."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("datetime must have a time zone")
        return value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value, dialect):
        return None if value is None else value.replace(tzinfo=UTC)


class Base(DeclarativeBase):
    """Every main table gets an id and timestamps."""

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow, onupdate=utcnow)


def data_dir() -> Path:
    override = os.environ.get("PERSONALOS_DATA_DIR")
    path = Path(override) if override else Path(os.environ["LOCALAPPDATA"]) / "PersonalOS"
    path.mkdir(parents=True, exist_ok=True)
    return path


def make_engine(path: Path | None = None) -> Engine:
    """The live database, unless another file is given."""
    # hide_parameters keeps personal data out of error messages and logs.
    engine = create_engine(f"sqlite:///{path or data_dir() / 'personalos.db'}", hide_parameters=True)

    @event.listens_for(engine, "connect")
    def set_pragmas(connection, _):
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA journal_mode = WAL")

    return engine


def migrate(engine: Engine) -> None:
    config = Config()
    config.set_main_option("script_location", str(ROOT / "migrations"))
    config.attributes["engine"] = engine
    command.upgrade(config, "head")


def get_session(request: Request):
    with Session(request.app.state.engine) as session:
        yield session
