def test_register_creates_org_and_admin_and_prevents_duplicates(client):
    payload = {
        "organization_name": "Acme Labs",
        "full_name": "Founding Admin",
        "email": "founder@acmelabs.dev",
        "password": "Password123!",
    }
    res = client.post("/api/v1/auth/register", json=payload)
    assert res.status_code == 201
    data = res.json()
    assert data["token_type"] == "bearer"
    assert data["access_token"]
    assert data["user"]["email"] == "founder@acmelabs.dev"
    assert data["user"]["role"] == "admin"
    assert data["user"]["organization"]["name"] == "Acme Labs"
    assert data["user"]["organization"]["slug"] == "acme-labs"

    dup = client.post("/api/v1/auth/register", json=payload)
    assert dup.status_code == 409


def test_register_rejects_short_password_and_bad_email(client):
    res = client.post(
        "/api/v1/auth/register",
        json={
            "organization_name": "X",
            "full_name": "Bad User",
            "email": "not-an-email",
            "password": "123",
        },
    )
    assert res.status_code == 422


def test_login_and_me_flow(client, users):
    bad = client.post(
        "/api/v1/auth/login",
        json={"email": users["admin"].email, "password": "WrongPassword!"},
    )
    assert bad.status_code == 401

    good = client.post(
        "/api/v1/auth/login",
        json={"email": users["admin"].email, "password": "TestPass123!"},
    )
    assert good.status_code == 200
    token = good.json()["access_token"]

    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == users["admin"].email
    assert me.json()["role"] == "admin"
    assert me.json()["organization"]["name"] == "Relay Test Org"

    no_auth = client.get("/api/v1/auth/me")
    assert no_auth.status_code == 401

    bad_token = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer invalid.jwt.token"})
    assert bad_token.status_code == 401
