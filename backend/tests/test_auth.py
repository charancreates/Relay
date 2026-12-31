def test_register_creates_org_and_admin(client):
    payload = {
        "organization_name": "Acme Labs",
        "full_name": "Founding Admin",
        "email": "founder@acmelabs.dev",
        "password": "Password123!",
    }
    res = client.post("/api/v1/auth/register", json=payload)
    assert res.status_code == 201
    assert "x-request-id" in res.headers
    data = res.json()
    assert data["token_type"] == "bearer"
    assert data["access_token"]
    assert data["user"]["email"] == "founder@acmelabs.dev"
    assert data["user"]["role"] == "admin"
    assert data["user"]["organization"]["name"] == "Acme Labs"
    assert data["user"]["organization"]["slug"] == "acme-labs"

    # The same email can found another organization, even one with the same name.
    again = client.post(
        "/api/v1/auth/register", json={**payload, "email": "Founder@AcmeLabs.DEV"}
    )
    assert again.status_code == 201
    assert again.json()["user"]["email"] == "founder@acmelabs.dev"
    assert again.json()["user"]["organization_id"] != data["user"]["organization_id"]
    assert again.json()["user"]["organization"]["slug"] != "acme-labs"


def test_register_rejects_short_password_whitespace_and_bad_email(client):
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
    assert res.json()["error"]["code"] == "validation_error"

    ws = client.post(
        "/api/v1/auth/register",
        json={
            "organization_name": "   ",
            "full_name": "   ",
            "email": "ws@acmelabs.dev",
            "password": "Password123!",
        },
    )
    assert ws.status_code == 422


def test_login_and_me_flow(client, users):
    bad = client.post(
        "/api/v1/auth/login",
        json={"email": users["admin"].email, "password": "WrongPassword!"},
    )
    assert bad.status_code == 401
    assert bad.json()["error"]["code"] == "unauthorized"

    unknown = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@test.dev", "password": "WrongPassword!"},
    )
    assert unknown.status_code == 401

    good = client.post(
        "/api/v1/auth/login",
        json={"email": users["admin"].email.upper(), "password": "TestPass123!"},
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


def test_inactive_user_cannot_login_or_use_existing_token(
    client,
    admin_headers,
    bob_headers,
    users,
):
    deactivate = client.patch(
        f"/api/v1/users/{users['bob'].id}",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert deactivate.status_code == 200
    assert deactivate.json()["is_active"] is False

    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": users["bob"].email, "password": "TestPass123!"},
    )
    assert login_res.status_code == 403

    me_res = client.get("/api/v1/auth/me", headers=bob_headers)
    assert me_res.status_code == 403


def test_health_endpoint_and_request_id(client):
    res = client.get("/api/v1/health", headers={"X-Request-ID": "trace-123"})
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "database": "connected"}
    assert res.headers["x-request-id"] == "trace-123"


def test_production_config_rejects_default_secret():
    import pytest
    from pydantic import ValidationError as PydanticValidationError

    from app.core.config import Settings

    with pytest.raises(PydanticValidationError):
        Settings(
            ENVIRONMENT="production",
            SECRET_KEY="change-me-in-production-use-a-long-random-secret",
        )

    ok = Settings(
        ENVIRONMENT="production",
        SECRET_KEY="a" * 40,
    )
    assert ok.ENVIRONMENT == "production"
