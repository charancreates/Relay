def _create_project(client, manager_headers, name="Task Board Project"):
    res = client.post("/api/v1/projects", headers=manager_headers, json={"name": name})
    assert res.status_code == 201
    return res.json()["id"]


def test_tasks_crud_and_clear_assignee(client, manager_headers, users):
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
    assert patched.json()["title"] == "Build Kanban"

    # Delete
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

    # Assigned employee CAN move status
    ok_alice = client.patch(
        f"/api/v1/tasks/{task_id}/status",
        headers=alice_headers,
        json={"status": "in_progress"},
    )
    assert ok_alice.status_code == 200
    assert ok_alice.json()["status"] == "in_progress"

    # Other employee gets 403
    blocked_bob = client.patch(
        f"/api/v1/tasks/{task_id}/status",
        headers=bob_headers,
        json={"status": "done"},
    )
    assert blocked_bob.status_code == 403

    # Manager and admin CAN update any task's status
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

    # Employee cannot create, full-edit, or delete tasks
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


def test_tasks_search_filter_and_sort(client, manager_headers, alice_headers, users):
    project_id = _create_project(client, manager_headers)
    specs = [
        ("Low task", "alpha note", "todo", "low", users["alice"].id),
        ("Urgent fix", "production bug", "in_progress", "urgent", users["bob"].id),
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
    assert search_res.status_code == 200
    assert [t["title"] for t in search_res.json()] == ["High task"]

    # Filter by status
    status_res = client.get(f"/api/v1/tasks?project_id={project_id}&status=todo", headers=alice_headers)
    assert status_res.status_code == 200
    assert {t["title"] for t in status_res.json()} == {"Low task", "Medium unassigned"}

    # Filter by assignee
    assignee_res = client.get(
        f"/api/v1/tasks?project_id={project_id}&assignee_id={users['alice'].id}",
        headers=alice_headers,
    )
    assert assignee_res.status_code == 200
    assert {t["title"] for t in assignee_res.json()} == {"Low task", "High task"}

    # Filter unassigned
    unassigned_res = client.get(
        f"/api/v1/tasks?project_id={project_id}&unassigned=true",
        headers=alice_headers,
    )
    assert unassigned_res.status_code == 200
    assert [t["title"] for t in unassigned_res.json()] == ["Medium unassigned"]

    # Semantic priority sort (NOT alphabetical)
    prio_desc = client.get(
        f"/api/v1/tasks?project_id={project_id}&sort_by=priority&sort_order=desc",
        headers=alice_headers,
    )
    assert [t["priority"] for t in prio_desc.json()] == ["urgent", "high", "medium", "low"]

    prio_asc = client.get(
        f"/api/v1/tasks?project_id={project_id}&sort_by=priority&sort_order=asc",
        headers=alice_headers,
    )
    assert [t["priority"] for t in prio_asc.json()] == ["low", "medium", "high", "urgent"]

    # Created-at sort (deterministic via id tiebreaker)
    created_asc = client.get(
        f"/api/v1/tasks?project_id={project_id}&sort_by=created_at&sort_order=asc",
        headers=alice_headers,
    )
    assert [t["id"] for t in created_asc.json()] == created_ids

    created_desc = client.get(
        f"/api/v1/tasks?project_id={project_id}&sort_by=created_at&sort_order=desc",
        headers=alice_headers,
    )
    assert [t["id"] for t in created_desc.json()] == list(reversed(created_ids))


def test_tasks_invalid_inputs(client, manager_headers):
    project_id = _create_project(client, manager_headers)
    assert client.get("/api/v1/tasks").status_code == 401
    assert client.get("/api/v1/tasks/999999", headers=manager_headers).status_code == 404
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
