import uuid
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from app import insights
from app.insights import CheckInPoint, LogPoint
from app.measurements import BUILTIN_TYPES
from tests.test_tracking import make_user

UTC = ZoneInfo("UTC")
LONDON = ZoneInfo("Europe/London")
RUN, READ = uuid.uuid4(), uuid.uuid4()
NAMES = {RUN: "Running", READ: "Reading"}
T0 = datetime(2026, 11, 1, 9, 0, tzinfo=timezone.utc)


def day(n, hour=9):
    return T0.replace(hour=hour) + timedelta(days=n)


def test_empty_data():
    result = insights.build(check_ins=[], previous_check_ins=[], logs=[], names={},
                            streak_days=set(), today=date(2026, 12, 1), tz=UTC)
    assert result["overall"]["average"] is None and result["activities"] == []
    assert result["streak"] == {"current": 0, "best": 0}
    assert all(t["count"] == 0 and t["average"] is None for t in result["time_of_day"])


def test_activity_needs_three_logs():
    logs = [LogPoint(day(0), RUN, 1), LogPoint(day(1), RUN, 1)]
    assert insights.activity_insights([], logs, NAMES, UTC) == []
    logs.append(LogPoint(day(2), RUN, -1))
    [run] = insights.activity_insights([], logs, NAMES, UTC)
    assert (run["raised"], run["lowered"], run["net"]) == (2, 1, 33)


def test_legacy_logs_without_an_answer_count_but_dont_score():
    logs = [LogPoint(day(i), READ, None) for i in range(3)] + [LogPoint(day(3), READ, 0)]
    [read] = insights.activity_insights([], logs, NAMES, UTC)
    assert read["logs"] == 4 and read["answered"] == 1 and read["net"] == 0


def test_ranked_most_energising_first_unanswered_last():
    logs = ([LogPoint(day(i), READ, -1) for i in range(3)]
            + [LogPoint(day(i), RUN, 1) for i in range(3)]
            + [LogPoint(day(i), uuid.UUID(int=7), None) for i in range(3)])
    assert [a["name"] for a in insights.activity_insights([], logs, NAMES, UTC)] == ["Running", "Reading", "Activity"]


def test_measured_lift_uses_check_ins_within_four_hours():
    check_ins = [CheckInPoint(day(i, 10), 5) for i in range(3)]  # an hour after each run
    check_ins += [CheckInPoint(day(i, 20), 1) for i in range(3)]  # eleven hours after: ignored
    logs = [LogPoint(day(i), RUN, 1) for i in range(3)]
    [run] = insights.activity_insights(check_ins, logs, NAMES, UTC)
    assert run["lift_check_ins"] == 3 and run["measured_lift"] == 2.0  # 5 vs overall 3

    [few] = insights.activity_insights(check_ins[:2] + check_ins[3:], logs, NAMES, UTC)
    assert few["measured_lift"] is None


def test_days_with_vs_without_needs_three_of_each():
    check_ins = [CheckInPoint(day(i, 20), 4 if i < 3 else 2) for i in range(6)]
    logs = [LogPoint(day(i), RUN, 1) for i in range(3)]
    [run] = insights.activity_insights(check_ins, logs, NAMES, UTC)
    assert (run["with_average"], run["without_average"]) == (4.0, 2.0)
    [short] = insights.activity_insights(check_ins[:5], logs, NAMES, UTC)
    assert short["with_average"] is None and short["days_without"] == 2


def test_day_boundaries_follow_the_timezone():
    # 23:30 UTC on 1 Jul is 00:30 on 2 Jul in London (BST).
    late = datetime(2026, 7, 1, 23, 30, tzinfo=timezone.utc)
    assert insights.local_date(late, UTC) == date(2026, 7, 1)
    assert insights.local_date(late, LONDON) == date(2026, 7, 2)
    assert insights.time_of_day_key(late, UTC) == "night"
    assert insights.time_of_day_key(datetime(2026, 7, 1, 11, 30, tzinfo=timezone.utc), LONDON) == "afternoon"


def test_time_of_day_buckets():
    check_ins = [CheckInPoint(T0.replace(hour=h), e) for h, e in [(6, 4), (11, 2), (13, 5), (18, 1), (23, 3), (2, 3)]]
    tod = {t["key"]: (t["average"], t["count"]) for t in insights.time_of_day(check_ins, UTC)}
    assert tod == {"morning": (3.0, 2), "afternoon": (5.0, 1), "evening": (1.0, 1), "night": (3.0, 2)}


def test_streak():
    today = date(2026, 12, 10)
    days = {today - timedelta(days=i) for i in range(4)} | {date(2026, 11, 1) + timedelta(days=i) for i in range(6)}
    assert insights.streak(days, today) == {"current": 4, "best": 6}
    # Today not logged yet: the streak up to yesterday still counts.
    assert insights.streak(days - {today}, today)["current"] == 3
    assert insights.streak({today - timedelta(days=2)}, today)["current"] == 0


def test_endpoint_shows_only_own_data_and_compares_periods(client):
    alice, bob = make_user(client, "alice@example.com"), make_user(client, "bob@example.com")
    now = datetime.now(timezone.utc)
    run = str(BUILTIN_TYPES[0][0])
    for i in range(3):
        at = (now - timedelta(days=i, hours=1)).isoformat()
        client.post("/check-ins", json={"energy": 4, "recorded_at": at}, headers=alice)
        client.post("/activity-logs", json={"activity_type_id": run, "value": 5, "energy_effect": 1, "recorded_at": at}, headers=alice)
    # Alice's previous period, and Bob's data, which must not leak into Alice's.
    client.post("/check-ins", json={"energy": 2, "recorded_at": (now - timedelta(days=10)).isoformat()}, headers=alice)
    for i in range(3):
        client.post("/check-ins", json={"energy": 1}, headers=bob)
        client.post("/activity-logs", json={"activity_type_id": run, "value": 9, "energy_effect": -1}, headers=bob)

    data = client.get("/insights", params={"days": 7, "tz": "Europe/London"}, headers=alice).json()
    assert data["overall"] == {"average": 4.0, "check_ins": 3, "previous_average": 2.0, "previous_check_ins": 1}
    [running] = data["activities"]
    assert running["name"] == "Running" and running["logs"] == 3 and running["net"] == 100
    assert data["streak"]["current"] >= 2

    assert client.get("/insights", params={"tz": "Mars/Base"}, headers=alice).status_code == 422
    assert client.get("/insights", params={"days": 0}, headers=alice).status_code == 422


def test_endpoint_needs_consent(client):
    carol = make_user(client, "carol@example.com", consent=False)
    assert client.get("/insights", headers=carol).status_code == 403
    assert client.get("/insights").status_code == 401
