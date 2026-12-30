import pytest


@pytest.fixture()
def project_id(client, manager_headers) -> int:
    res = client.post("/api/v1/projects", headers=manager_headers, json={"name": "Alerts"})
    assert res.status_code == 201
    return res.json()["id"]


def _create_task(client, headers, project_id: int, assignee_id: int | None = None) -> int:
    res = client.post(
        "/api/v1/tasks",
        headers=headers,
        json={"title": "Ship it", "project_id": project_id, "assignee_id": assignee_id},
    )
    assert res.status_code == 201
    return res.json()["id"]


def _notifications(client, headers, query: str = "") -> list[dict]:
    res = client.get(f"/api/v1/notifications{query}", headers=headers)
    assert res.status_code == 200
    return res.json()["items"]


def _unread(client, headers) -> int:
    return client.get("/api/v1/notifications/unread-count", headers=headers).json()["unread"]


def test_assignee_is_notified_when_assigned_and_reassigned(
    client, manager_headers, alice_headers, bob_headers, users, project_id
):
    task_id = _create_task(client, manager_headers, project_id, users["alice"].id)
    [item] = _notifications(client, alice_headers)
    assert item["type"] == "task_assigned"
    assert item["message"] == f'{users["manager"].full_name} assigned you the task "Ship it"'
    assert (item["project_id"], item["task_id"]) == (project_id, task_id)
    assert item["actor"]["id"] == users["manager"].id
    assert item["read_at"] is None

    url = f"/api/v1/tasks/{task_id}"
    client.patch(url, headers=manager_headers, json={"assignee_id": users["bob"].id})
    assert [n["type"] for n in _notifications(client, bob_headers)] == ["task_assigned"]
    # Saving the same assignee again is not a reassignment
    client.patch(url, headers=manager_headers, json={"assignee_id": users["bob"].id})
    assert _unread(client, bob_headers) == 1
    assert _unread(client, alice_headers) == 1


def test_status_change_notifies_assignee_creator_and_owner_but_not_the_actor(
    client, admin_headers, manager_headers, alice_headers, bob_headers, users, project_id
):
    # The manager owns the project, the admin creates the task, and Alice is assigned.
    task_id = _create_task(client, admin_headers, project_id, users["alice"].id)
    client.post("/api/v1/notifications/read-all", headers=alice_headers)

    client.patch(
        f"/api/v1/tasks/{task_id}/status", headers=alice_headers, json={"status": "in_progress"}
    )
    for headers in (admin_headers, manager_headers):
        [item] = _notifications(client, headers)
        assert item["type"] == "task_status_changed"
        assert item["message"].endswith('moved "Ship it" from To Do to In Progress')
    assert _unread(client, alice_headers) == 0
    assert _unread(client, bob_headers) == 0

    client.patch(
        f"/api/v1/tasks/{task_id}/move", headers=manager_headers, json={"status": "review"}
    )
    client.patch(f"/api/v1/tasks/{task_id}", headers=manager_headers, json={"status": "done"})
    assert _unread(client, alice_headers) == 2
    assert _unread(client, manager_headers) == 1


def test_moving_inside_a_column_and_self_assignment_do_not_notify(
    client, manager_headers, alice_headers, users, project_id
):
    first = _create_task(client, manager_headers, project_id, users["alice"].id)
    second = _create_task(client, manager_headers, project_id, users["manager"].id)
    client.patch(
        f"/api/v1/tasks/{second}/move",
        headers=manager_headers,
        json={"status": "todo", "before_task_id": first},
    )
    assert _unread(client, manager_headers) == 0
    assert _unread(client, alice_headers) == 1


def test_mark_one_and_all_as_read(client, manager_headers, alice_headers, users, project_id):
    for _ in range(3):
        _create_task(client, manager_headers, project_id, users["alice"].id)
    newest = _notifications(client, alice_headers)[0]["id"]

    res = client.post(f"/api/v1/notifications/{newest}/read", headers=alice_headers)
    assert res.status_code == 200
    first_read_at = res.json()["read_at"]
    assert first_read_at is not None
    assert _unread(client, alice_headers) == 2
    assert len(_notifications(client, alice_headers, "?unread_only=true")) == 2
    again = client.post(f"/api/v1/notifications/{newest}/read", headers=alice_headers)
    assert again.json()["read_at"] == first_read_at

    assert client.post("/api/v1/notifications/read-all", headers=alice_headers).status_code == 200
    assert _unread(client, alice_headers) == 0
    assert len(_notifications(client, alice_headers)) == 3  # history is kept


def test_users_only_reach_their_own_notifications(
    client, admin_headers, manager_headers, alice_headers, bob_headers, users, project_id
):
    _create_task(client, manager_headers, project_id, users["alice"].id)
    [item] = _notifications(client, alice_headers)
    for headers in (bob_headers, admin_headers):
        assert _notifications(client, headers) == []
        res = client.post(f"/api/v1/notifications/{item['id']}/read", headers=headers)
        assert res.status_code == 404
        client.post("/api/v1/notifications/read-all", headers=headers)
    assert _unread(client, alice_headers) == 1
    assert client.get("/api/v1/notifications").status_code == 401


def test_inactive_users_are_skipped_and_history_survives_task_deletion(
    client, admin_headers, manager_headers, alice_headers, users, project_id
):
    task_id = _create_task(client, manager_headers, project_id, users["alice"].id)
    alice_url = f"/api/v1/users/{users['alice'].id}"
    client.patch(alice_url, headers=admin_headers, json={"is_active": False})
    client.patch(
        f"/api/v1/tasks/{task_id}/status", headers=manager_headers, json={"status": "done"}
    )
    client.patch(alice_url, headers=admin_headers, json={"is_active": True})
    assert _unread(client, alice_headers) == 1

    client.delete(f"/api/v1/tasks/{task_id}", headers=manager_headers)
    [item] = _notifications(client, alice_headers)
    assert item["task_id"] is None
