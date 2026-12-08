"""ALLOWED_EMAILS: who may create an account and add health data."""
import pytest

from app.config import get_settings
from tests.test_google import id_token  # noqa: F401  (its autouse fixture fakes Google's keys)
from tests.test_google import fake_google  # noqa: F401


@pytest.fixture
def allow(monkeypatch):
    def set_list(value):
        monkeypatch.setattr(get_settings(), "allowed_emails", value)
    return set_list


def register(client, email):
    return client.post("/auth/register", json={"email": email, "password": "long-enough-password"})


def headers(tokens):
    return {"Authorization": f"Bearer {tokens['access_token']}"}


def test_empty_list_lets_anyone_in(client, allow):
    allow("")
    assert register(client, "anyone@example.com").status_code == 201


def test_only_listed_addresses_can_register(client, allow):
    allow("Alice@Example.com, bob@example.com\n carol@example.com")
    stranger = register(client, "mallory@example.com")
    assert (stranger.status_code, stranger.json()["detail"]) == (403, "Moxie is invite-only for now")
    # Case and the separators (commas, spaces, new lines) don't matter.
    assert register(client, "alice@example.com").status_code == 201
    assert register(client, "CAROL@example.com").status_code == 201


def test_google_sign_in_cannot_create_an_unlisted_account(client, allow):
    allow("alice@example.com")
    unlisted = client.post("/auth/google", json={"id_token": id_token(email="walker@example.com")})
    assert unlisted.status_code == 403
    assert client.post("/auth/google", json={"id_token": id_token(email="alice@example.com", sub="g-alice")}).status_code == 200


def test_removed_users_keep_their_rights_but_cannot_add_data(client, allow):
    allow("")
    tokens = register(client, "dave@example.com").json()
    h = headers(tokens)
    client.post("/auth/me/consent", json={"consent": True, "version": 2}, headers=h)
    assert client.post("/check-ins", json={"energy": 3}, headers=h).status_code == 201

    allow("someone-else@example.com")  # dave is taken off the list
    # Signing in, reading, exporting and deleting still work...
    assert client.post("/auth/login", json={"email": "dave@example.com", "password": "long-enough-password"}).status_code == 200
    entries = client.get("/check-ins", headers=h).json()
    assert len(entries) == 1
    assert client.get("/auth/me/export", headers=h).status_code == 200
    # ...but nothing can be added or changed, from the app or a widget.
    blocked = client.post("/check-ins", json={"energy": 4}, headers=h)
    assert blocked.status_code == 403 and "access to Moxie has ended" in blocked.json()["detail"]
    widget = {"Authorization": f"Bearer {client.post('/widget-tokens', headers=h).json()['token']}"}
    assert client.post("/check-ins", json={"energy": 4}, headers=widget).status_code == 403
    assert client.patch(f"/check-ins/{entries[0]['id']}", json={"energy": 1}, headers=h).status_code == 403
    assert client.delete(f"/check-ins/{entries[0]['id']}", headers=h).status_code == 204
    assert client.delete("/auth/me", headers=h).status_code == 204
