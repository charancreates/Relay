def test_organization_isolation_across_endpoints(client, admin_headers, manager_headers, users):
    # Org A creates a project and a task
    project_a = client.post(
        "/api/v1/projects",
        headers=manager_headers,
        json={"name": "Secret Org A Project"},
    ).json()
    task_a = client.post(
        "/api/v1/tasks",
        headers=manager_headers,
        json={
            "title": "Secret Org A Task",
            "project_id": project_a["id"],
            "assignee_id": users["alice"].id,
        },
    ).json()

    # Org B signs up fresh -> gets its own org as admin with empty workspace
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
    assert org_b["user"]["role"] == "admin"
    assert org_b["user"]["organization_id"] != users["admin"].organization_id

    # Org B sees ONLY its own empty workspace
    assert client.get("/api/v1/projects", headers=org_b_headers).json() == []
    assert client.get("/api/v1/tasks", headers=org_b_headers).json() == []
    dash_b = client.get("/api/v1/dashboard", headers=org_b_headers).json()
    assert dash_b["total_projects"] == 0
    assert dash_b["total_tasks"] == 0
    assert len(dash_b["employee_distribution"]) == 1
    assert dash_b["employee_distribution"][0]["email"] == "ben@bravo.dev"

    # Org B cannot access or mutate Org A's project, task, or users
    assert client.get(f"/api/v1/projects/{project_a['id']}", headers=org_b_headers).status_code == 404
    assert (
        client.patch(
            f"/api/v1/projects/{project_a['id']}",
            headers=org_b_headers,
            json={"name": "Stolen"},
        ).status_code
        == 404
    )
    assert client.delete(f"/api/v1/projects/{project_a['id']}", headers=org_b_headers).status_code == 404
    assert client.get(f"/api/v1/tasks/{task_a['id']}", headers=org_b_headers).status_code == 404
    assert (
        client.patch(
            f"/api/v1/users/{users['alice'].id}",
            headers=org_b_headers,
            json={"role": "admin"},
        ).status_code
        == 404
    )

    # Org B cannot assign Org A's user to an Org B project
    project_b = client.post(
        "/api/v1/projects",
        headers=org_b_headers,
        json={"name": "Bravo Project"},
    ).json()
    bad_assign = client.post(
        "/api/v1/tasks",
        headers=org_b_headers,
        json={
            "title": "Cross-org task",
            "project_id": project_b["id"],
            "assignee_id": users["alice"].id,
        },
    )
    assert bad_assign.status_code == 404

    # Org A still sees its own project intact
    assert client.get(f"/api/v1/projects/{project_a['id']}", headers=admin_headers).status_code == 200


def test_team_management_rbac_flow(client, admin_headers, manager_headers, alice_headers, users):
    # Employee cannot add teammates
    assert (
        client.post(
            "/api/v1/users",
            headers=alice_headers,
            json={
                "full_name": "Unauthorized Add",
                "email": "nope@test.dev",
                "password": "Password123!",
                "role": "employee",
            },
        ).status_code
        == 403
    )

    # Manager cannot add Admin or Manager
    assert (
        client.post(
            "/api/v1/users",
            headers=manager_headers,
            json={
                "full_name": "Sneaky Manager",
                "email": "sneaky@test.dev",
                "password": "Password123!",
                "role": "manager",
            },
        ).status_code
        == 403
    )

    # Manager CAN add an Employee
    added_emp = client.post(
        "/api/v1/users",
        headers=manager_headers,
        json={
            "full_name": "Cara Dev",
            "email": "cara@test.dev",
            "password": "Password123!",
            "role": "employee",
        },
    )
    assert added_emp.status_code == 201
    cara_id = added_emp.json()["id"]

    # Admin promotes Cara to manager
    promoted = client.patch(
        f"/api/v1/users/{cara_id}",
        headers=admin_headers,
        json={"role": "manager"},
    )
    assert promoted.status_code == 200
    assert promoted.json()["role"] == "manager"

    # Admin cannot remove or demote self
    assert client.delete(f"/api/v1/users/{users['admin'].id}", headers=admin_headers).status_code == 400
    assert (
        client.patch(
            f"/api/v1/users/{users['admin'].id}",
            headers=admin_headers,
            json={"role": "employee"},
        ).status_code
        == 400
    )

    # Admin removes Cara
    assert client.delete(f"/api/v1/users/{cara_id}", headers=admin_headers).status_code == 204
