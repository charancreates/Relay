import pytest

from app.core.config import settings
from app.services.attachment_service import MAX_FILE_BYTES, clean_file_name

URL = "/api/v1/attachments"
PNG = b"\x89PNG\r\n\x1a\n" + b"pixels" * 10
PDF = b"%PDF-1.7\n" + b"text" * 10


@pytest.fixture(autouse=True)
def upload_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "UPLOAD_DIR", tmp_path)
    return tmp_path


@pytest.fixture()
def project_id(client, manager_headers, users) -> int:
    """A project owned by the manager, with Alice as a member. Bob is not a member."""
    res = client.post("/api/v1/projects", headers=manager_headers, json={"name": "Files"})
    project_id = res.json()["id"]
    res = client.post(
        f"/api/v1/projects/{project_id}/members",
        headers=manager_headers,
        json={"user_id": users["alice"].id},
    )
    assert res.status_code == 201
    return project_id


@pytest.fixture()
def task_id(client, manager_headers, project_id) -> int:
    body = {"title": "With files", "project_id": project_id}
    return client.post("/api/v1/tasks", headers=manager_headers, json=body).json()["id"]


def _upload(client, headers, content: bytes = PNG, name: str = "screen.png", **target):
    return client.post(
        URL, headers=headers, data=target, files={"file": (name, content, "text/html")}
    )


def test_upload_list_and_download(
    client, alice_headers, bob_headers, users, project_id, task_id, upload_dir
):
    on_project = _upload(client, alice_headers, PDF, "Plan übersicht.pdf", project_id=project_id)
    assert on_project.status_code == 201
    file = on_project.json()
    # The type comes from the content, not from what the client claims
    assert (file["content_type"], file["size_bytes"]) == ("application/pdf", len(PDF))
    assert file["file_name"] == "Plan übersicht.pdf"
    assert file["uploaded_by"]["id"] == users["alice"].id
    assert "storage_key" not in file
    on_task = _upload(client, alice_headers, task_id=task_id).json()
    assert (on_task["project_id"], on_task["task_id"]) == (project_id, task_id)

    def names(query: str) -> list[str]:
        return [f["file_name"] for f in client.get(f"{URL}?{query}", headers=bob_headers).json()]

    assert names(f"project_id={project_id}") == ["Plan übersicht.pdf"]
    assert names(f"task_id={task_id}") == ["screen.png"]

    res = client.get(f"{URL}/{file['id']}/file", headers=bob_headers)
    assert res.content == PDF
    assert res.headers["content-type"] == "application/pdf"
    assert res.headers["x-content-type-options"] == "nosniff"
    assert res.headers["content-disposition"].startswith("attachment")
    assert not any("plan" in path.name.lower() for path in upload_dir.iterdir())


@pytest.mark.parametrize(
    ("content", "name"),
    [
        (b"", "empty.png"),
        (b"<script>alert(1)</script>", "fake.png"),
        (b"<svg xmlns='http://www.w3.org/2000/svg'/>", "drawing.svg"),
        (PNG, "page.html"),
        (PNG, "report.pdf"),
        (PNG + b"0" * MAX_FILE_BYTES, "large.png"),
    ],
)
def test_bad_files_are_refused(client, alice_headers, project_id, upload_dir, content, name):
    res = _upload(client, alice_headers, content, name, project_id=project_id)
    assert res.status_code == 422
    assert list(upload_dir.iterdir()) == []


def test_target_must_be_one_project_or_task(client, alice_headers, project_id, task_id):
    assert _upload(client, alice_headers).status_code == 422
    both = _upload(client, alice_headers, project_id=project_id, task_id=task_id)
    assert both.status_code == 422
    assert _upload(client, alice_headers, task_id=999999).status_code == 404


def test_file_names_are_cleaned():
    assert clean_file_name("../../etc/pass\r\nwd.png") == "passwd.png"
    assert clean_file_name("C:\\Users\\me\\shot.png") == "shot.png"
    assert clean_file_name("a" * 300 + ".png") == "a" * 251 + ".png"


def test_upload_and_delete_permissions(
    client, manager_headers, alice_headers, bob_headers, project_id, upload_dir
):
    assert _upload(client, bob_headers, project_id=project_id).status_code == 403
    by_manager = _upload(client, manager_headers, project_id=project_id).json()["id"]
    by_alice = _upload(client, alice_headers, project_id=project_id).json()["id"]
    also_by_alice = _upload(client, alice_headers, project_id=project_id).json()["id"]

    assert client.delete(f"{URL}/{by_manager}", headers=alice_headers).status_code == 403
    assert client.delete(f"{URL}/{by_alice}", headers=alice_headers).status_code == 204
    assert client.delete(f"{URL}/{also_by_alice}", headers=manager_headers).status_code == 204
    assert client.get(f"{URL}/{by_alice}/file", headers=alice_headers).status_code == 404
    assert len(list(upload_dir.iterdir())) == 1


def test_deleting_a_task_or_project_removes_its_stored_files(
    client, admin_headers, project_id, task_id, upload_dir
):
    _upload(client, admin_headers, task_id=task_id)
    _upload(client, admin_headers, project_id=project_id)
    client.delete(f"/api/v1/tasks/{task_id}", headers=admin_headers)
    assert len(list(upload_dir.iterdir())) == 1
    client.delete(f"/api/v1/projects/{project_id}", headers=admin_headers)
    assert list(upload_dir.iterdir()) == []


def test_archived_projects_allow_downloads_only(
    client, manager_headers, alice_headers, project_id
):
    file_id = _upload(client, alice_headers, project_id=project_id).json()["id"]
    client.post(f"/api/v1/projects/{project_id}/archive", headers=manager_headers)
    assert _upload(client, alice_headers, project_id=project_id).status_code == 409
    assert client.delete(f"{URL}/{file_id}", headers=manager_headers).status_code == 409
    assert client.get(f"{URL}/{file_id}/file", headers=alice_headers).content == PNG


def test_other_organizations_cannot_reach_files(client, alice_headers, project_id):
    file_id = _upload(client, alice_headers, project_id=project_id).json()["id"]
    other = client.post(
        "/api/v1/auth/register",
        json={
            "organization_name": "Other Org",
            "full_name": "Olga Other",
            "email": "olga@other.dev",
            "password": "TestPass123!",
        },
    ).json()
    headers = {"Authorization": f"Bearer {other['access_token']}"}
    assert client.get(f"{URL}/{file_id}/file", headers=headers).status_code == 404
    assert client.delete(f"{URL}/{file_id}", headers=headers).status_code == 404
    assert client.get(f"{URL}?project_id={project_id}", headers=headers).status_code == 404
    assert _upload(client, headers, project_id=project_id).status_code == 404
    assert client.get(f"{URL}/{file_id}/file").status_code == 401


def _file_messages(client, headers) -> list[str]:
    items = client.get("/api/v1/notifications", headers=headers).json()["items"]
    return [item["message"] for item in items if item["type"] == "file_uploaded"]


def test_project_file_notifies_members_but_not_the_uploader(
    client, manager_headers, alice_headers, bob_headers, users, project_id
):
    _upload(client, alice_headers, project_id=project_id)
    assert _file_messages(client, manager_headers) == [
        f'{users["alice"].full_name} uploaded "screen.png" to Files'
    ]
    assert _file_messages(client, alice_headers) == []
    assert _file_messages(client, bob_headers) == []


def test_task_file_notifies_assignee_creator_and_owner(
    client, admin_headers, manager_headers, alice_headers, bob_headers, users, project_id
):
    # The admin creates the task, Bob is assigned and the manager owns the project.
    body = {"title": "Review", "project_id": project_id, "assignee_id": users["bob"].id}
    task_id = client.post("/api/v1/tasks", headers=admin_headers, json=body).json()["id"]
    _upload(client, bob_headers, task_id=task_id)

    expected = [f'{users["bob"].full_name} uploaded "screen.png" to the task "Review"']
    assert _file_messages(client, admin_headers) == expected
    assert _file_messages(client, manager_headers) == expected
    assert _file_messages(client, bob_headers) == []
    # A member who has nothing to do with the task is left alone.
    assert _file_messages(client, alice_headers) == []


def test_refused_file_notifies_nobody(client, manager_headers, alice_headers, project_id):
    assert _upload(client, alice_headers, b"", project_id=project_id).status_code == 422
    assert _file_messages(client, manager_headers) == []
