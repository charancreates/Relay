from datetime import date, timedelta


def test_dashboard_empty_database(client, alice_headers):
    res = client.get("/api/v1/dashboard", headers=alice_headers)
    assert res.status_code == 200
    data = res.json()
    assert data["total_projects"] == 0
    assert data["total_tasks"] == 0
    assert data["unassigned_tasks"] == 0
    assert data["overdue_tasks"] == 0
    assert data["tasks_by_status"] == {"todo": 0, "in_progress": 0, "done": 0}
    assert data["recent_projects"] == []
    assert len(data["employee_distribution"]) == 4
    assert all(row["total_tasks"] == 0 for row in data["employee_distribution"])


def test_dashboard_aggregations_overdue_and_zero_task_project(
    client,
    manager_headers,
    alice_headers,
    users,
):
    p1 = client.post("/api/v1/projects", headers=manager_headers, json={"name": "Active One"}).json()
    client.post("/api/v1/projects", headers=manager_headers, json={"name": "Empty Two"})

    yesterday = (date.today() - timedelta(days=1)).isoformat()
    tomorrow = (date.today() + timedelta(days=1)).isoformat()

    task_specs = [
        ("T1", "todo", users["alice"].id, yesterday),  # overdue
        ("T2", "in_progress", users["alice"].id, tomorrow),
        ("T3", "done", users["bob"].id, yesterday),  # done -> NOT overdue
        ("T4", "todo", None, None),
    ]
    for title, task_status, assignee_id, due_date in task_specs:
        res = client.post(
            "/api/v1/tasks",
            headers=manager_headers,
            json={
                "title": title,
                "project_id": p1["id"],
                "status": task_status,
                "assignee_id": assignee_id,
                "due_date": due_date,
            },
        )
        assert res.status_code == 201

    res = client.get("/api/v1/dashboard", headers=alice_headers)
    assert res.status_code == 200
    data = res.json()

    assert data["total_projects"] == 2
    assert data["total_tasks"] == 4
    assert data["unassigned_tasks"] == 1
    assert data["overdue_tasks"] == 1
    assert data["tasks_by_status"] == {"todo": 2, "in_progress": 1, "done": 1}
    assert len(data["recent_projects"]) == 2
    assert any(p["name"] == "Empty Two" and p["task_count"] == 0 for p in data["recent_projects"])

    by_email = {row["email"]: row for row in data["employee_distribution"]}
    assert by_email[users["alice"].email]["total_tasks"] == 2
    assert by_email[users["alice"].email]["todo"] == 1
    assert by_email[users["alice"].email]["in_progress"] == 1
    assert by_email[users["alice"].email]["done"] == 0
    assert by_email[users["bob"].email]["total_tasks"] == 1
    assert by_email[users["bob"].email]["done"] == 1
    assert by_email[users["manager"].email]["total_tasks"] == 0


def test_dashboard_and_users_require_auth_and_active_only_filter(
    client,
    admin_headers,
    alice_headers,
    users,
):
    assert client.get("/api/v1/dashboard").status_code == 401
    assert client.get("/api/v1/users").status_code == 401

    res = client.get("/api/v1/users", headers=alice_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 4
    assert len(body["items"]) == 4
    assert "hashed_password" not in body["items"][0]

    # Deactivate Bob and verify active_only=true excludes him
    client.patch(
        f"/api/v1/users/{users['bob'].id}",
        headers=admin_headers,
        json={"is_active": False},
    )
    active_res = client.get("/api/v1/users?active_only=true", headers=alice_headers)
    assert active_res.status_code == 200
    assert active_res.json()["total"] == 3
    assert all(u["id"] != users["bob"].id for u in active_res.json()["items"])
