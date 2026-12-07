from datetime import datetime, timedelta, timezone

import pytest

from app.measurements import BUILTIN_TYPES

RUNNING, WEIGHTS, READING, GAMING = (t[0] for t in BUILTIN_TYPES)


def make_user(client, email):
    tokens = client.post(
        "/auth/register", json={"email": email, "password": "correct horse battery"}
    ).json()
    return {"Authorization": f"Bearer {tokens['access_token']}"}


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
    old = (datetime.now(timezone.utc) - timedelta(days=10)).isoformat()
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
