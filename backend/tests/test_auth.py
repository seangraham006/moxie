CREDS = {"email": "Person@Example.com", "password": "correct horse battery"}


def register(client):
    response = client.post("/auth/register", json=CREDS)
    assert response.status_code == 201
    return response.json()


def auth(tokens):
    return {"Authorization": f"Bearer {tokens['access_token']}"}


def test_register_and_me(client):
    tokens = register(client)
    me = client.get("/auth/me", headers=auth(tokens))
    assert me.status_code == 200
    assert me.json()["email"] == "person@example.com"


def test_duplicate_email_rejected_case_insensitively(client):
    register(client)
    again = client.post("/auth/register", json={**CREDS, "email": "person@example.com"})
    assert again.status_code == 409


def test_short_password_rejected(client):
    assert client.post("/auth/register", json={**CREDS, "password": "short"}).status_code == 422


def test_login_wrong_password_and_unknown_user_look_identical(client):
    register(client)
    wrong = client.post("/auth/login", json={**CREDS, "password": "wrong password!!"})
    unknown = client.post("/auth/login", json={**CREDS, "email": "nobody@example.com"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()
    assert client.post("/auth/login", json=CREDS).status_code == 200


def test_protected_route_requires_valid_token(client):
    assert client.get("/auth/me").status_code == 401
    assert client.get("/auth/me", headers={"Authorization": "Bearer garbage"}).status_code == 401


def test_refresh_token_is_not_accepted_as_access_token(client):
    tokens = register(client)
    headers = {"Authorization": f"Bearer {tokens['refresh_token']}"}
    assert client.get("/auth/me", headers=headers).status_code == 401


def test_refresh_rotates_and_reuse_revokes_everything(client):
    tokens = register(client)
    rotated = client.post("/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert rotated.status_code == 200
    new_tokens = rotated.json()
    assert client.get("/auth/me", headers=auth(new_tokens)).status_code == 200

    replay = client.post("/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert replay.status_code == 401
    after = client.post("/auth/refresh", json={"refresh_token": new_tokens["refresh_token"]})
    assert after.status_code == 401


def test_logout_revokes_refresh_token(client):
    tokens = register(client)
    body = {"refresh_token": tokens["refresh_token"]}
    assert client.post("/auth/logout", json=body).status_code == 204
    assert client.post("/auth/refresh", json=body).status_code == 401
