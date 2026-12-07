import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError

from app.deps import ConsentedUser, ConsentedUserOrWidget, CurrentUser, DbSession
from app.measurements import MEASURES, Measure, normalise
from app.models import ActivityLog, ActivityType, HiddenActivityType
from app.schemas_tracking import (
    ActivityLogCreate,
    ActivityLogOut,
    ActivityLogUpdate,
    ActivityTypeCreate,
    ActivityTypeOut,
    ActivityTypeUpdate,
    MeasureOut,
)

router = APIRouter(tags=["activities"])


def _type_out(item: ActivityType, hidden: bool = False) -> ActivityTypeOut:
    return ActivityTypeOut(
        id=item.id,
        name=item.name,
        measure=item.measure,
        default_unit=item.default_unit,
        builtin=item.user_id is None,
        hidden=hidden,
    )


def _hidden_ids(db: DbSession, user_id: uuid.UUID) -> set[uuid.UUID]:
    return set(
        db.scalars(select(HiddenActivityType.activity_type_id).where(HiddenActivityType.user_id == user_id))
    )


def _visible_type(db: DbSession, user_id: uuid.UUID, type_id: uuid.UUID) -> ActivityType:
    item = db.scalar(
        select(ActivityType).where(
            ActivityType.id == type_id,
            or_(ActivityType.user_id.is_(None), ActivityType.user_id == user_id),
        )
    )
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Activity type not found")
    return item


def _own_type(db: DbSession, user_id: uuid.UUID, type_id: uuid.UUID) -> ActivityType:
    item = _visible_type(db, user_id, type_id)
    if item.user_id is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Built-in activities cannot be changed")
    return item


def _measure(key: str) -> Measure:
    measure = MEASURES.get(key)
    if measure is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Unknown measure")
    return measure


def _check_unit(measure: Measure, unit: str) -> None:
    if unit not in measure.units:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Unit must be one of: {', '.join(measure.units)}",
        )


def _check_value(measure: Measure, unit: str, value: float) -> float:
    factor = measure.units[unit]
    low, high = measure.min_value, measure.max_value
    if measure.integer:
        if value != int(value):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Value must be a whole number")
    elif value <= low:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Value must be greater than 0")
    normalised = value * factor
    if normalised < low or normalised > high:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Value must be between {low} and {high} {measure.canonical}",
        )
    return normalise(measure, unit, value)


@router.get("/measures", response_model=list[MeasureOut])
def list_measures(_: CurrentUser) -> list[MeasureOut]:
    return [
        MeasureOut(
            key=m.key,
            label=m.label,
            canonical_unit=m.canonical,
            units=list(m.units),
            min_value=m.min_value,
            max_value=m.max_value,
            integer=m.integer,
        )
        for m in MEASURES.values()
    ]


@router.get("/activity-types", response_model=list[ActivityTypeOut])
def list_types(db: DbSession, user: CurrentUser) -> list[ActivityTypeOut]:
    rows = db.scalars(
        select(ActivityType)
        .where(or_(ActivityType.user_id.is_(None), ActivityType.user_id == user.id))
        .order_by(ActivityType.user_id.is_not(None), ActivityType.created_at, ActivityType.name)
    )
    hidden = _hidden_ids(db, user.id)
    return [_type_out(r, r.id in hidden) for r in rows]


def _name_taken(db: DbSession, user_id: uuid.UUID, name: str, exclude: uuid.UUID | None = None) -> bool:
    query = select(ActivityType.id).where(
        func.lower(ActivityType.name) == name.lower(),
        or_(ActivityType.user_id.is_(None), ActivityType.user_id == user_id),
    )
    if exclude:
        query = query.where(ActivityType.id != exclude)
    return db.scalar(query) is not None


@router.post("/activity-types", response_model=ActivityTypeOut, status_code=status.HTTP_201_CREATED)
def create_type(body: ActivityTypeCreate, db: DbSession, user: ConsentedUser) -> ActivityTypeOut:
    measure = _measure(body.measure)
    unit = body.default_unit or measure.canonical
    _check_unit(measure, unit)
    if _name_taken(db, user.id, body.name):
        raise HTTPException(status.HTTP_409_CONFLICT, "You already have an activity with that name")
    item = ActivityType(user_id=user.id, name=body.name, measure=measure.key, default_unit=unit)
    db.add(item)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "You already have an activity with that name") from None
    return _type_out(item)


@router.patch("/activity-types/{type_id}", response_model=ActivityTypeOut)
def update_type(
    type_id: uuid.UUID, body: ActivityTypeUpdate, db: DbSession, user: ConsentedUser
) -> ActivityTypeOut:
    item = _own_type(db, user.id, type_id)
    if body.name is not None:
        if _name_taken(db, user.id, body.name, exclude=item.id):
            raise HTTPException(status.HTTP_409_CONFLICT, "You already have an activity with that name")
        item.name = body.name
    if body.default_unit is not None:
        _check_unit(_measure(item.measure), body.default_unit)
        item.default_unit = body.default_unit
    db.commit()
    return _type_out(item, item.id in _hidden_ids(db, user.id))


@router.delete("/activity-types/{type_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_type(type_id: uuid.UUID, db: DbSession, user: CurrentUser) -> None:
    # Logs of this activity are deleted with it.
    item = _own_type(db, user.id, type_id)
    db.execute(delete(ActivityLog).where(ActivityLog.activity_type_id == item.id))
    db.execute(delete(HiddenActivityType).where(HiddenActivityType.activity_type_id == item.id))
    db.delete(item)
    db.commit()


@router.put("/activity-types/{type_id}/hidden", response_model=ActivityTypeOut)
def hide_type(type_id: uuid.UUID, db: DbSession, user: CurrentUser) -> ActivityTypeOut:
    """Hides an activity (built-ins too, for this user only). Idempotent."""
    item = _visible_type(db, user.id, type_id)
    if item.id not in _hidden_ids(db, user.id):
        db.add(HiddenActivityType(user_id=user.id, activity_type_id=item.id))
        try:
            db.commit()
        except IntegrityError:  # hidden at the same moment by another request
            db.rollback()
    return _type_out(item, True)


@router.delete("/activity-types/{type_id}/hidden", response_model=ActivityTypeOut)
def unhide_type(type_id: uuid.UUID, db: DbSession, user: CurrentUser) -> ActivityTypeOut:
    item = _visible_type(db, user.id, type_id)
    db.execute(
        delete(HiddenActivityType).where(
            HiddenActivityType.user_id == user.id, HiddenActivityType.activity_type_id == item.id
        )
    )
    db.commit()
    return _type_out(item, False)


def _own_log(db: DbSession, user_id: uuid.UUID, log_id: uuid.UUID) -> ActivityLog:
    item = db.scalar(
        select(ActivityLog).where(ActivityLog.id == log_id, ActivityLog.user_id == user_id)
    )
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Entry not found")
    return item


@router.post("/activity-logs", response_model=ActivityLogOut, status_code=status.HTTP_201_CREATED)
def create_log(
    body: ActivityLogCreate, db: DbSession, user: ConsentedUserOrWidget, response: Response
) -> ActivityLog:
    if body.client_id:
        existing = db.scalar(
            select(ActivityLog).where(
                ActivityLog.user_id == user.id, ActivityLog.client_id == body.client_id
            )
        )
        if existing:
            response.status_code = status.HTTP_200_OK
            return existing
    activity = _visible_type(db, user.id, body.activity_type_id)
    measure = _measure(activity.measure)
    unit = body.unit or activity.default_unit
    _check_unit(measure, unit)
    normalised = _check_value(measure, unit, body.value)
    item = ActivityLog(
        user_id=user.id,
        activity_type_id=activity.id,
        client_id=body.client_id,
        value=body.value,
        unit=unit,
        normalised_value=normalised,
        energy_effect=body.energy_effect,
        recorded_at=body.recorded_at or datetime.now(timezone.utc),
    )
    db.add(item)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Duplicate client_id") from None
    return item


@router.get("/activity-logs", response_model=list[ActivityLogOut])
def list_logs(
    db: DbSession,
    user: CurrentUser,
    activity_type_id: uuid.UUID | None = None,
    since: datetime | None = None,
    until: datetime | None = None,
    limit: Annotated[int, Query(ge=1, le=2000)] = 500,
) -> list[ActivityLog]:
    query = select(ActivityLog).where(ActivityLog.user_id == user.id)
    if activity_type_id:
        query = query.where(ActivityLog.activity_type_id == activity_type_id)
    if since:
        query = query.where(ActivityLog.recorded_at >= since)
    if until:
        query = query.where(ActivityLog.recorded_at <= until)
    return list(db.scalars(query.order_by(ActivityLog.recorded_at.desc()).limit(limit)))


@router.patch("/activity-logs/{log_id}", response_model=ActivityLogOut)
def update_log(
    log_id: uuid.UUID, body: ActivityLogUpdate, db: DbSession, user: ConsentedUser
) -> ActivityLog:
    item = _own_log(db, user.id, log_id)
    activity = db.get(ActivityType, item.activity_type_id)
    measure = _measure(activity.measure)
    unit = body.unit or item.unit
    value = body.value if body.value is not None else item.value
    _check_unit(measure, unit)
    item.normalised_value = _check_value(measure, unit, value)
    item.value, item.unit = value, unit
    if body.recorded_at is not None:
        item.recorded_at = body.recorded_at
    if body.energy_effect is not None:
        item.energy_effect = body.energy_effect
    db.commit()
    return item


@router.delete("/activity-logs/{log_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_log(log_id: uuid.UUID, db: DbSession, user: CurrentUser) -> None:
    db.delete(_own_log(db, user.id, log_id))
    db.commit()
