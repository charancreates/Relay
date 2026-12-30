import pytest


@pytest.fixture()
def project_id(client, manager_headers) -> int:
    res = client.post("/api/v1/projects", headers=manager_headers, json={"name": "Board"})
    assert res.status_code == 201
    return res.json()["id"]


@pytest.fixture()
def make_task(client, manager_headers, project_id):
    def _make(title: str, **fields) -> int:
        res = client.post(
            "/api/v1/tasks",
            headers=manager_headers,
            json={"title": title, "project_id": project_id, **fields},
        )
        assert res.status_code == 201
        return res.json()["id"]

    return _make


def _columns(client, headers, project_id: int, query: str = "") -> dict[str, list[int]]:
    res = client.get(f"/api/v1/projects/{project_id}/board{query}", headers=headers)
    assert res.status_code == 200
    columns: dict[str, list[int]] = {}
    for task in res.json():
        columns.setdefault(task["status"], []).append(task["id"])
    return columns


def _move(client, headers, task_id: int, status: str, before: int | None = None):
    return client.patch(
        f"/api/v1/tasks/{task_id}/move",
        headers=headers,
        json={"status": status, "before_task_id": before},
    )


def test_moves_save_status_and_position(client, manager_headers, project_id, make_task):
    a, b, c = make_task("Task A"), make_task("Task B"), make_task("Task C")
    assert _columns(client, manager_headers, project_id) == {"todo": [a, b, c]}

    # Reorder inside a column
    assert _move(client, manager_headers, c, "todo", before=a).status_code == 200
    assert _columns(client, manager_headers, project_id) == {"todo": [c, a, b]}

    # Move to another column, at the end and then above another card
    moved = _move(client, manager_headers, a, "review")
    assert moved.json()["status"] == "review"
    _move(client, manager_headers, b, "review", before=a)
    assert _columns(client, manager_headers, project_id) == {"todo": [c], "review": [b, a]}

    actions = [
        entry["action"]
        for entry in client.get(f"/api/v1/tasks/{c}/activity", headers=manager_headers).json()
    ]
    assert actions == ["created"]  # reordering alone is not logged


def test_other_status_changes_go_to_the_end_of_the_column(
    client, manager_headers, project_id, make_task
):
    first = make_task("Already there", status="review")
    a, b = make_task("Task A"), make_task("Task B")
    client.patch(f"/api/v1/tasks/{b}/status", headers=manager_headers, json={"status": "review"})
    client.patch(f"/api/v1/tasks/{a}", headers=manager_headers, json={"status": "review"})
    assert _columns(client, manager_headers, project_id) == {"review": [first, b, a]}


def test_move_permissions(client, alice_headers, bob_headers, manager_headers, users, make_task):
    task_id = make_task("Alice's task", assignee_id=users["alice"].id)
    assert _move(client, bob_headers, task_id, "review").status_code == 403
    assert client.get(f"/api/v1/tasks/{task_id}", headers=bob_headers).json()["status"] == "todo"
    assert _move(client, alice_headers, task_id, "review").status_code == 200
    assert _move(client, manager_headers, task_id, "done").status_code == 200


def test_invalid_moves_change_nothing(client, manager_headers, project_id, make_task):
    a, b = make_task("Task A"), make_task("Task B")
    other = client.post(
        "/api/v1/projects", headers=manager_headers, json={"name": "Other"}
    ).json()["id"]
    foreign = client.post(
        "/api/v1/tasks", headers=manager_headers, json={"title": "Foreign", "project_id": other}
    ).json()["id"]

    assert _move(client, manager_headers, a, "todo", before=a).status_code == 422
    assert _move(client, manager_headers, a, "nonsense").status_code == 422
    assert _move(client, manager_headers, 999999, "todo").status_code == 404
    assert _move(client, manager_headers, a, "review", before=b).status_code == 409
    assert _move(client, manager_headers, a, "todo", before=foreign).status_code == 409
    assert _columns(client, manager_headers, project_id) == {"todo": [a, b]}


def test_archived_board_is_visible_but_cannot_change(
    client, manager_headers, project_id, make_task
):
    task_id = make_task("Task A")
    client.post(f"/api/v1/projects/{project_id}/archive", headers=manager_headers)
    assert _move(client, manager_headers, task_id, "done").status_code == 409
    assert _columns(client, manager_headers, project_id) == {"todo": [task_id]}


def test_board_filters(client, manager_headers, users, project_id, make_task):
    alice_id = users["alice"].id
    a = make_task("Fix login", priority="high", assignee_id=alice_id)
    b = make_task("Fix logout", priority="low", assignee_id=alice_id)
    c = make_task("Write docs", priority="high")

    def listed(query: str) -> list[int]:
        return _columns(client, manager_headers, project_id, query).get("todo", [])

    assert listed(f"?assignee_id={alice_id}") == [a, b]
    assert listed("?priority=high") == [a, c]
    assert listed(f"?assignee_id={alice_id}&priority=high") == [a]
    assert listed("?unassigned=true") == [c]
    assert listed("?search=fix") == [a, b]
    assert (
        client.get("/api/v1/projects/999999/board", headers=manager_headers).status_code == 404
    )


def test_review_is_counted_everywhere(client, manager_headers, users, project_id, make_task):
    make_task("In review", status="review", assignee_id=users["alice"].id)
    project = client.get(f"/api/v1/projects/{project_id}", headers=manager_headers).json()
    assert project["status_counts"] == {"todo": 0, "in_progress": 0, "review": 1, "done": 0}
    assert project["task_count"] == 1

    summary = client.get("/api/v1/dashboard", headers=manager_headers).json()
    assert summary["tasks_by_status"]["review"] == 1
    workload = client.get("/api/v1/dashboard/workload", headers=manager_headers).json()
    alice = next(m for m in workload["members"] if m["user_id"] == users["alice"].id)
    assert (alice["review"], alice["active_tasks"]) == (1, 1)
