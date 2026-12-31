import pytest

from app.core.security import hash_password
from app.models import Organization, User, UserRole

SHARED_EMAIL = "alice@test.dev"


@pytest.fixture()
def other_alice(db_session, users) -> User:
    """A second account for Alice's email, in another organization, with the same password."""
    org = Organization(name="Other Org", slug="other-org")
    db_session.add(org)
    db_session.flush()
    user = User(
        full_name="Alice Elsewhere",
        email=SHARED_EMAIL,
        hashed_password=hash_password("TestPass123!"),
        role=UserRole.MANAGER,
        organization_id=org.id,
    )
    db_session.add(user)
    db_session.flush()
    return user


def _login(client, password="TestPass123!", **extra):
    return client.post(
        "/api/v1/auth/login", json={"email": SHARED_EMAIL, "password": password, **extra}
    )


def _add_member(client, headers, email):
    return client.post(
        "/api/v1/users",
        headers=headers,
        json={"full_name": "New Person", "email": email, "password": "Password123!"},
    )


def test_member_email_is_unique_only_inside_the_organization(client, admin_headers):
    org_b = client.post(
        "/api/v1/auth/register",
        json={
            "organization_name": "Bravo Studio",
            "full_name": "Ben Owner",
            "email": "ben@bravo.dev",
            "password": "Password123!",
        },
    ).json()
    org_b_headers = {"Authorization": f"Bearer {org_b['access_token']}"}

    assert _add_member(client, org_b_headers, SHARED_EMAIL).status_code == 201

    for headers in (admin_headers, org_b_headers):
        duplicate = _add_member(client, headers, SHARED_EMAIL.upper())
        assert duplicate.status_code == 409
        assert duplicate.json()["error"]["code"] == "conflict"


def test_different_passwords_sign_in_to_their_own_organization(
    client, db_session, users, other_alice
):
    other_alice.hashed_password = hash_password("Different123!")
    db_session.flush()

    assert _login(client).json()["user"]["id"] == users["alice"].id
    assert _login(client, "Different123!").json()["user"]["id"] == other_alice.id


def test_same_password_asks_which_organization(client, users, other_alice):
    res = _login(client)
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "organization_required"
    assert {org["id"] for org in res.json()["detail"]["organizations"]} == {
        users["alice"].organization_id,
        other_alice.organization_id,
    }

    for user in (users["alice"], other_alice):
        chosen = _login(client, organization_id=user.organization_id)
        assert chosen.status_code == 200
        assert chosen.json()["user"]["id"] == user.id


def test_wrong_password_does_not_reveal_organizations(client, other_alice):
    for extra in ({}, {"organization_id": other_alice.organization_id}, {"organization_id": 0}):
        res = _login(client, "WrongPassword!", **extra)
        assert res.status_code == 401
        assert "Other Org" not in res.text


def test_deactivated_account_is_not_offered(client, db_session, users, other_alice):
    other_alice.is_active = False
    db_session.flush()

    assert _login(client).json()["user"]["id"] == users["alice"].id
    assert _login(client, organization_id=other_alice.organization_id).status_code == 403
