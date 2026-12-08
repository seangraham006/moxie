from datetime import datetime, timedelta, timezone

import pytest

from app.measurements import BUILTIN_TYPES

RUNNING, WEIGHTS, READING, GAMING = (t[0] for t in BUILTIN_TYPES)


def make_user(client, email, consent=True):
    tokens = client.post(
        "/auth/register", json={"email": email, "password": "correct horse battery"}
    ).json()
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}
    if consent:
        assert client.post("/auth/me/consent", json={"consent": True}, headers=headers).status_code == 200
    return headers


@pytest.fixture
def alice(client):
    return make_user(client, "alice@example.com")


@pytest.fixture
def bob(client):
    return make_user(client, "bob@example.com")


def test_check_in_crud(client, alice):
    created = client.post("/check-ins", json={"mood": 4, "energy": 2}, headers=alice)
    assert created.status_code == 201
    item = created.json()
    assert client.get("/check-ins", headers=alice).json()[0]["id"] == item["id"]

    patched = client.patch(f"/check-ins/{item['id']}", json={"mood": 5}, headers=alice)
    assert patched.json()["mood"] == 5 and patched.json()["energy"] == 2

    assert client.delete(f"/check-ins/{item['id']}", headers=alice).status_code == 204
    assert client.get("/check-ins", headers=alice).json() == []


@pytest.mark.parametrize("body", [
    {"mood": 0, "energy": 3},
    {"mood": 6, "energy": 3},
    {"mood": 3, "energy": 0},
    {"mood": 3, "energy": 3, "recorded_at": "2020-01-01T10:00:00"},
    {"mood": 3, "energy": 3,
     "recorded_at": (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()},
])
def test_check_in_validation(client, alice, body):
    assert client.post("/check-ins", json=body, headers=alice).status_code == 422


def test_client_id_makes_check_in_idempotent(client, alice):
    body = {"mood": 3, "energy": 3, "client_id": "6f1c1f0e-5a3b-4a52-9c1e-0b1c5d3f7a10"}
    first = client.post("/check-ins", json=body, headers=alice)
    second = client.post("/check-ins", json=body, headers=alice)
    assert (first.status_code, second.status_code) == (201, 200)
    assert first.json()["id"] == second.json()["id"]
    assert len(client.get("/check-ins", headers=alice).json()) == 1


def test_users_cannot_see_or_change_each_others_data(client, alice, bob):
    item = client.post("/check-ins", json={"mood": 3, "energy": 3}, headers=alice).json()
    log = client.post(
        "/activity-logs", json={"activity_type_id": str(RUNNING), "value": 5}, headers=alice
    ).json()
    custom = client.post(
        "/activity-types", json={"name": "Yoga", "measure": "duration"}, headers=alice
    ).json()

    assert client.get("/check-ins", headers=bob).json() == []
    assert client.get("/activity-logs", headers=bob).json() == []
    assert custom["id"] not in [t["id"] for t in client.get("/activity-types", headers=bob).json()]
    for response in (
        client.patch(f"/check-ins/{item['id']}", json={"mood": 1}, headers=bob),
        client.delete(f"/check-ins/{item['id']}", headers=bob),
        client.patch(f"/activity-logs/{log['id']}", json={"value": 1}, headers=bob),
        client.delete(f"/activity-logs/{log['id']}", headers=bob),
        client.patch(f"/activity-types/{custom['id']}", json={"name": "x"}, headers=bob),
        client.delete(f"/activity-types/{custom['id']}", headers=bob),
        client.post("/activity-logs", json={"activity_type_id": custom["id"], "value": 5}, headers=bob),
    ):
        assert response.status_code == 404
    assert len(client.get("/check-ins", headers=alice).json()) == 1


def test_endpoints_require_authentication(client):
    for method, path in [("get", "/check-ins"), ("get", "/activity-logs"),
                         ("get", "/activity-types"), ("post", "/widget-tokens")]:
        assert getattr(client, method)(path).status_code == 401


def test_builtin_types_listed_and_protected(client, alice):
    types = {t["name"]: t for t in client.get("/activity-types", headers=alice).json()}
    assert {"Running", "Weights", "Reading", "Gaming"} <= set(types)
    assert types["Running"]["builtin"] and types["Running"]["default_unit"] == "km"
    assert client.delete(f"/activity-types/{RUNNING}", headers=alice).status_code == 403
    assert client.patch(f"/activity-types/{RUNNING}", json={"name": "x"}, headers=alice).status_code == 403


def test_values_are_normalised_to_canonical_units(client, alice):
    miles = client.post("/activity-logs", json={"activity_type_id": str(RUNNING), "value": 10, "unit": "mi"}, headers=alice).json()
    hours = client.post("/activity-logs", json={"activity_type_id": str(READING), "value": 1.5, "unit": "h"}, headers=alice).json()
    assert miles["normalised_value"] == pytest.approx(16.09344)
    assert hours["normalised_value"] == 90 and hours["value"] == 1.5

    edited = client.patch(f"/activity-logs/{miles['id']}", json={"unit": "km", "value": 8}, headers=alice).json()
    assert edited["normalised_value"] == 8 and edited["unit"] == "km"


@pytest.mark.parametrize("activity,body", [
    (RUNNING, {"value": 5, "unit": "furlongs"}),
    (RUNNING, {"value": 0}),
    (RUNNING, {"value": -3}),
    (RUNNING, {"value": 5000}),
    (WEIGHTS, {"value": 6}),
    (WEIGHTS, {"value": 0}),
    (WEIGHTS, {"value": 2.5}),
    (READING, {"value": 1, "unit": "km"}),
    (READING, {"value": 25, "unit": "h"}),
])
def test_activity_log_validation(client, alice, activity, body):
    response = client.post("/activity-logs", json={"activity_type_id": str(activity), **body}, headers=alice)
    assert response.status_code == 422


def test_weights_intensity_accepts_1_to_5(client, alice):
    for value in range(1, 6):
        assert client.post("/activity-logs", json={"activity_type_id": str(WEIGHTS), "value": value}, headers=alice).status_code == 201


def test_custom_activity_lifecycle(client, alice):
    created = client.post("/activity-types", json={"name": "  Cycling  ", "measure": "distance", "default_unit": "mi"}, headers=alice)
    assert created.status_code == 201 and created.json()["name"] == "Cycling"
    type_id = created.json()["id"]
    assert client.post("/activity-types", json={"name": "cycling", "measure": "distance"}, headers=alice).status_code == 409
    assert client.post("/activity-types", json={"name": "running", "measure": "distance"}, headers=alice).status_code == 409
    assert client.post("/activity-types", json={"name": "Odd", "measure": "nonsense"}, headers=alice).status_code == 422
    assert client.post("/activity-types", json={"name": "Odd", "measure": "distance", "default_unit": "mm"}, headers=alice).status_code == 422

    client.post("/activity-logs", json={"activity_type_id": type_id, "value": 3}, headers=alice)
    assert client.patch(f"/activity-types/{type_id}", json={"name": "Biking"}, headers=alice).json()["name"] == "Biking"
    assert client.delete(f"/activity-types/{type_id}", headers=alice).status_code == 204
    assert client.get("/activity-logs", headers=alice).json() == []


def test_list_filters_by_activity_and_time(client, alice):
    old = (datetime.now(timezone.utc) - timedelta(days=6)).isoformat()
    client.post("/activity-logs", json={"activity_type_id": str(RUNNING), "value": 5, "recorded_at": old}, headers=alice)
    client.post("/activity-logs", json={"activity_type_id": str(RUNNING), "value": 6}, headers=alice)
    client.post("/activity-logs", json={"activity_type_id": str(READING), "value": 30}, headers=alice)
    since = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    assert len(client.get("/activity-logs", params={"since": since}, headers=alice).json()) == 2
    assert len(client.get("/activity-logs", params={"activity_type_id": str(RUNNING)}, headers=alice).json()) == 2


def test_widget_token_can_only_create_entries(client, alice, bob):
    created = client.post("/widget-tokens", headers=alice).json()
    widget = {"Authorization": f"Bearer {created['token']}"}

    posted = client.post("/check-ins", json={"mood": 4, "energy": 1}, headers=widget)
    assert posted.status_code == 201
    assert len(client.get("/check-ins", headers=alice).json()) == 1
    assert client.get("/check-ins", headers=bob).json() == []

    logged = client.post(
        "/activity-logs", json={"activity_type_id": str(RUNNING), "value": 3, "unit": "mi"}, headers=widget
    )
    assert logged.status_code == 201
    assert logged.json()["normalised_value"] == pytest.approx(4.828032)
    assert len(client.get("/activity-logs", headers=alice).json()) == 1
    assert client.get("/activity-logs", headers=bob).json() == []
    # Validation is the same as in the app.
    bad = {"activity_type_id": str(RUNNING), "value": -1}
    assert client.post("/activity-logs", json=bad, headers=widget).status_code == 422

    # Reading, changing and deleting data, and everything else, is refused.
    log_id = logged.json()["id"]
    assert client.get("/check-ins", headers=widget).status_code == 401
    assert client.get("/activity-logs", headers=widget).status_code == 401
    assert client.patch(f"/activity-logs/{log_id}", json={"value": 9}, headers=widget).status_code == 401
    assert client.delete(f"/activity-logs/{log_id}", headers=widget).status_code == 401
    assert client.post("/activity-types", json={"name": "X", "measure": "count"}, headers=widget).status_code == 401
    assert client.get("/auth/me", headers=widget).status_code == 401
    assert client.post("/widget-tokens", headers=widget).status_code == 401

    assert client.get("/widget-tokens", headers=alice).json()[0]["last_used_at"] is not None
    assert client.delete(f"/widget-tokens/{created['id']}", headers=bob).status_code == 404
    assert client.delete(f"/widget-tokens/{created['id']}", headers=alice).status_code == 204
    assert client.post("/check-ins", json={"mood": 3, "energy": 3}, headers=widget).status_code == 401


def test_refresh_token_reuse_also_revokes_widget_tokens(client):
    tokens = client.post(
        "/auth/register", json={"email": "carol@example.com", "password": "correct horse battery"}
    ).json()
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}
    widget = {"Authorization": f"Bearer {client.post('/widget-tokens', headers=headers).json()['token']}"}
    body = {"refresh_token": tokens["refresh_token"]}
    assert client.post("/auth/refresh", json=body).status_code == 200
    assert client.post("/auth/refresh", json=body).status_code == 401  # replay
    assert client.post("/check-ins", json={"mood": 3, "energy": 3}, headers=widget).status_code == 401


def test_delete_account_removes_everything_and_only_for_that_user(client, alice, bob):
    for who in (alice, bob):
        client.post("/check-ins", json={"mood": 4, "energy": 2}, headers=who)
        custom = client.post("/activity-types", json={"name": "Yoga", "measure": "duration"}, headers=who).json()
        client.post("/activity-logs", json={"activity_type_id": custom["id"], "value": 30, "unit": "min"}, headers=who)
    widget = {"Authorization": f"Bearer {client.post('/widget-tokens', headers=alice).json()['token']}"}

    # The widget token can't delete the account.
    assert client.delete("/auth/me", headers=widget).status_code == 401
    assert client.delete("/auth/me").status_code == 401

    assert client.delete("/auth/me", headers=alice).status_code == 204
    # Alice's sign-in, widget token and password no longer work; the email is free again.
    assert client.get("/auth/me", headers=alice).status_code == 401
    assert client.post("/check-ins", json={"mood": 3, "energy": 3}, headers=widget).status_code == 401
    login = {"email": "alice@example.com", "password": "correct horse battery"}
    assert client.post("/auth/login", json=login).status_code == 401
    again = make_user(client, "alice@example.com")
    assert client.get("/check-ins", headers=again).json() == []
    assert client.get("/activity-logs", headers=again).json() == []
    assert "Yoga" not in [t["name"] for t in client.get("/activity-types", headers=again).json()]

    # Bob is untouched.
    assert len(client.get("/check-ins", headers=bob).json()) == 1
    assert len(client.get("/activity-logs", headers=bob).json()) == 1
    assert "Yoga" in [t["name"] for t in client.get("/activity-types", headers=bob).json()]


def test_legacy_mental_fatigue_is_converted_to_energy(client, alice):
    """Widgets on phones without the energy build still send mental_fatigue (5 = exhausted)."""
    created = client.post("/check-ins", json={"mood": 4, "mental_fatigue": 1}, headers=alice)
    assert created.status_code == 201
    assert created.json()["energy"] == 5
    # Older app versions still read mental_fatigue from responses.
    assert created.json()["mental_fatigue"] == 1

    item_id = created.json()["id"]
    patched = client.patch(f"/check-ins/{item_id}", json={"mental_fatigue": 4}, headers=alice)
    assert patched.json()["energy"] == 2

    # energy wins if both are sent; neither is a validation error.
    both = client.post("/check-ins", json={"mood": 3, "energy": 4, "mental_fatigue": 4}, headers=alice)
    assert both.json()["energy"] == 4
    assert client.post("/check-ins", json={"mood": 3}, headers=alice).status_code == 422
    assert client.post("/check-ins", json={"mood": 3, "mental_fatigue": 6}, headers=alice).status_code == 422


def test_health_data_needs_explicit_consent(client):
    carol = make_user(client, "carol@example.com", consent=False)
    assert client.get("/auth/me", headers=carol).json()["health_consent_at"] is None
    widget = {"Authorization": f"Bearer {client.post('/widget-tokens', headers=carol).json()['token']}"}
    run = {"activity_type_id": str(RUNNING), "value": 5, "unit": "km"}

    # Nothing health-related can be added or changed, from the app or a widget...
    assert client.post("/check-ins", json={"mood": 3, "energy": 3}, headers=carol).status_code == 403
    assert client.post("/check-ins", json={"mood": 3, "energy": 3}, headers=widget).status_code == 403
    assert client.post("/activity-logs", json=run, headers=carol).status_code == 403
    assert client.post("/activity-types", json={"name": "Yoga", "measure": "duration"}, headers=carol).status_code == 403
    # ...but reading still works, and consent must be a deliberate true.
    assert client.get("/check-ins", headers=carol).json() == []
    assert client.post("/auth/me/consent", json={"consent": False}, headers=carol).status_code == 422
    assert client.post("/auth/me/consent", json={}, headers=carol).status_code == 422

    given = client.post("/auth/me/consent", json={"consent": True}, headers=carol).json()["health_consent_at"]
    assert given is not None
    assert client.post("/check-ins", json={"mood": 3, "energy": 3}, headers=widget).status_code == 201
    assert client.post("/activity-logs", json=run, headers=carol).status_code == 201
    # Giving it again keeps the original time.
    again = client.post("/auth/me/consent", json={"consent": True}, headers=carol).json()["health_consent_at"]
    assert again == given


def test_consent_records_the_wording_agreed_to(client):
    dave = make_user(client, "dave@example.com", consent=False)
    # Builds from before versioning send no version: they showed the first wording.
    first = client.post("/auth/me/consent", json={"consent": True}, headers=dave).json()
    assert first["health_consent_version"] == 1

    # Agreeing to the newer wording records it, and when.
    second = client.post("/auth/me/consent", json={"consent": True, "version": 2}, headers=dave).json()
    assert second["health_consent_version"] == 2
    assert second["health_consent_at"] >= first["health_consent_at"]
    assert client.get("/auth/me", headers=dave).json()["health_consent_version"] == 2
    assert client.get("/auth/me/export", headers=dave).json()["account"]["health_consent_version"] == 2

    # An older build agreeing to the old wording again doesn't undo it...
    again = client.post("/auth/me/consent", json={"consent": True}, headers=dave).json()
    assert (again["health_consent_version"], again["health_consent_at"]) == (2, second["health_consent_at"])
    # ...and versions the API doesn't know are refused.
    for version in (0, 3):
        assert client.post("/auth/me/consent", json={"consent": True, "version": version}, headers=dave).status_code == 422

    # Entries need any consent, not the newest: a widget on version 1 keeps working.
    erin = make_user(client, "erin@example.com")
    assert client.get("/auth/me", headers=erin).json()["health_consent_version"] == 1
    assert client.post("/check-ins", json={"energy": 3}, headers=erin).status_code == 201


def test_export_contains_only_the_users_own_data(client, alice, bob):
    client.post("/check-ins", json={"mood": 4, "energy": 2}, headers=alice)
    yoga = client.post("/activity-types", json={"name": "Yoga", "measure": "duration"}, headers=alice).json()
    client.post("/activity-logs", json={"activity_type_id": yoga["id"], "value": 30, "unit": "min"}, headers=alice)
    client.post("/activity-logs", json={"activity_type_id": str(RUNNING), "value": 5, "unit": "km"}, headers=alice)
    client.post("/widget-tokens", headers=alice)
    client.post("/check-ins", json={"mood": 1, "energy": 1}, headers=bob)

    assert client.get("/auth/me/export").status_code == 401
    data = client.get("/auth/me/export", headers=alice).json()
    assert data["account"]["email"] == "alice@example.com"
    assert data["account"]["sign_in_methods"] == ["password"]
    assert data["account"]["health_consent_at"]
    assert [(c["mood"], c["energy"]) for c in data["check_ins"]] == [(4, 2)]
    assert "mental_fatigue" not in data["check_ins"][0]
    assert [t["name"] for t in data["custom_activities"]] == ["Yoga"]
    assert sorted(log["activity"] for log in data["activity_logs"]) == ["Running", "Yoga"]
    assert len(data["widget_keys"]) == 1 and len(data["sign_in_sessions"]) == 1
    # No secrets: neither password nor token hashes.
    text = str(data)
    assert "argon2" not in text and "token_hash" not in text and "password_hash" not in text


def test_check_ins_are_energy_only(client, alice):
    created = client.post("/check-ins", json={"energy": 4}, headers=alice)
    assert created.status_code == 201
    assert created.json()["mood"] is None and created.json()["energy"] == 4
    # Widgets on older builds still send a mood, which is still accepted.
    assert client.post("/check-ins", json={"mood": 2, "energy": 3}, headers=alice).json()["mood"] == 2
    assert client.post("/check-ins", json={}, headers=alice).status_code == 422


def test_activity_energy_effect(client, alice):
    log = client.post("/activity-logs", json={"activity_type_id": str(RUNNING), "value": 5, "energy_effect": 1}, headers=alice)
    assert log.status_code == 201 and log.json()["energy_effect"] == 1
    edited = client.patch(f"/activity-logs/{log.json()['id']}", json={"energy_effect": -1}, headers=alice)
    assert edited.json()["energy_effect"] == -1
    # Older widgets don't send it.
    legacy = client.post("/activity-logs", json={"activity_type_id": str(READING), "value": 30}, headers=alice)
    assert legacy.status_code == 201 and legacy.json()["energy_effect"] is None
    for bad in (2, -2, "up"):
        body = {"activity_type_id": str(RUNNING), "value": 5, "energy_effect": bad}
        assert client.post("/activity-logs", json=body, headers=alice).status_code == 422
    export = client.get("/auth/me/export", headers=alice).json()
    assert sorted(str(l["energy_effect"]) for l in export["activity_logs"]) == ["-1", "None"]


def test_new_entries_can_be_backdated_up_to_a_week(client, alice):
    now = datetime.now(timezone.utc)
    three_hours = (now - timedelta(hours=3)).isoformat()
    six_days = (now - timedelta(days=6)).isoformat()
    eight_days = (now - timedelta(days=8)).isoformat()
    for at in (three_hours, six_days):
        assert client.post("/check-ins", json={"energy": 3, "recorded_at": at}, headers=alice).status_code == 201
        body = {"activity_type_id": str(RUNNING), "value": 5, "energy_effect": 0, "recorded_at": at}
        assert client.post("/activity-logs", json=body, headers=alice).status_code == 201
    created = client.post("/check-ins", json={"energy": 3, "recorded_at": eight_days}, headers=alice)
    assert created.status_code == 422
    body = {"activity_type_id": str(RUNNING), "value": 5, "energy_effect": 0, "recorded_at": eight_days}
    assert client.post("/activity-logs", json=body, headers=alice).status_code == 422
    # Editing can still move an entry further back.
    item = client.get("/check-ins", headers=alice).json()[0]
    assert client.patch(f"/check-ins/{item['id']}", json={"recorded_at": eight_days}, headers=alice).status_code == 200


def test_hiding_activities(client, alice, bob):
    def hidden(headers):
        return {t["name"] for t in client.get("/activity-types", headers=headers).json() if t["hidden"]}

    put = client.put(f"/activity-types/{GAMING}/hidden", headers=alice)
    assert put.status_code == 200 and put.json()["hidden"] is True
    assert client.put(f"/activity-types/{GAMING}/hidden", headers=alice).status_code == 200  # idempotent
    assert hidden(alice) == {"Gaming"}
    assert hidden(bob) == set()  # hiding a built-in is per user

    # Past logs of a hidden activity stay, and it can still be logged.
    assert client.post("/activity-logs", json={"activity_type_id": str(GAMING), "value": 30, "energy_effect": 0}, headers=alice).status_code == 201

    unhidden = client.delete(f"/activity-types/{GAMING}/hidden", headers=alice)
    assert unhidden.json()["hidden"] is False and hidden(alice) == set()

    custom = client.post("/activity-types", json={"name": "Chess", "measure": "duration"}, headers=bob).json()
    assert client.put(f"/activity-types/{custom['id']}/hidden", headers=alice).status_code == 404
    assert client.put(f"/activity-types/{custom['id']}/hidden", headers=bob).status_code == 200
    # Deleting the custom activity removes its hidden marker too.
    assert client.delete(f"/activity-types/{custom['id']}", headers=bob).status_code == 204
    assert hidden(bob) == set()


def test_hidden_activities_in_export_and_account_deletion(client, alice):
    from app.db import get_db
    from app.main import app
    from app.models import HiddenActivityType

    client.put(f"/activity-types/{READING}/hidden", headers=alice)
    export = client.get("/auth/me/export", headers=alice).json()
    assert [h["activity"] for h in export["hidden_activities"]] == ["Reading"]
    assert client.request("DELETE", "/auth/me", headers=alice).status_code == 204
    db = next(app.dependency_overrides[get_db]())
    assert db.query(HiddenActivityType).count() == 0
