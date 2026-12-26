from alembic import context

import app.modules.calendar.models  # noqa: F401  (registers the tables)
import app.modules.goals.models  # noqa: F401
import app.modules.habits.models  # noqa: F401
import app.modules.home.models  # noqa: F401
import app.modules.projects.models  # noqa: F401
import app.modules.settings.models  # noqa: F401
import app.modules.sleep.models  # noqa: F401
import app.modules.tasks.models  # noqa: F401
from app.core.db import Base, make_engine

engine = context.config.attributes.get("engine") or make_engine()
with engine.connect() as connection:
    # SQLite can't alter most columns in place; batch mode rebuilds the table instead.
    context.configure(connection=connection, target_metadata=Base.metadata, render_as_batch=True)
    with context.begin_transaction():
        context.run_migrations()
