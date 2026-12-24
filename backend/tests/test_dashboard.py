def test_dashboard_empty_database(client, alice_headers):
    res = client.get("/api/v1/dashboard", headers=alice_headers)
    assert res.status_code == 200
    data = res.json()
    assert data["total_projects"] == 0
    assert data["total_tasks"] == 0
    assert data["unassigned_tasks"] == 0
    assert data["tasks_by_status"] == {"todo": 0, "in_progress": 0, "done": 0}
    assert len(data["employee_distribution"]) == 4
    assert all(row["total_tasks"] == 0 for row in data["employee_distribution"])


def test_dashboard_aggregations_and_zero_task_project(client, manager_headers, alice_headers, users):
    # Project 1 with tasks, Project 2 with 0 tasks
    p1 = client.post("/api/v1/projects", headers=manager_headers, json={"name": "Active One"}).json()
    client.post("/api/v1/projects", headers=manager_headers, json={"name": "Empty Two"})

    task_specs = [
        ("T1", "todo", users["alice"].id),
        ("T2", "in_progress", users["alice"].id),
        ("T3", "done", users["bob"].id),
        ("T4", "todo", None),
    ]
    for title, task_status, assignee_id in task_specs:
        res = client.post(
            "/api/v1/tasks",
            headers=manager_headers,
            json={
                "title": title,
                "project_id": p1["id"],
                "status": task_status,
                "assignee_id": assignee_id,
            },
        )
        assert res.status_code == 201

    res = client.get("/api/v1/dashboard", headers=alice_headers)
    assert res.status_code == 200
    data = res.json()

    assert data["total_projects"] == 2
    assert data["total_tasks"] == 4
    assert data["unassigned_tasks"] == 1
    assert data["tasks_by_status"] == {"todo": 2, "in_progress": 1, "done": 1}

    by_email = {row["email"]: row for row in data["employee_distribution"]}
    assert by_email[users["alice"].email]["total_tasks"] == 2
    assert by_email[users["alice"].email]["todo"] == 1
    assert by_email[users["alice"].email]["in_progress"] == 1
    assert by_email[users["alice"].email]["done"] == 0

    assert by_email[users["bob"].email]["total_tasks"] == 1
    assert by_email[users["bob"].email]["done"] == 1

    assert by_email[users["manager"].email]["total_tasks"] == 0


def test_dashboard_and_users_require_auth(client, alice_headers):
    assert client.get("/api/v1/dashboard").status_code == 401
    assert client.get("/api/v1/users").status_code == 401

    res = client.get("/api/v1/users", headers=alice_headers)
    assert res.status_code == 200
    assert len(res.json()) == 4
    assert "hashed_password" not in res.json()[0]
