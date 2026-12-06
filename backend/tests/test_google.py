import time
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa

from app import google
from app.config import get_settings

CLIENT_ID = "test-client.apps.googleusercontent.com"
KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture(autouse=True)
def fake_google(monkeypatch):
    """Accept tokens signed by KEY for CLIENT_ID instead of fetching Google's real keys."""
    monkeypatch.setattr(get_settings(), "google_client_ids", [CLIENT_ID])
    fake = SimpleNamespace(get_signing_key_from_jwt=lambda token: SimpleNamespace(key=KEY.public_key()))
    monkeypatch.setattr(google, "_keys", lambda: fake)


def id_token(**overrides):
    now = int(time.time())
    claims = {
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "sub": "google-123",
        "email": "Walker@Example.com",
        "email_verified": True,
        "iat": now,
        "exp": now + 600,
        **overrides,
    }
    return jwt.encode(claims, KEY, algorithm="RS256")


def sign_in(client, **overrides):
    return client.post("/auth/google", json={"id_token": id_token(**overrides)})


def me(client, tokens):
    return client.get("/auth/me", headers={"Authorization": f"Bearer {tokens['access_token']}"}).json()


def test_first_google_sign_in_creates_an_account(client):
    response = sign_in(client)
    assert response.status_code == 200
    user = me(client, response.json())
    assert user["email"] == "walker@example.com"
    # Signing in again returns the same account.
    assert me(client, sign_in(client).json())["id"] == user["id"]


def test_google_links_to_existing_password_account(client):
    password = {"email": "walker@example.com", "password": "correct horse battery"}
    registered = client.post("/auth/register", json=password).json()
    linked = sign_in(client)
    assert linked.status_code == 200
    assert me(client, linked.json())["id"] == me(client, registered)["id"]
    assert client.post("/auth/login", json=password).status_code == 200  # password still works


def test_google_only_account_has_no_password_login(client):
    sign_in(client)
    attempt = {"email": "walker@example.com", "password": "anything at all"}
    assert client.post("/auth/login", json=attempt).status_code == 401


def test_email_already_linked_to_another_google_account(client):
    sign_in(client)
    assert sign_in(client, sub="someone-else").status_code == 409


@pytest.mark.parametrize(
    "overrides",
    [
        {"aud": "another-app.apps.googleusercontent.com"},
        {"iss": "https://evil.example.com"},
        {"exp": int(time.time()) - 60},
        {"email_verified": False},
    ],
)
def test_untrusted_tokens_rejected(client, overrides):
    assert sign_in(client, **overrides).status_code == 401


def test_token_signed_by_another_key_rejected(client):
    other = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    now = int(time.time())
    forged = jwt.encode(
        {"iss": "accounts.google.com", "aud": CLIENT_ID, "sub": "x", "email": "a@b.co", "email_verified": True, "iat": now, "exp": now + 60},
        other,
        algorithm="RS256",
    )
    assert client.post("/auth/google", json={"id_token": forged}).status_code == 401


def test_disabled_when_not_configured(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "google_client_ids", [])
    assert sign_in(client).status_code == 401
