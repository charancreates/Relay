import pytest
from sqlalchemy.exc import IntegrityError

from app.models import Organization, Project, Task, User, UserRole


def test_organization_isolation_across_endpoints(client, admin_headers, manager_headers, users):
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

    assert client.get("/api/v1/projects", headers=org_b_headers).json()["items"] == []
    assert client.get("/api/v1/tasks", headers=org_b_headers).json()["items"] == []
    dash_b = client.get("/api/v1/dashboard", headers=org_b_headers).json()
    assert dash_b["total_projects"] == 0
    assert dash_b["total_tasks"] == 0
    assert len(dash_b["employee_distribution"]) == 1
    assert dash_b["employee_distribution"][0]["email"] == "ben@bravo.dev"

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
    assert client.get(f"/api/v1/tasks/{task_a['id']}/activity", headers=org_b_headers).status_code == 404
    assert (
        client.patch(
            f"/api/v1/users/{users['alice'].id}",
            headers=org_b_headers,
            json={"role": "admin"},
        ).status_code
        == 404
    )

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
    assert client.get(f"/api/v1/projects/{project_a['id']}", headers=admin_headers).status_code == 200


def test_database_enforces_tenant_composite_fk_and_case_insensitive_email(db_session, users):
    other_org = Organization(name="Other Org", slug="other-org-db")
    db_session.add(other_org)
    db_session.flush()

    other_project = Project(
        name="Other Project",
        organization_id=other_org.id,
        owner_id=None,
    )
    db_session.add(other_project)
    db_session.flush()

    # Cross-org task assignee must be rejected by PostgreSQL composite FK.
    with db_session.begin_nested():
        db_session.add(
            Task(
                title="Cross Tenant DB Violation",
                position=0,
                project_id=other_project.id,
                organization_id=other_org.id,
                assignee_id=users["alice"].id,
            )
        )
        with pytest.raises(IntegrityError):
            db_session.flush()

    # The same email in another organization is fine.
    db_session.add(
        User(
            full_name="Alice Elsewhere",
            email=users["alice"].email,
            hashed_password="fake",
            role=UserRole.EMPLOYEE,
            organization_id=other_org.id,
        )
    )
    db_session.flush()

    # A case-insensitive duplicate inside one organization is rejected by PostgreSQL.
    with db_session.begin_nested():
        db_session.add(
            User(
                full_name="Duplicate Email",
                email=users["alice"].email.upper(),
                hashed_password="fake",
                role=UserRole.EMPLOYEE,
                organization_id=other_org.id,
            )
        )
        with pytest.raises(IntegrityError):
            db_session.flush()


def test_removing_a_person_keeps_their_projects_and_tasks(
    client, db_session, admin_headers, manager_headers, users
):
    project = client.post(
        "/api/v1/projects", headers=manager_headers, json={"name": "Handover"}
    ).json()
    body = {"title": "Stay", "project_id": project["id"], "assignee_id": users["manager"].id}
    task = client.post("/api/v1/tasks", headers=manager_headers, json=body).json()

    url = f"/api/v1/users/{users['manager'].id}"
    assert client.delete(url, headers=admin_headers).status_code == 204
    db_session.expire_all()

    project = client.get(f"/api/v1/projects/{project['id']}", headers=admin_headers).json()
    assert project["owner"] is None
    task = client.get(f"/api/v1/tasks/{task['id']}", headers=admin_headers).json()
    assert task["assignee"] is None


def test_team_management_rbac_flow(client, admin_headers, manager_headers, alice_headers, users):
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

    promoted = client.patch(
        f"/api/v1/users/{cara_id}",
        headers=admin_headers,
        json={"role": "manager"},
    )
    assert promoted.status_code == 200
    assert promoted.json()["role"] == "manager"

    # Admin cannot send explicit null on non-nullable fields
    assert (
        client.patch(
            f"/api/v1/users/{cara_id}",
            headers=admin_headers,
            json={"full_name": None},
        ).status_code
        == 422
    )
    assert (
        client.patch(
            f"/api/v1/users/{cara_id}",
            headers=admin_headers,
            json={"is_active": None},
        ).status_code
        == 422
    )

    # Admin cannot remove, demote, or deactivate self
    assert client.delete(f"/api/v1/users/{users['admin'].id}", headers=admin_headers).status_code == 400
    assert (
        client.patch(
            f"/api/v1/users/{users['admin'].id}",
            headers=admin_headers,
            json={"role": "employee"},
        ).status_code
        == 400
    )
    assert (
        client.patch(
            f"/api/v1/users/{users['admin'].id}",
            headers=admin_headers,
            json={"is_active": False},
        ).status_code
        == 400
    )

    assert client.delete(f"/api/v1/users/{cara_id}", headers=admin_headers).status_code == 204
