import pytest

from app.core.security import create_access_token
from app.models import Organization, User, UserRole


@pytest.fixture()
def project_id(client, manager_headers) -> int:
    res = client.post("/api/v1/projects", headers=manager_headers, json={"name": "Members"})
    assert res.status_code == 201
    return res.json()["id"]


def _member_ids(client, headers, project_id: int) -> set[int]:
    res = client.get(f"/api/v1/projects/{project_id}/members", headers=headers)
    assert res.status_code == 200
    return {member["user"]["id"] for member in res.json()}


def test_owner_and_assignees_become_members(client, manager_headers, users, project_id):
    members = client.get(f"/api/v1/projects/{project_id}/members", headers=manager_headers).json()
    assert [(m["user"]["id"], m["is_owner"]) for m in members] == [(users["manager"].id, True)]

    task = client.post(
        "/api/v1/tasks",
        headers=manager_headers,
        json={"title": "First", "project_id": project_id, "assignee_id": users["alice"].id},
    ).json()
    expected = {users["manager"].id, users["alice"].id}
    assert _member_ids(client, manager_headers, project_id) == expected

    client.patch(
        f"/api/v1/tasks/{task['id']}",
        headers=manager_headers,
        json={"assignee_id": users["bob"].id},
    )
    expected.add(users["bob"].id)
    assert _member_ids(client, manager_headers, project_id) == expected

    client.patch(
        f"/api/v1/projects/{project_id}",
        headers=manager_headers,
        json={"owner_id": users["admin"].id},
    )
    expected.add(users["admin"].id)
    assert _member_ids(client, manager_headers, project_id) == expected


def test_add_and_remove_member(client, manager_headers, users, project_id):
    url = f"/api/v1/projects/{project_id}/members"
    alice_id = users["alice"].id

    added = client.post(url, headers=manager_headers, json={"user_id": alice_id})
    assert added.status_code == 201
    assert alice_id in {member["user"]["id"] for member in added.json()}
    assert client.post(url, headers=manager_headers, json={"user_id": alice_id}).status_code == 409

    assert client.delete(f"{url}/{alice_id}", headers=manager_headers).status_code == 204
    assert alice_id not in _member_ids(client, manager_headers, project_id)
    assert client.delete(f"{url}/{alice_id}", headers=manager_headers).status_code == 404


def test_cannot_remove_owner_or_member_with_unfinished_tasks(
    client, manager_headers, users, project_id
):
    url = f"/api/v1/projects/{project_id}/members"
    owner = client.delete(f"{url}/{users['manager'].id}", headers=manager_headers)
    assert owner.status_code == 409

    task = client.post(
        "/api/v1/tasks",
        headers=manager_headers,
        json={"title": "Pending", "project_id": project_id, "assignee_id": users["alice"].id},
    ).json()
    alice_url = f"{url}/{users['alice'].id}"
    assert client.delete(alice_url, headers=manager_headers).status_code == 409

    client.patch(
        f"/api/v1/tasks/{task['id']}/status", headers=manager_headers, json={"status": "done"}
    )
    assert client.delete(alice_url, headers=manager_headers).status_code == 204


def test_employees_can_view_but_not_change_members(client, alice_headers, users, project_id):
    url = f"/api/v1/projects/{project_id}/members"
    assert client.get(url).status_code == 401
    assert client.get(url, headers=alice_headers).status_code == 200
    body = {"user_id": users["alice"].id}
    assert client.post(url, headers=alice_headers, json=body).status_code == 403
    blocked = client.delete(f"{url}/{users['manager'].id}", headers=alice_headers)
    assert blocked.status_code == 403


def test_members_reject_inactive_unknown_and_other_organization(
    client, db_session, admin_headers, manager_headers, users, project_id
):
    url = f"/api/v1/projects/{project_id}/members"
    client.patch(
        f"/api/v1/users/{users['bob'].id}", headers=admin_headers, json={"is_active": False}
    )
    inactive = client.post(url, headers=manager_headers, json={"user_id": users["bob"].id})
    assert inactive.status_code == 422

    other_org = Organization(name="Other Org", slug="other-org-members")
    db_session.add(other_org)
    db_session.flush()
    outsider = User(
        full_name="Olive Outsider",
        email="olive@other.example",
        hashed_password=users["admin"].hashed_password,
        role=UserRole.ADMIN,
        is_active=True,
        organization_id=other_org.id,
    )
    db_session.add(outsider)
    db_session.flush()

    foreign = client.post(url, headers=manager_headers, json={"user_id": outsider.id})
    assert foreign.status_code == 404
    token = create_access_token(subject=outsider.id, role=outsider.role.value)
    outsider_headers = {"Authorization": f"Bearer {token}"}
    assert client.get(url, headers=outsider_headers).status_code == 404
    body = {"user_id": outsider.id}
    assert client.post(url, headers=outsider_headers, json=body).status_code == 404


def test_deleting_a_user_removes_their_memberships(
    client, admin_headers, manager_headers, users, project_id
):
    alice_id = users["alice"].id
    client.post(
        f"/api/v1/projects/{project_id}/members",
        headers=manager_headers,
        json={"user_id": alice_id},
    )
    assert client.delete(f"/api/v1/users/{alice_id}", headers=admin_headers).status_code == 204
    assert alice_id not in _member_ids(client, manager_headers, project_id)
