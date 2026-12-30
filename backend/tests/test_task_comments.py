import pytest

from app.models import User
from app.services.mentions import find_mentioned_user_ids


@pytest.fixture()
def project_id(client, manager_headers) -> int:
    res = client.post("/api/v1/projects", headers=manager_headers, json={"name": "Talk"})
    assert res.status_code == 201
    return res.json()["id"]


@pytest.fixture()
def comments_url(client, manager_headers, project_id) -> str:
    res = client.post(
        "/api/v1/tasks",
        headers=manager_headers,
        json={"title": "Discuss me", "project_id": project_id},
    )
    assert res.status_code == 201
    return f"/api/v1/tasks/{res.json()['id']}/comments"


def _messages(client, headers) -> list[str]:
    return [n["message"] for n in client.get("/api/v1/notifications", headers=headers).json()["items"]]


def test_anyone_in_the_organization_can_comment(
    client, comments_url, alice_headers, bob_headers, users
):
    first = client.post(comments_url, headers=alice_headers, json={"body": "  Looks good  "})
    assert first.status_code == 201
    assert first.json()["body"] == "Looks good"
    assert first.json()["author"]["id"] == users["alice"].id
    client.post(comments_url, headers=bob_headers, json={"body": "Agreed"})

    listed = client.get(comments_url, headers=bob_headers).json()
    assert [comment["body"] for comment in listed] == ["Looks good", "Agreed"]


def test_mentions_notify_each_person_once_and_never_the_author(
    client, comments_url, alice_headers, bob_headers, manager_headers, users
):
    alice, bob = users["alice"].full_name, users["bob"].full_name
    body = f"@{bob} please check, @{bob.lower()}! cc @{alice}"
    assert client.post(comments_url, headers=alice_headers, json={"body": body}).status_code == 201
    assert _messages(client, bob_headers) == [
        f'{alice} mentioned you in a comment on "Discuss me"'
    ]
    assert _messages(client, alice_headers) == []
    assert _messages(client, manager_headers) == []


def test_mention_matching():
    users = [
        User(id=1, full_name="Ann Lee"),
        User(id=2, full_name="Ann Leeson"),
        User(id=3, full_name="José (Pepe) Díaz"),
    ]
    assert find_mentioned_user_ids("hi @Ann Leeson", users) == {2}
    assert find_mentioned_user_ids("hi @Ann Lee.", users) == {1}
    assert find_mentioned_user_ids("@josé (pepe) díaz, look", users) == {3}
    assert find_mentioned_user_ids("mail me@Ann Lee or Ann Lee", users) == set()
    assert find_mentioned_user_ids("@everyone", []) == set()


def test_delete_permissions(client, comments_url, alice_headers, bob_headers, manager_headers):
    ids = [
        client.post(comments_url, headers=alice_headers, json={"body": text}).json()["id"]
        for text in ("one", "two")
    ]
    assert client.delete(f"{comments_url}/{ids[0]}", headers=bob_headers).status_code == 403
    assert client.delete(f"{comments_url}/{ids[0]}", headers=alice_headers).status_code == 204
    assert client.delete(f"{comments_url}/{ids[1]}", headers=manager_headers).status_code == 204
    assert client.delete(f"{comments_url}/{ids[1]}", headers=manager_headers).status_code == 404
    assert client.get(comments_url, headers=alice_headers).json() == []


def test_invalid_comments_and_archived_projects(
    client, comments_url, project_id, manager_headers, alice_headers
):
    for body in ("   ", "x" * 5001):
        res = client.post(comments_url, headers=alice_headers, json={"body": body})
        assert res.status_code == 422
    assert client.get("/api/v1/tasks/999999/comments", headers=alice_headers).status_code == 404
    assert client.get(comments_url).status_code == 401

    comment = client.post(comments_url, headers=alice_headers, json={"body": "Before"}).json()
    client.post(f"/api/v1/projects/{project_id}/archive", headers=manager_headers)
    late = client.post(comments_url, headers=alice_headers, json={"body": "After"})
    assert late.status_code == 409
    delete = client.delete(f"{comments_url}/{comment['id']}", headers=alice_headers)
    assert delete.status_code == 409
    assert len(client.get(comments_url, headers=alice_headers).json()) == 1
