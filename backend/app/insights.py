"""Energy insights: pure functions over check-ins and activity logs (no database access).

Everything that depends on "which day" or "what time of day" uses the caller's timezone, so a
check-in at 00:30 in London belongs to that day, not the previous UTC day.
"""
import uuid
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from statistics import mean
from zoneinfo import ZoneInfo

# Thresholds below which a number would be noise rather than a pattern.
MIN_LOGS = 3  # logs of an activity in the period before it is shown at all
MIN_LIFT_CHECK_INS = 3  # check-ins within LIFT_WINDOW after it, for the measured lift
MIN_DAYS = 3  # days with, and days without, for the with/without comparison
MIN_CHECK_INS = 5  # check-ins in the period before the insights are worth showing
LIFT_WINDOW = timedelta(hours=4)

TIMES_OF_DAY = (
    ("morning", "Morning", 5, 12),
    ("afternoon", "Afternoon", 12, 17),
    ("evening", "Evening", 17, 22),
    ("night", "Night", 22, 5),  # wraps past midnight
)


@dataclass(frozen=True)
class CheckInPoint:
    at: datetime  # timezone-aware
    energy: int


@dataclass(frozen=True)
class LogPoint:
    at: datetime  # timezone-aware
    activity_type_id: uuid.UUID
    energy_effect: int | None  # -1, 0, 1, or None for logs from before it was asked


def _avg(values: list[float]) -> float | None:
    return round(mean(values), 2) if values else None


def local_date(at: datetime, tz: ZoneInfo) -> date:
    return at.astimezone(tz).date()


def time_of_day_key(at: datetime, tz: ZoneInfo) -> str:
    hour = at.astimezone(tz).hour
    for key, _label, start, end in TIMES_OF_DAY:
        if (start <= hour < end) if start < end else (hour >= start or hour < end):
            return key
    raise AssertionError("every hour belongs to a time of day")


def time_of_day(check_ins: list[CheckInPoint], tz: ZoneInfo) -> list[dict]:
    buckets: dict[str, list[int]] = defaultdict(list)
    for c in check_ins:
        buckets[time_of_day_key(c.at, tz)].append(c.energy)
    return [
        {"key": key, "label": label, "average": _avg(buckets[key]), "count": len(buckets[key])}
        for key, label, _start, _end in TIMES_OF_DAY
    ]


def streak(days: set[date], today: date) -> dict:
    """Consecutive days with a check-in ending today (or yesterday, as today isn't over), and the best run."""
    current = 0
    day = today if today in days else today - timedelta(days=1)
    while day in days:
        current += 1
        day -= timedelta(days=1)
    best = run = 0
    previous = None
    for d in sorted(days):
        run = run + 1 if previous is not None and d - previous == timedelta(days=1) else 1
        best = max(best, run)
        previous = d
    return {"current": current, "best": best}


def daily_averages(check_ins: list[CheckInPoint], tz: ZoneInfo) -> dict[date, float]:
    per_day: dict[date, list[int]] = defaultdict(list)
    for c in check_ins:
        per_day[local_date(c.at, tz)].append(c.energy)
    return {d: mean(v) for d, v in per_day.items()}


def activity_insights(
    check_ins: list[CheckInPoint],
    logs: list[LogPoint],
    names: dict[uuid.UUID, str],
    tz: ZoneInfo,
) -> list[dict]:
    """Per activity with at least MIN_LOGS logs, ranked by net score (most energising first)."""
    overall = _avg([c.energy for c in check_ins])
    daily = daily_averages(check_ins, tz)
    ordered = sorted(check_ins, key=lambda c: c.at)

    by_type: dict[uuid.UUID, list[LogPoint]] = defaultdict(list)
    for log in logs:
        by_type[log.activity_type_id].append(log)

    results = []
    for type_id, type_logs in by_type.items():
        if len(type_logs) < MIN_LOGS:
            continue
        effects = [log.energy_effect for log in type_logs if log.energy_effect is not None]
        raised, kept, lowered = effects.count(1), effects.count(0), effects.count(-1)
        net = round((raised - lowered) / len(effects) * 100) if effects else None

        # Measured lift: check-ins in the hours after the activity, each counted once.
        after = {
            i
            for log in type_logs
            for i, c in enumerate(ordered)
            if log.at <= c.at <= log.at + LIFT_WINDOW
        }
        lift = None
        if len(after) >= MIN_LIFT_CHECK_INS and overall is not None:
            lift = round(mean(ordered[i].energy for i in after) - overall, 2)

        # Days with vs without (only days that have check-ins can be compared).
        active_days = {local_date(log.at, tz) for log in type_logs}
        with_days = [v for d, v in daily.items() if d in active_days]
        without_days = [v for d, v in daily.items() if d not in active_days]
        enough_days = len(with_days) >= MIN_DAYS and len(without_days) >= MIN_DAYS

        results.append({
            "activity_type_id": type_id,
            "name": names.get(type_id, "Activity"),
            "logs": len(type_logs),
            "answered": len(effects),
            "raised": raised,
            "kept": kept,
            "lowered": lowered,
            "net": net,
            "measured_lift": lift,
            "lift_check_ins": len(after),
            "with_average": _avg(with_days) if enough_days else None,
            "without_average": _avg(without_days) if enough_days else None,
            "days_with": len(with_days),
            "days_without": len(without_days),
        })
    # Most energising first; activities with no answers yet go last.
    results.sort(key=lambda r: (r["net"] is None, -(r["net"] or 0), -r["logs"]))
    return results


def build(
    *,
    check_ins: list[CheckInPoint],
    previous_check_ins: list[CheckInPoint],
    logs: list[LogPoint],
    names: dict[uuid.UUID, str],
    streak_days: set[date],
    today: date,
    tz: ZoneInfo,
) -> dict:
    return {
        "overall": {
            "average": _avg([c.energy for c in check_ins]),
            "check_ins": len(check_ins),
            "previous_average": _avg([c.energy for c in previous_check_ins]),
            "previous_check_ins": len(previous_check_ins),
        },
        "streak": streak(streak_days, today),
        "time_of_day": time_of_day(check_ins, tz),
        "activities": activity_insights(check_ins, logs, names, tz),
        "progress": {"check_ins": len(check_ins), "needed": MIN_CHECK_INS},
    }
