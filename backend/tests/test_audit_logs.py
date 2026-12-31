import pytest

URL = "/api/v1/audit-logs"


@pytest.fixture()
def project_id(client, manager_headers) -> int:
    res = client.post("/api/v1/projects", headers=manager_headers, json={"name": "Website"})
    return res.json()["id"]


def _messages(client, headers, query: str = "") -> list[str]:
    """Newest first, each with the name of the person in front."""
    res = client.get(f"{URL}{query}", headers=headers)
    assert res.status_code == 200
    return [f"{item['actor_name']} {item['message']}" for item in res.json()["items"]]


def test_only_admins_can_read_the_log(client, admin_headers, manager_headers, alice_headers):
    assert client.get(URL, headers=admin_headers).status_code == 200
    assert client.get(URL, headers=manager_headers).status_code == 403
    assert client.get(URL, headers=alice_headers).status_code == 403
    assert client.get(URL).status_code == 401


def test_project_and_member_changes_are_logged(
    client, admin_headers, manager_headers, users, project_id
):
    url = f"/api/v1/projects/{project_id}"
    client.post(f"{url}/members", headers=manager_headers, json={"user_id": users["bob"].id})
    client.delete(f"{url}/members/{users['bob'].id}", headers=manager_headers)
    client.patch(url, headers=manager_headers, json={"name": "Site", "description": None})
    client.post(f"{url}/archive", headers=manager_headers)
    client.post(f"{url}/restore", headers=manager_headers)
    client.delete(url, headers=admin_headers)

    # The entries outlive the project.
    assert _messages(client, admin_headers) == [
        'Ada Admin deleted the project "Site"',
        'Maya Manager restored the project "Site"',
        'Maya Manager archived the project "Site"',
        'Maya Manager changed the name of the project "Site"',
        'Maya Manager removed Bob Patel from the project "Website"',
        'Maya Manager added Bob Patel to the project "Website"',
        'Maya Manager created the project "Website"',
    ]


def test_task_changes_are_logged(
    client, admin_headers, manager_headers, alice_headers, users, project_id
):
    body = {"title": "Ship", "project_id": project_id, "assignee_id": users["alice"].id}
    task_id = client.post("/api/v1/tasks", headers=manager_headers, json=body).json()["id"]
    url = f"/api/v1/tasks/{task_id}"
    client.patch(f"{url}/status", headers=alice_headers, json={"status": "in_progress"})
    client.patch(url, headers=manager_headers, json={"description": "Long", "priority": "high"})
    client.post(f"{url}/comments", headers=alice_headers, json={"body": "Secret words"})
    client.patch(url, headers=manager_headers, json={"assignee_id": None})
    client.delete(url, headers=manager_headers)

    messages = _messages(client, admin_headers, "?category=task")
    assert sorted(messages) == sorted(
        [
            'Maya Manager created the task "Ship"',
            'Maya Manager assigned the task "Ship" to Alice Rivera',
            'Alice Rivera moved the task "Ship" from todo to in progress',
            'Maya Manager changed the description of the task "Ship"',
            'Maya Manager changed the priority of the task "Ship" from medium to high',
            'Alice Rivera commented on the task "Ship"',
            'Maya Manager unassigned Alice Rivera from the task "Ship"',
            'Maya Manager deleted the task "Ship"',
        ]
    )


def test_issue_changes_are_logged(client, admin_headers, manager_headers, project_id):
    body = {"title": "Broken", "project_id": project_id, "severity": "high"}
    issue_id = client.post("/api/v1/issues", headers=manager_headers, json=body).json()["id"]
    url = f"/api/v1/issues/{issue_id}"
    client.patch(url, headers=manager_headers, json={"severity": "low"})
    client.delete(url, headers=admin_headers)

    assert _messages(client, admin_headers, "?category=issue") == [
        'Ada Admin deleted the issue "Broken"',
        'Maya Manager changed the severity of the issue "Broken" from high to low',
        'Maya Manager created the issue "Broken"',
    ]


def test_team_changes_are_logged_without_passwords(client, admin_headers, users):
    body = {"full_name": "Cara Dev", "email": "cara@test.dev", "password": "Password123!"}
    cara_id = client.post("/api/v1/users", headers=admin_headers, json=body).json()["id"]
    url = f"/api/v1/users/{cara_id}"
    client.patch(url, headers=admin_headers, json={"role": "manager", "is_active": False})
    # Saving the same values again changes nothing.
    client.patch(url, headers=admin_headers, json={"role": "manager"})
    client.delete(url, headers=admin_headers)

    messages = _messages(client, admin_headers, "?category=team")
    assert messages == [
        "Ada Admin removed Cara Dev from the team",
        "Ada Admin deactivated the account of Cara Dev",
        "Ada Admin changed the role of Cara Dev from employee to manager",
        "Ada Admin added Cara Dev to the team as employee",
    ]


def test_log_is_private_to_the_organization_and_can_be_filtered(
    client, admin_headers, users, project_id
):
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
    assert _messages(client, org_b_headers) == ["Ben Owner created the organization"]

    by_manager = f"?actor_id={users['manager'].id}"
    assert len(_messages(client, admin_headers, by_manager)) == 1
    assert _messages(client, admin_headers, f"?actor_id={users['admin'].id}") == []
    assert _messages(client, org_b_headers, by_manager) == []


def test_entries_keep_the_name_of_a_removed_person(
    client, admin_headers, manager_headers, users, project_id
):
    res = client.delete(f"/api/v1/users/{users['manager'].id}", headers=admin_headers)
    assert res.status_code == 204
    assert 'Maya Manager created the project "Website"' in _messages(client, admin_headers)


def test_a_refused_change_is_not_logged(client, admin_headers, alice_headers, project_id):
    before = _messages(client, admin_headers)
    assert client.delete(f"/api/v1/projects/{project_id}", headers=alice_headers).status_code == 403
    assert _messages(client, admin_headers) == before
