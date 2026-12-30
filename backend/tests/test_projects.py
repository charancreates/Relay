def test_projects_crud_and_cascade_delete(client, admin_headers, manager_headers, users):
    create_res = client.post(
        "/api/v1/projects",
        headers=manager_headers,
        json={"name": "Alpha Launch", "description": "Initial milestone"},
    )
    assert create_res.status_code == 201
    project = create_res.json()
    project_id = project["id"]
    assert project["status"] == "active"
    assert project["owner_id"] == users["manager"].id
    assert project["task_count"] == 0
    assert project["status_counts"] == {"todo": 0, "in_progress": 0, "review": 0, "done": 0}

    task_res = client.post(
        "/api/v1/tasks",
        headers=manager_headers,
        json={
            "title": "Ship API",
            "project_id": project_id,
            "assignee_id": users["alice"].id,
            "status": "in_progress",
            "priority": "high",
        },
    )
    assert task_res.status_code == 201
    task_id = task_res.json()["id"]

    list_res = client.get("/api/v1/projects", headers=manager_headers)
    assert list_res.status_code == 200
    body = list_res.json()
    assert body["total"] == 1
    assert any(
        p["id"] == project_id
        and p["task_count"] == 1
        and p["status_counts"]["in_progress"] == 1
        for p in body["items"]
    )

    detail_res = client.get(f"/api/v1/projects/{project_id}", headers=manager_headers)
    assert detail_res.status_code == 200
    detail = detail_res.json()
    assert detail["task_count"] == 1
    assert detail["status_counts"] == {"todo": 0, "in_progress": 1, "review": 0, "done": 0}
    assert "tasks" not in detail  # lightweight metadata contract

    patch_res = client.patch(
        f"/api/v1/projects/{project_id}",
        headers=manager_headers,
        json={"status": "completed"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "completed"
    assert patch_res.json()["name"] == "Alpha Launch"

    filtered = client.get("/api/v1/projects?status=completed", headers=manager_headers)
    assert filtered.status_code == 200
    assert [p["id"] for p in filtered.json()["items"]] == [project_id]

    del_res = client.delete(f"/api/v1/projects/{project_id}", headers=admin_headers)
    assert del_res.status_code == 204
    assert client.get(f"/api/v1/projects/{project_id}", headers=admin_headers).status_code == 404
    assert client.get(f"/api/v1/tasks/{task_id}", headers=admin_headers).status_code == 404


def test_project_with_zero_tasks_edge_case(client, manager_headers, alice_headers):
    res = client.post(
        "/api/v1/projects",
        headers=manager_headers,
        json={"name": "Empty Project", "description": "No tasks yet"},
    )
    assert res.status_code == 201
    project_id = res.json()["id"]

    list_res = client.get("/api/v1/projects", headers=alice_headers)
    assert list_res.status_code == 200
    match = next(p for p in list_res.json()["items"] if p["id"] == project_id)
    assert match["task_count"] == 0

    detail_res = client.get(f"/api/v1/projects/{project_id}", headers=alice_headers)
    assert detail_res.status_code == 200
    detail = detail_res.json()
    assert detail["task_count"] == 0
    assert detail["status_counts"] == {"todo": 0, "in_progress": 0, "review": 0, "done": 0}


def test_projects_rbac_blocks(client, manager_headers, alice_headers):
    assert client.get("/api/v1/projects").status_code == 401

    create_emp = client.post("/api/v1/projects", headers=alice_headers, json={"name": "Nope"})
    assert create_emp.status_code == 403

    created = client.post("/api/v1/projects", headers=manager_headers, json={"name": "Guarded"})
    project_id = created.json()["id"]

    assert client.get(f"/api/v1/projects/{project_id}", headers=alice_headers).status_code == 200
    assert (
        client.patch(
            f"/api/v1/projects/{project_id}",
            headers=alice_headers,
            json={"name": "Hacked"},
        ).status_code
        == 403
    )
    assert client.delete(f"/api/v1/projects/{project_id}", headers=alice_headers).status_code == 403
    assert client.delete(f"/api/v1/projects/{project_id}", headers=manager_headers).status_code == 403


def test_projects_invalid_inputs_and_inactive_owner(client, admin_headers, manager_headers, users):
    assert client.get("/api/v1/projects/999999", headers=manager_headers).status_code == 404
    assert (
        client.post(
            "/api/v1/projects",
            headers=manager_headers,
            json={"name": "Bad Owner", "owner_id": 999999},
        ).status_code
        == 404
    )
    assert (
        client.post("/api/v1/projects", headers=manager_headers, json={"name": "A"}).status_code
        == 422
    )
    assert (
        client.post("/api/v1/projects", headers=manager_headers, json={"name": "   "}).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/projects",
            headers=manager_headers,
            json={"name": "Bad Status", "status": "bogus"},
        ).status_code
        == 422
    )

    project_id = client.post(
        "/api/v1/projects",
        headers=manager_headers,
        json={"name": "Null Check"},
    ).json()["id"]
    assert (
        client.patch(
            f"/api/v1/projects/{project_id}",
            headers=manager_headers,
            json={"name": None},
        ).status_code
        == 422
    )
    assert (
        client.patch(
            f"/api/v1/projects/{project_id}",
            headers=manager_headers,
            json={"status": None},
        ).status_code
        == 422
    )

    # Inactive owner rejected
    client.patch(
        f"/api/v1/users/{users['bob'].id}",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert (
        client.post(
            "/api/v1/projects",
            headers=manager_headers,
            json={"name": "Inactive Owner Project", "owner_id": users["bob"].id},
        ).status_code
        == 422
    )
