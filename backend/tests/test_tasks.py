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


def test_archived_project_rejects_new_tasks(client, manager_headers):
    project_id = _create_project(client, manager_headers)
    payload = {"title": "Late addition", "project_id": project_id}

    def set_project_status(status: str) -> None:
        res = client.patch(
            f"/api/v1/projects/{project_id}",
            headers=manager_headers,
            json={"status": status},
        )
        assert res.status_code == 200

    set_project_status("archived")
    blocked = client.post("/api/v1/tasks", headers=manager_headers, json=payload)
    assert blocked.status_code == 409
    listed = client.get(f"/api/v1/tasks?project_id={project_id}", headers=manager_headers)
    assert listed.json()["total"] == 0

    set_project_status("active")
    allowed = client.post("/api/v1/tasks", headers=manager_headers, json=payload)
    assert allowed.status_code == 201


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


def test_task_estimated_hours_crud_validation_sort_and_aggregates(
    client,
    manager_headers,
    alice_headers,
):
    project_id = _create_project(client, manager_headers, name="Estimate Project")

    # Reject zero, negative, and > 1000 hours
    for bad_hours in (0, -2.5, 1000.5):
        res = client.post(
            "/api/v1/tasks",
            headers=manager_headers,
            json={"title": "Bad Estimate", "project_id": project_id, "estimated_hours": bad_hours},
        )
        assert res.status_code == 422

    t1 = client.post(
        "/api/v1/tasks",
        headers=manager_headers,
        json={"title": "Quick win", "project_id": project_id, "estimated_hours": 1.5},
    ).json()
    t2 = client.post(
        "/api/v1/tasks",
        headers=manager_headers,
        json={
            "title": "Big build",
            "project_id": project_id,
            "estimated_hours": 6,
            "status": "in_progress",
        },
    ).json()
    t3 = client.post(
        "/api/v1/tasks",
        headers=manager_headers,
        json={
            "title": "Already done",
            "project_id": project_id,
            "estimated_hours": 4,
            "status": "done",
        },
    ).json()
    client.post(
        "/api/v1/tasks",
        headers=manager_headers,
        json={"title": "No estimate", "project_id": project_id},
    )

    # Project & dashboard aggregates exclude completed tasks from remaining hours
    project = client.get(f"/api/v1/projects/{project_id}", headers=alice_headers).json()
    assert project["total_estimated_hours"] == 11.5
    assert project["remaining_estimated_hours"] == 7.5

    dash = client.get("/api/v1/dashboard", headers=alice_headers).json()
    assert dash["total_estimated_hours"] == 11.5
    assert dash["remaining_estimated_hours"] == 7.5

    # Sorting keeps NULL estimates at the end in both directions
    asc = client.get(
        f"/api/v1/tasks?project_id={project_id}&sort_by=estimated_hours&sort_order=asc",
        headers=alice_headers,
    ).json()["items"]
    assert [t["title"] for t in asc] == ["Quick win", "Already done", "Big build", "No estimate"]

    desc = client.get(
        f"/api/v1/tasks?project_id={project_id}&sort_by=estimated_hours&sort_order=desc",
        headers=alice_headers,
    ).json()["items"]
    assert [t["title"] for t in desc] == ["Big build", "Already done", "Quick win", "No estimate"]

    # Updating and clearing estimated_hours updates aggregates & writes activity log
    updated = client.patch(
        f"/api/v1/tasks/{t1['id']}",
        headers=manager_headers,
        json={"estimated_hours": 2.25},
    )
    assert updated.status_code == 200
    assert updated.json()["estimated_hours"] == 2.25

    activity = client.get(f"/api/v1/tasks/{t1['id']}/activity", headers=manager_headers).json()
    assert any(
        entry["field_name"] == "estimated_hours"
        and entry["old_value"] == "1.5"
        and entry["new_value"] == "2.25"
        for entry in activity
    )

    cleared = client.patch(
        f"/api/v1/tasks/{t2['id']}",
        headers=manager_headers,
        json={"estimated_hours": None},
    )
    assert cleared.status_code == 200
    assert cleared.json()["estimated_hours"] is None

    project_after = client.get(f"/api/v1/projects/{project_id}", headers=alice_headers).json()
    assert project_after["total_estimated_hours"] == 6.25
    assert project_after["remaining_estimated_hours"] == 2.25

    assert t3["estimated_hours"] == 4.0
