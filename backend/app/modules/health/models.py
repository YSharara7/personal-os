import uuid
from datetime import date

from sqlalchemy import ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base


class Weight(Base):
    __tablename__ = "weights"

    # One a day. Weighing in again replaces it.
    measured_on: Mapped[date] = mapped_column(unique=True)
    pounds: Mapped[float]


class WeightGoal(Base):
    """At most one row."""

    __tablename__ = "weight_goals"

    pounds: Mapped[float]
    reach_by: Mapped[date | None]


class Workout(Base):
    __tablename__ = "workouts"

    name: Mapped[str]
    done_on: Mapped[date] = mapped_column(index=True)
    minutes: Mapped[int | None]
    exercises: Mapped[list["WorkoutExercise"]] = relationship(
        order_by="WorkoutExercise.position", cascade="all, delete-orphan", lazy="selectin"
    )


class WorkoutExercise(Base):
    """One exercise of a workout, such as 3 sets of 10 squats at 135 lb."""

    __tablename__ = "workout_exercises"

    workout_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workouts.id", ondelete="CASCADE"), index=True)
    position: Mapped[int]
    name: Mapped[str]
    sets: Mapped[int]
    reps: Mapped[int]
    # Null when no weight is used.
    pounds: Mapped[float | None]
