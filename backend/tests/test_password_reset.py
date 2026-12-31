def _reset(client, headers, user_id: int, password: str = "BrandNew123!"):
    return client.post(
        f"/api/v1/users/{user_id}/password", headers=headers, json={"password": password}
    )


def _login(client, password: str):
    return client.post(
        "/api/v1/auth/login", json={"email": "alice@test.dev", "password": password}
    )


def test_reset_changes_the_password_and_signs_the_person_out(
    client, admin_headers, alice_headers, users
):
    assert client.get("/api/v1/users", headers=alice_headers).status_code == 200

    assert _reset(client, admin_headers, users["alice"].id).status_code == 204

    assert client.get("/api/v1/users", headers=alice_headers).status_code == 401
    assert _login(client, "TestPass123!").status_code == 401
    signed_in = _login(client, "BrandNew123!")
    assert signed_in.status_code == 200
    new_headers = {"Authorization": f"Bearer {signed_in.json()['access_token']}"}
    assert client.get("/api/v1/users", headers=new_headers).status_code == 200


def test_only_admins_can_reset_and_not_their_own(
    client, admin_headers, manager_headers, alice_headers, users
):
    assert _reset(client, manager_headers, users["alice"].id).status_code == 403
    assert _reset(client, alice_headers, users["bob"].id).status_code == 403
    assert _reset(client, admin_headers, users["admin"].id).status_code == 400
    assert _reset(client, admin_headers, 999999).status_code == 404
    assert _reset(client, admin_headers, users["alice"].id, "short").status_code == 422


def test_an_admin_of_another_organization_cannot_reset(client, users):
    other = client.post(
        "/api/v1/auth/register",
        json={
            "organization_name": "Bravo Studio",
            "full_name": "Ben Boss",
            "email": "ben@bravo.dev",
            "password": "Password123!",
        },
    ).json()
    headers = {"Authorization": f"Bearer {other['access_token']}"}
    assert _reset(client, headers, users["alice"].id).status_code == 404
