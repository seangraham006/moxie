from datetime import datetime, timedelta, timezone
from typing import Annotated
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import or_, select

from app import insights
from app.deps import ConsentedUser, DbSession
from app.models import ActivityLog, ActivityType, CheckIn

router = APIRouter(tags=["insights"])

STREAK_LOOKBACK = timedelta(days=400)


def _zone(name: str) -> ZoneInfo:
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Unknown timezone") from None


def _aware(at: datetime) -> datetime:
    # SQLite (tests, local runs) hands back naive datetimes; they are stored in UTC.
    return at if at.tzinfo else at.replace(tzinfo=timezone.utc)


@router.get("/insights")
def get_insights(
    db: DbSession,
    user: ConsentedUser,
    days: Annotated[int, Query(ge=1, le=365)] = 30,
    tz: Annotated[str, Query(max_length=64)] = "UTC",
) -> dict:
    zone = _zone(tz)
    now = datetime.now(timezone.utc)
    start, previous_start = now - timedelta(days=days), now - timedelta(days=2 * days)

    # One query covers this period and the previous one (for the comparison); a lighter one
    # fetches just the days with a check-in, further back, for the streak.
    rows = db.execute(
        select(CheckIn.recorded_at, CheckIn.energy)
        .where(CheckIn.user_id == user.id, CheckIn.recorded_at >= previous_start)
    ).all()
    points = [insights.CheckInPoint(_aware(at), energy) for at, energy in rows]
    current = [p for p in points if p.at >= start]
    previous = [p for p in points if p.at < start]

    streak_days = {
        insights.local_date(_aware(at), zone)
        for at in db.scalars(
            select(CheckIn.recorded_at)
            .where(CheckIn.user_id == user.id, CheckIn.recorded_at >= now - STREAK_LOOKBACK)
        )
    }

    logs = [
        insights.LogPoint(_aware(at), type_id, effect)
        for at, type_id, effect in db.execute(
            select(ActivityLog.recorded_at, ActivityLog.activity_type_id, ActivityLog.energy_effect)
            .where(ActivityLog.user_id == user.id, ActivityLog.recorded_at >= start)
        )
    ]
    names = dict(
        db.execute(
            select(ActivityType.id, ActivityType.name)
            .where(or_(ActivityType.user_id.is_(None), ActivityType.user_id == user.id))
        ).all()
    )
    return {
        "days": days,
        "tz": tz,
        **insights.build(
            check_ins=current,
            previous_check_ins=previous,
            logs=logs,
            names=names,
            streak_days=streak_days,
            today=now.astimezone(zone).date(),
            tz=zone,
        ),
    }
