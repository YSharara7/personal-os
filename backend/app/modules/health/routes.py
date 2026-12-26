import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.modules.health.models import Weight, WeightGoal, Workout, WorkoutExercise
from app.modules.health.schemas import PastDay, WeightGoalIn, WeightGoalOut, WeightIn, WeightOut, WorkoutIn, WorkoutOut

router = APIRouter(tags=["health"])
Db = Annotated[Session, Depends(get_session)]


@router.get("/weights", response_model=list[WeightOut])
def list_weights(db: Db):
    """All of them, oldest first, because the chart shows the whole history."""
    return db.scalars(select(Weight).order_by(Weight.measured_on)).all()


@router.put("/weights/{measured_on}", response_model=WeightOut)
def save_weight(measured_on: PastDay, body: WeightIn, db: Db):
    weight = db.scalar(select(Weight).where(Weight.measured_on == measured_on))
    if weight is None:
        weight = Weight(measured_on=measured_on)
        db.add(weight)
    weight.pounds = body.pounds
    db.commit()
    return weight


@router.delete("/weights/{measured_on}", status_code=204)
def delete_weight(measured_on: PastDay, db: Db):
    db.execute(delete(Weight).where(Weight.measured_on == measured_on))
    db.commit()


@router.get("/weight-goal", response_model=WeightGoalOut | None)
def read_weight_goal(db: Db):
    return db.scalar(select(WeightGoal))


@router.put("/weight-goal", response_model=WeightGoalOut)
def save_weight_goal(body: WeightGoalIn, db: Db):
    goal = db.scalar(select(WeightGoal))
    if goal is None:
        goal = WeightGoal()
        db.add(goal)
    goal.pounds, goal.reach_by = body.pounds, body.reach_by
    db.commit()
    return goal


@router.delete("/weight-goal", status_code=204)
def delete_weight_goal(db: Db):
    db.execute(delete(WeightGoal))
    db.commit()


def get_workout(workout_id: uuid.UUID, db: Db) -> Workout:
    workout = db.get(Workout, workout_id)
    if workout is None:
        raise HTTPException(404, "Workout not found")
    return workout


FoundWorkout = Annotated[Workout, Depends(get_workout)]


def fill(workout: Workout, body: WorkoutIn) -> None:
    workout.name, workout.done_on, workout.minutes = body.name, body.done_on, body.minutes
    workout.exercises = [
        WorkoutExercise(position=position, **exercise.model_dump()) for position, exercise in enumerate(body.exercises)
    ]


@router.get("/workouts", response_model=list[WorkoutOut])
def list_workouts(
    db: Db, limit: Annotated[int, Query(ge=1, le=500)] = 100, offset: Annotated[int, Query(ge=0)] = 0
):
    """Latest first."""
    return db.scalars(
        select(Workout).order_by(Workout.done_on.desc(), Workout.created_at.desc(), Workout.id).limit(limit).offset(offset)
    ).all()


@router.post("/workouts", response_model=WorkoutOut, status_code=201)
def create_workout(body: WorkoutIn, db: Db):
    workout = Workout()
    fill(workout, body)
    db.add(workout)
    db.commit()
    return workout


@router.put("/workouts/{workout_id}", response_model=WorkoutOut)
def replace_workout(body: WorkoutIn, workout: FoundWorkout, db: Db):
    fill(workout, body)
    db.commit()
    return workout


@router.delete("/workouts/{workout_id}", status_code=204)
def delete_workout(workout: FoundWorkout, db: Db):
    """Deletes its exercises too."""
    db.delete(workout)
    db.commit()
