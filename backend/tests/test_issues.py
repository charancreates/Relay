import pytest


@pytest.fixture()
def project_id(client, manager_headers, users) -> int:
    """A project owned by the manager, with Alice as a member. Bob is not a member."""
    res = client.post("/api/v1/projects", headers=manager_headers, json={"name": "Shop"})
    assert res.status_code == 201
    project_id = res.json()["id"]
    res = client.post(
        f"/api/v1/projects/{project_id}/members",
        headers=manager_headers,
        json={"user_id": users["alice"].id},
    )
    assert res.status_code == 201
    return project_id


def _raise_issue(client, headers, project_id: int, **fields):
    return client.post(
        "/api/v1/issues",
        headers=headers,
        json={"project_id": project_id, "title": "Checkout fails", **fields},
    )


def _messages(client, headers) -> list[str]:
    items = client.get("/api/v1/notifications", headers=headers).json()["items"]
    return [item["message"] for item in items]


def test_only_project_members_and_managers_can_raise_issues(
    client, admin_headers, alice_headers, bob_headers, users, project_id
):
    created = _raise_issue(client, alice_headers, project_id, severity="critical")
    assert created.status_code == 201
    issue = created.json()
    assert (issue["status"], issue["severity"]) == ("open", "critical")
    assert issue["reporter"]["id"] == users["alice"].id
    assert _raise_issue(client, admin_headers, project_id).status_code == 201
    assert _raise_issue(client, bob_headers, project_id).status_code == 403
    assert _raise_issue(client, admin_headers, 999999).status_code == 404

    url = f"/api/v1/issues?project_id={project_id}"
    assert client.get(url, headers=bob_headers).json()["total"] == 2
    [found] = client.get(f"{url}&severity=critical&status=open", headers=bob_headers).json()["items"]
    assert found["id"] == issue["id"]


def test_raising_an_issue_notifies_members_once(
    client, manager_headers, alice_headers, admin_headers, users, project_id
):
    issue = _raise_issue(client, admin_headers, project_id, assignee_id=users["alice"].id).json()
    admin = users["admin"].full_name
    assert _messages(client, manager_headers) == [
        f'{admin} raised the issue "Checkout fails" in Shop'
    ]
    assert _messages(client, alice_headers) == [f'{admin} assigned you the issue "Checkout fails"']
    assert _messages(client, admin_headers) == []
    items = client.get("/api/v1/notifications", headers=alice_headers).json()["items"]
    assert items[0]["issue_id"] == issue["id"]


def test_assignee_and_task_must_belong_to_the_project(
    client, manager_headers, users, project_id
):
    def create_task(in_project: int) -> int:
        body = {"title": "Pay button", "project_id": in_project}
        return client.post("/api/v1/tasks", headers=manager_headers, json=body).json()["id"]

    other = client.post("/api/v1/projects", headers=manager_headers, json={"name": "Other"}).json()
    task_id, other_task_id = create_task(project_id), create_task(other["id"])

    linked = _raise_issue(client, manager_headers, project_id, task_id=task_id)
    assert linked.json()["task"] == {"id": task_id, "title": "Pay button"}
    for fields in ({"task_id": other_task_id}, {"assignee_id": users["bob"].id}):
        assert _raise_issue(client, manager_headers, project_id, **fields).status_code == 422
        res = client.patch(
            f"/api/v1/issues/{linked.json()['id']}", headers=manager_headers, json=fields
        )
        assert res.status_code == 422

    # Deleting the task keeps the issue
    client.delete(f"/api/v1/tasks/{task_id}", headers=manager_headers)
    kept = client.get(f"/api/v1/issues/{linked.json()['id']}", headers=manager_headers)
    assert kept.json()["task"] is None


def test_close_reopen_and_history(client, manager_headers, alice_headers, bob_headers, project_id):
    issue_id = _raise_issue(client, alice_headers, project_id).json()["id"]
    url = f"/api/v1/issues/{issue_id}"
    assert client.patch(url, headers=bob_headers, json={"status": "closed"}).status_code == 403
    for headers, status in ((alice_headers, "closed"), (manager_headers, "open")):
        res = client.patch(url, headers=headers, json={"status": status})
        assert res.json()["status"] == status
    # Saving the same value again is not a change
    client.patch(url, headers=manager_headers, json={"status": "open", "severity": "high"})
    assert client.patch(url, headers=manager_headers, json={"status": None}).status_code == 422

    history = client.get(f"{url}/activity", headers=bob_headers).json()
    assert [(h["action"], h["field_name"], h["old_value"], h["new_value"]) for h in history] == [
        ("updated", "severity", "medium", "high"),
        ("status_changed", "status", "closed", "open"),
        ("status_changed", "status", "open", "closed"),
        ("created", None, None, "Checkout fails"),
    ]


def test_reassigning_notifies_and_records_names(
    client, manager_headers, alice_headers, users, project_id
):
    issue_id = _raise_issue(client, manager_headers, project_id).json()["id"]
    client.post("/api/v1/notifications/read-all", headers=alice_headers)
    url = f"/api/v1/issues/{issue_id}"
    client.patch(url, headers=manager_headers, json={"assignee_id": users["alice"].id})
    unread = client.get("/api/v1/notifications?unread_only=true", headers=alice_headers).json()
    assert [n["type"] for n in unread["items"]] == ["issue_assigned"]

    # The assignee can work on the issue, and hand it back
    res = client.patch(url, headers=alice_headers, json={"assignee_id": None})
    assert res.json()["assignee"] is None
    history = client.get(f"{url}/activity", headers=alice_headers).json()
    alice = users["alice"].full_name
    assert [(h["action"], h["old_value"], h["new_value"]) for h in history[:2]] == [
        ("unassigned", alice, None),
        ("assigned", None, alice),
    ]


def test_member_with_an_unfinished_issue_cannot_be_removed(
    client, manager_headers, users, project_id
):
    alice_id = users["alice"].id
    issue = _raise_issue(client, manager_headers, project_id, assignee_id=alice_id).json()
    member_url = f"/api/v1/projects/{project_id}/members/{alice_id}"
    assert client.delete(member_url, headers=manager_headers).status_code == 409
    client.patch(
        f"/api/v1/issues/{issue['id']}", headers=manager_headers, json={"status": "resolved"}
    )
    assert client.delete(member_url, headers=manager_headers).status_code == 204


def test_issue_comments(client, manager_headers, alice_headers, bob_headers, users, project_id):
    issue_id = _raise_issue(client, manager_headers, project_id).json()["id"]
    url = f"/api/v1/issues/{issue_id}/comments"
    body = f"@{users['bob'].full_name} can you reproduce this?"
    comment = client.post(url, headers=alice_headers, json={"body": body})
    assert comment.status_code == 201
    assert _messages(client, bob_headers) == [
        f'{users["alice"].full_name} mentioned you in a comment on the issue "Checkout fails"'
    ]
    one = f"{url}/{comment.json()['id']}"
    assert client.delete(one, headers=bob_headers).status_code == 403
    assert client.delete(one, headers=alice_headers).status_code == 204
    assert client.get(url, headers=bob_headers).json() == []


def test_archived_projects_keep_issues_read_only(
    client, manager_headers, alice_headers, project_id
):
    issue_id = _raise_issue(client, alice_headers, project_id).json()["id"]
    url = f"/api/v1/issues/{issue_id}"
    client.post(f"/api/v1/projects/{project_id}/archive", headers=manager_headers)

    assert _raise_issue(client, manager_headers, project_id).status_code == 409
    assert client.patch(url, headers=alice_headers, json={"status": "closed"}).status_code == 409
    late = client.post(f"{url}/comments", headers=alice_headers, json={"body": "Late"})
    assert late.status_code == 409
    issue = client.get(url, headers=alice_headers).json()
    assert (issue["status"], issue["project_is_archived"]) == ("open", True)


def test_other_organizations_cannot_see_issues(client, manager_headers, project_id):
    issue_id = _raise_issue(client, manager_headers, project_id).json()["id"]
    other = client.post(
        "/api/v1/auth/register",
        json={
            "organization_name": "Other Org",
            "full_name": "Olga Other",
            "email": "olga@other.dev",
            "password": "TestPass123!",
        },
    ).json()
    headers = {"Authorization": f"Bearer {other['access_token']}"}
    url = f"/api/v1/issues/{issue_id}"
    assert client.get(url, headers=headers).status_code == 404
    assert client.patch(url, headers=headers, json={"status": "closed"}).status_code == 404
    assert client.get(f"{url}/comments", headers=headers).status_code == 404
    assert client.get("/api/v1/issues", headers=headers).json()["total"] == 0
    assert client.get(url).status_code == 401


def test_only_admins_can_delete_issues(
    client, admin_headers, manager_headers, alice_headers, project_id
):
    issue_id = _raise_issue(client, alice_headers, project_id).json()["id"]
    url = f"/api/v1/issues/{issue_id}"
    client.post(f"{url}/comments", headers=alice_headers, json={"body": "Gone soon"})
    for headers in (alice_headers, manager_headers):
        assert client.delete(url, headers=headers).status_code == 403

    client.post(f"/api/v1/projects/{project_id}/archive", headers=manager_headers)
    assert client.delete(url, headers=admin_headers).status_code == 409
    client.post(f"/api/v1/projects/{project_id}/restore", headers=manager_headers)

    assert client.delete(url, headers=admin_headers).status_code == 204
    assert client.get(url, headers=admin_headers).status_code == 404
    assert client.delete(url, headers=admin_headers).status_code == 404
    # Notifications about it stay, without the link
    [item] = client.get("/api/v1/notifications", headers=manager_headers).json()["items"]
    assert (item["type"], item["issue_id"]) == ("issue_raised", None)
