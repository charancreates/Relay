import pytest


@pytest.fixture(params=["tasks", "issues"])
def comments_url(request, client, manager_headers) -> str:
    """Replies follow the same rules on tasks and on issues."""
    project = client.post("/api/v1/projects", headers=manager_headers, json={"name": "Talk"}).json()
    res = client.post(
        f"/api/v1/{request.param}",
        headers=manager_headers,
        json={"title": "Discuss me", "project_id": project["id"]},
    )
    assert res.status_code == 201
    return f"/api/v1/{request.param}/{res.json()['id']}/comments"


def _comment(client, url, headers, body: str, parent_id: int | None = None) -> dict:
    res = client.post(url, headers=headers, json={"body": body, "parent_id": parent_id})
    assert res.status_code == 201, res.text
    return res.json()


def _notifications(client, headers) -> list[tuple[str, str]]:
    items = client.get("/api/v1/notifications", headers=headers).json()["items"]
    return [(item["type"], item["message"]) for item in items]


def test_replies_stay_one_level_deep_and_notify_the_author(
    client, comments_url, manager_headers, alice_headers, bob_headers, users
):
    top = _comment(client, comments_url, alice_headers, "Question")
    reply = _comment(client, comments_url, bob_headers, "Answer", top["id"])
    assert (top["parent_id"], reply["parent_id"]) == (None, top["id"])
    alice, bob, maya = (users[key].full_name for key in ("alice", "bob", "manager"))
    where = 'the issue "Discuss me"' if "issues" in comments_url else '"Discuss me"'
    assert _notifications(client, alice_headers)[0] == (
        "comment_reply",
        f"{bob} replied to your comment on {where}",
    )

    # Answering a reply joins the same thread, and tells the author of that reply
    nested = _comment(client, comments_url, manager_headers, "Thanks", reply["id"])
    assert nested["parent_id"] == top["id"]
    assert _notifications(client, bob_headers)[0] == (
        "comment_reply",
        f"{maya} replied to your comment on {where}",
    )

    # Someone who is both answered and mentioned gets one notification
    before = len(_notifications(client, alice_headers))
    _comment(client, comments_url, bob_headers, f"@{alice} done", top["id"])
    assert len(_notifications(client, alice_headers)) == before + 1
    # Nobody is told about answering themselves
    before = len(_notifications(client, bob_headers))
    _comment(client, comments_url, bob_headers, "And more", reply["id"])
    assert len(_notifications(client, bob_headers)) == before


def test_deleting_a_comment_keeps_its_replies(client, comments_url, alice_headers, bob_headers):
    top = _comment(client, comments_url, alice_headers, "Private note")
    reply = _comment(client, comments_url, bob_headers, "Answer", top["id"])
    one = f"{comments_url}/{top['id']}"
    assert client.delete(one, headers=alice_headers).status_code == 204

    placeholder, kept = client.get(comments_url, headers=bob_headers).json()
    assert placeholder["is_deleted"] is True
    assert (placeholder["body"], placeholder["author"]) == ("", None)
    assert kept["body"] == "Answer"
    # A deleted comment cannot be answered or deleted again
    late = client.post(
        comments_url, headers=bob_headers, json={"body": "Late", "parent_id": top["id"]}
    )
    assert late.status_code == 404
    assert client.delete(one, headers=alice_headers).status_code == 404

    # The placeholder goes together with the last reply
    client.delete(f"{comments_url}/{reply['id']}", headers=bob_headers)
    assert client.get(comments_url, headers=bob_headers).json() == []


def test_reply_must_answer_a_comment_in_the_same_place(
    client, comments_url, manager_headers, alice_headers
):
    project = client.post("/api/v1/projects", headers=manager_headers, json={"name": "Two"}).json()
    kind = comments_url.split("/")[3]
    other = client.post(
        f"/api/v1/{kind}",
        headers=manager_headers,
        json={"title": "Elsewhere", "project_id": project["id"]},
    ).json()
    foreign = _comment(client, f"/api/v1/{kind}/{other['id']}/comments", alice_headers, "Hi")
    res = client.post(
        comments_url, headers=alice_headers, json={"body": "Wrong", "parent_id": foreign["id"]}
    )
    assert res.status_code == 404


def test_notifications_show_the_start_of_the_comment(
    client, comments_url, alice_headers, bob_headers, users
):
    top = _comment(client, comments_url, alice_headers, f"@{users['bob'].full_name}  is it\n\ndone?")
    _comment(client, comments_url, bob_headers, "https://example.com/" + "x" * 300, top["id"])

    def newest_excerpt(headers) -> str:
        items = client.get("/api/v1/notifications", headers=headers).json()["items"]
        return items[0]["excerpt"]

    assert newest_excerpt(bob_headers) == f"@{users['bob'].full_name} is it done?"
    long_reply = newest_excerpt(alice_headers)
    assert long_reply.startswith("https://example.com/xxx")
    assert long_reply.endswith("x...")
    assert len(long_reply) == 140
