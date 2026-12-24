def _create_project(client, manager_headers, name="Task Board Project"):
    res = client.post("/api/v1/projects", headers=manager_headers, json={"name": name})
    assert res.status_code == 201
    return res.json()["id"]


def test_tasks_crud_clear_assignee_and_activity_log(client, manager_headers, alice_headers, users):
    project_id = _create_project(client, manager_headers)

    created = client.post(
        "/api/v1/tasks",
        headers=manager_headers,
        json={
            "title": "Build Kanban",
            "description": "Drag and drop cards",
            "project_id": project_id,
            "assignee_id": users["alice"].id,
            "priority": "high",
        },
    )
    assert created.status_code == 201
    task_id = created.json()["id"]
    assert created.json()["status"] == "todo"
    assert created.json()["assignee"]["id"] == users["alice"].id

    # Alice moves status
    status_res = client.patch(
        f"/api/v1/tasks/{task_id}/status",
        headers=alice_headers,
        json={"status": "in_progress"},
    )
    assert status_res.status_code == 200

    # Explicitly clear nullable assignee_id via PATCH
    patched = client.patch(
        f"/api/v1/tasks/{task_id}",
        headers=manager_headers,
        json={"assignee_id": None, "priority": "urgent"},
    )
    assert patched.status_code == 200
    assert patched.json()["assignee_id"] is None
    assert patched.json()["assignee"] is None
    assert patched.json()["priority"] == "urgent"

    # Verify atomic activity log entries
    activity_res = client.get(f"/api/v1/tasks/{task_id}/activity", headers=manager_headers)
    assert activity_res.status_code == 200
    actions = [entry["action"] for entry in activity_res.json()]
    assert "created" in actions
    assert "assigned" in actions
    assert "status_changed" in actions
    assert "unassigned" in actions
    assert "updated" in actions

    assert client.delete(f"/api/v1/tasks/{task_id}", headers=manager_headers).status_code == 204
    assert client.get(f"/api/v1/tasks/{task_id}", headers=manager_headers).status_code == 404


def test_task_status_patch_rbac(client, admin_headers, manager_headers, alice_headers, bob_headers, users):
    project_id = _create_project(client, manager_headers)
    task = client.post(
        "/api/v1/tasks",
        headers=manager_headers,
        json={
            "title": "Alice's Task",
            "project_id": project_id,
            "assignee_id": users["alice"].id,
        },
    ).json()
    task_id = task["id"]

    assert (
        client.patch(
            f"/api/v1/tasks/{task_id}/status",
            headers=alice_headers,
            json={"status": "in_progress"},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/tasks/{task_id}/status",
            headers=bob_headers,
            json={"status": "done"},
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/v1/tasks/{task_id}/status",
            headers=manager_headers,
            json={"status": "done"},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/tasks/{task_id}/status",
            headers=admin_headers,
            json={"status": "todo"},
        ).status_code
        == 200
    )
    assert (
        client.post(
            "/api/v1/tasks",
            headers=alice_headers,
            json={"title": "Unauthorized", "project_id": project_id},
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/v1/tasks/{task_id}",
            headers=alice_headers,
            json={"title": "Nope"},
        ).status_code
        == 403
    )
    assert client.delete(f"/api/v1/tasks/{task_id}", headers=alice_headers).status_code == 403


def test_tasks_search_escape_filter_pagination_and_sort(client, manager_headers, alice_headers, users):
    project_id = _create_project(client, manager_headers)
    specs = [
        ("Low task", "alpha note", "todo", "low", users["alice"].id),
        ("Urgent fix", "100% production_bug", "in_progress", "urgent", users["bob"].id),
        ("High task", "BETA feature", "done", "high", users["alice"].id),
        ("Medium unassigned", "cleanup", "todo", "medium", None),
    ]
    created_ids = []
    for title, desc, task_status, priority, assignee_id in specs:
        res = client.post(
            "/api/v1/tasks",
            headers=manager_headers,
            json={
                "title": title,
                "description": desc,
                "status": task_status,
                "priority": priority,
                "project_id": project_id,
                "assignee_id": assignee_id,
            },
        )
        assert res.status_code == 201
        created_ids.append(res.json()["id"])

    # Case-insensitive search across description
    search_res = client.get(f"/api/v1/tasks?project_id={project_id}&search=beta", headers=alice_headers)
    assert [t["title"] for t in search_res.json()["items"]] == ["High task"]

    # Escaped LIKE wildcards: literal `%` and `_` must NOT match everything
    pct_res = client.get(
        f"/api/v1/tasks?project_id={project_id}&search=100%25",
        headers=alice_headers,
    )
    assert [t["title"] for t in pct_res.json()["items"]] == ["Urgent fix"]

    underscore_res = client.get(
        f"/api/v1/tasks?project_id={project_id}&search=production_bug",
        headers=alice_headers,
    )
    assert [t["title"] for t in underscore_res.json()["items"]] == ["Urgent fix"]

    # Whitespace search is safely ignored (returns all 4)
    ws_res = client.get(f"/api/v1/tasks?project_id={project_id}&search=%20%20", headers=alice_headers)
    assert ws_res.json()["total"] == 4

    # Filter by status, priority, assignee, unassigned
    status_res = client.get(f"/api/v1/tasks?project_id={project_id}&status=todo", headers=alice_headers)
    assert {t["title"] for t in status_res.json()["items"]} == {"Low task", "Medium unassigned"}

    priority_res = client.get(
        f"/api/v1/tasks?project_id={project_id}&priority=urgent",
        headers=alice_headers,
    )
    assert [t["title"] for t in priority_res.json()["items"]] == ["Urgent fix"]

    assignee_res = client.get(
        f"/api/v1/tasks?project_id={project_id}&assignee_id={users['alice'].id}",
        headers=alice_headers,
    )
    assert {t["title"] for t in assignee_res.json()["items"]} == {"Low task", "High task"}

    unassigned_res = client.get(
        f"/api/v1/tasks?project_id={project_id}&unassigned=true",
        headers=alice_headers,
    )
    assert [t["title"] for t in unassigned_res.json()["items"]] == ["Medium unassigned"]

    # Pagination
    page1 = client.get(
        f"/api/v1/tasks?project_id={project_id}&sort_by=priority&sort_order=desc&limit=2&offset=0",
        headers=alice_headers,
    ).json()
    page2 = client.get(
        f"/api/v1/tasks?project_id={project_id}&sort_by=priority&sort_order=desc&limit=2&offset=2",
        headers=alice_headers,
    ).json()
    assert page1["total"] == 4
    assert [t["priority"] for t in page1["items"]] == ["urgent", "high"]
    assert [t["priority"] for t in page2["items"]] == ["medium", "low"]

    # Created-at sort (deterministic via id tiebreaker)
    created_asc = client.get(
        f"/api/v1/tasks?project_id={project_id}&sort_by=created_at&sort_order=asc",
        headers=alice_headers,
    )
    assert [t["id"] for t in created_asc.json()["items"]] == created_ids

    created_desc = client.get(
        f"/api/v1/tasks?project_id={project_id}&sort_by=created_at&sort_order=desc",
        headers=alice_headers,
    )
    assert [t["id"] for t in created_desc.json()["items"]] == list(reversed(created_ids))


def test_tasks_invalid_inputs_and_inactive_assignee(
    client,
    admin_headers,
    manager_headers,
    users,
):
    project_id = _create_project(client, manager_headers)
    assert client.get("/api/v1/tasks").status_code == 401
    assert client.get("/api/v1/tasks/999999", headers=manager_headers).status_code == 404
    assert (
        client.post(
            "/api/v1/tasks",
            headers=manager_headers,
            json={"title": "   ", "project_id": project_id},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/tasks",
            headers=manager_headers,
            json={"title": "Orphan", "project_id": 999999},
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/v1/tasks",
            headers=manager_headers,
            json={"title": "Bad Assignee", "project_id": project_id, "assignee_id": 999999},
        ).status_code
        == 404
    )
    assert (
        client.get("/api/v1/tasks?sort_by=invalid", headers=manager_headers).status_code == 422
    )
    assert (
        client.get("/api/v1/tasks?status=invalid", headers=manager_headers).status_code == 422
    )
    # Conflicting assignee_id + unassigned=true must be rejected
    assert (
        client.get(
            f"/api/v1/tasks?assignee_id={users['alice'].id}&unassigned=true",
            headers=manager_headers,
        ).status_code
        == 422
    )

    task_id = client.post(
        "/api/v1/tasks",
        headers=manager_headers,
        json={"title": "Null Guard", "project_id": project_id},
    ).json()["id"]
    for bad_patch in ({"title": None}, {"status": None}, {"priority": None}):
        assert (
            client.patch(
                f"/api/v1/tasks/{task_id}",
                headers=manager_headers,
                json=bad_patch,
            ).status_code
            == 422
        )

    # Inactive user cannot be assigned to a task
    client.patch(
        f"/api/v1/users/{users['bob'].id}",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert (
        client.post(
            "/api/v1/tasks",
            headers=manager_headers,
            json={
                "title": "To Inactive User",
                "project_id": project_id,
                "assignee_id": users["bob"].id,
            },
        ).status_code
        == 422
    )
