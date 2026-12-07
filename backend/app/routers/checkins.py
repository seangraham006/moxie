import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.deps import ConsentedUser, ConsentedUserOrWidget, CurrentUser, DbSession
from app.models import CheckIn
from app.schemas_tracking import CheckInCreate, CheckInOut, CheckInUpdate

router = APIRouter(prefix="/check-ins", tags=["check-ins"])


def _owned(db: DbSession, user_id: uuid.UUID, check_in_id: uuid.UUID) -> CheckIn:
    item = db.scalar(
        select(CheckIn).where(CheckIn.id == check_in_id, CheckIn.user_id == user_id)
    )
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Check-in not found")
    return item


@router.post("", response_model=CheckInOut, status_code=status.HTTP_201_CREATED)
def create_check_in(
    body: CheckInCreate, db: DbSession, user: ConsentedUserOrWidget, response: Response
) -> CheckIn:
    if body.client_id:
        existing = db.scalar(
            select(CheckIn).where(
                CheckIn.user_id == user.id, CheckIn.client_id == body.client_id
            )
        )
        if existing:
            response.status_code = status.HTTP_200_OK
            return existing
    item = CheckIn(
        user_id=user.id,
        client_id=body.client_id,
        mood=body.mood,
        energy=body.energy,
        recorded_at=body.recorded_at or datetime.now(timezone.utc),
    )
    db.add(item)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Duplicate client_id") from None
    return item


@router.get("", response_model=list[CheckInOut])
def list_check_ins(
    db: DbSession,
    user: CurrentUser,
    since: datetime | None = None,
    until: datetime | None = None,
    limit: Annotated[int, Query(ge=1, le=2000)] = 500,
) -> list[CheckIn]:
    query = select(CheckIn).where(CheckIn.user_id == user.id)
    if since:
        query = query.where(CheckIn.recorded_at >= since)
    if until:
        query = query.where(CheckIn.recorded_at <= until)
    return list(db.scalars(query.order_by(CheckIn.recorded_at.desc()).limit(limit)))


@router.patch("/{check_in_id}", response_model=CheckInOut)
def update_check_in(
    check_in_id: uuid.UUID, body: CheckInUpdate, db: DbSession, user: ConsentedUser
) -> CheckIn:
    item = _owned(db, user.id, check_in_id)
    for field, value in body.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(item, field, value)
    db.commit()
    return item


@router.delete("/{check_in_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_check_in(check_in_id: uuid.UUID, db: DbSession, user: CurrentUser) -> None:
    db.delete(_owned(db, user.id, check_in_id))
    db.commit()
