import pytest


@pytest.fixture()
def project_id(client, manager_headers) -> int:
    res = client.post("/api/v1/projects", headers=manager_headers, json={"name": "Old Work"})
    assert res.status_code == 201
    return res.json()["id"]


def _archive(client, headers, project_id: int):
    return client.post(f"/api/v1/projects/{project_id}/archive", headers=headers)


def _restore(client, headers, project_id: int):
    return client.post(f"/api/v1/projects/{project_id}/restore", headers=headers)


def _listed_ids(client, headers, query: str = "") -> list[int]:
    res = client.get(f"/api/v1/projects{query}", headers=headers)
    assert res.status_code == 200
    assert res.json()["total"] == len(res.json()["items"])
    return [project["id"] for project in res.json()["items"]]


def test_archive_records_who_and_when_and_restore_clears_it(
    client, admin_headers, manager_headers, users, project_id
):
    archived = _archive(client, manager_headers, project_id)
    assert archived.status_code == 200
    assert archived.json()["status"] == "archived"
    assert archived.json()["archived_by"]["id"] == users["manager"].id
    assert archived.json()["archived_at"] is not None
    assert _archive(client, manager_headers, project_id).status_code == 409

    restored = _restore(client, admin_headers, project_id)
    assert restored.status_code == 200
    assert restored.json()["status"] == "active"
    assert restored.json()["archived_by"] is None
    assert restored.json()["archived_at"] is None
    assert _restore(client, admin_headers, project_id).status_code == 409


def test_archived_projects_are_hidden_from_the_default_list(client, manager_headers, project_id):
    _archive(client, manager_headers, project_id)
    assert _listed_ids(client, manager_headers) == []
    assert _listed_ids(client, manager_headers, "?status=archived") == [project_id]
    assert _listed_ids(client, manager_headers, "?include_archived=true") == [project_id]

    _restore(client, manager_headers, project_id)
    assert _listed_ids(client, manager_headers) == [project_id]
    assert _listed_ids(client, manager_headers, "?status=archived") == []


def test_employees_cannot_archive_or_restore(client, manager_headers, alice_headers, project_id):
    assert _archive(client, alice_headers, project_id).status_code == 403
    _archive(client, manager_headers, project_id)
    assert _restore(client, alice_headers, project_id).status_code == 403


def test_status_archived_is_rejected_by_create_and_edit(client, manager_headers, project_id):
    edited = client.patch(
        f"/api/v1/projects/{project_id}", headers=manager_headers, json={"status": "archived"}
    )
    assert edited.status_code == 422
    created = client.post(
        "/api/v1/projects", headers=manager_headers, json={"name": "New", "status": "archived"}
    )
    assert created.status_code == 422


def test_archived_project_and_its_tasks_are_read_only(
    client, manager_headers, alice_headers, users, project_id
):
    task_id = client.post(
        "/api/v1/tasks",
        headers=manager_headers,
        json={"title": "Existing", "project_id": project_id, "assignee_id": users["alice"].id},
    ).json()["id"]
    _archive(client, manager_headers, project_id)

    project_url = f"/api/v1/projects/{project_id}"
    task_url = f"/api/v1/tasks/{task_id}"
    blocked = [
        client.patch(project_url, headers=manager_headers, json={"name": "Renamed"}),
        client.post(
            f"{project_url}/members", headers=manager_headers, json={"user_id": users["bob"].id}
        ),
        client.delete(f"{project_url}/members/{users['alice'].id}", headers=manager_headers),
        client.patch(task_url, headers=manager_headers, json={"title": "Renamed"}),
        client.patch(f"{task_url}/status", headers=alice_headers, json={"status": "done"}),
        client.delete(task_url, headers=manager_headers),
    ]
    assert [res.status_code for res in blocked] == [409] * len(blocked)

    visible = client.get(task_url, headers=alice_headers)
    assert visible.status_code == 200
    assert visible.json()["project_is_archived"] is True

    _restore(client, manager_headers, project_id)
    moved = client.patch(f"{task_url}/status", headers=alice_headers, json={"status": "done"})
    assert moved.status_code == 200
    assert moved.json()["project_is_archived"] is False


def test_dashboard_and_workload_leave_out_archived_projects(
    client, manager_headers, users, project_id
):
    client.post(
        "/api/v1/tasks",
        headers=manager_headers,
        json={"title": "Existing", "project_id": project_id, "assignee_id": users["alice"].id},
    )
    _archive(client, manager_headers, project_id)

    summary = client.get("/api/v1/dashboard", headers=manager_headers).json()
    assert summary["total_projects"] == 0
    assert summary["total_tasks"] == 0
    assert summary["recent_projects"] == []
    assert all(row["total_tasks"] == 0 for row in summary["employee_distribution"])

    workload = client.get("/api/v1/dashboard/workload", headers=manager_headers).json()
    assert workload["projects"] == []
    assert all(member["active_tasks"] == 0 for member in workload["members"])


def test_archiving_notifies_everyone_except_the_person_who_did_it(
    client, admin_headers, manager_headers, alice_headers, bob_headers, users, project_id
):
    _archive(client, manager_headers, project_id)

    # Alice and Bob are not members of the project, and hear about it too.
    for headers in (admin_headers, alice_headers, bob_headers):
        [item] = client.get("/api/v1/notifications", headers=headers).json()["items"]
        assert item["type"] == "project_archived"
        assert item["message"] == f'{users["manager"].full_name} archived the project "Old Work"'
        assert item["project_id"] == project_id
    assert client.get("/api/v1/notifications", headers=manager_headers).json()["items"] == []
