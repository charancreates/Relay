import json

import httpx
import pytest
from pydantic import SecretStr, ValidationError

from app.core import file_storage
from app.core.config import Settings, settings
from app.db import setup_storage

URL = "/api/v1/attachments"
PNG = b"\x89PNG\r\n\x1a\n" + b"pixels" * 10
KEY = "sb_secret_test"


class FakeSupabase:
    """Answers like the Storage API and keeps the files in memory."""

    def __init__(self) -> None:
        self.files: dict[str, tuple[bytes, str]] = {}
        self.bucket: dict | None = {"public": False}
        self.requests: list[httpx.Request] = []
        self.down = False

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if self.down:
            raise httpx.ConnectError("no network")
        path = request.url.path.removeprefix("/storage/v1/")
        if path.startswith("bucket"):
            if request.method == "POST":
                self.bucket = json.loads(request.content)
            if self.bucket is None:
                return self._missing("Bucket not found")
            return httpx.Response(200, json=self.bucket)
        if self.bucket is None:
            return self._missing("Bucket not found")
        if request.method == "DELETE":
            for key in json.loads(request.content)["prefixes"]:
                self.files.pop(key, None)
            return httpx.Response(200, json=[])
        key = path.removeprefix("object/relay-files/")
        if request.method == "POST":
            self.files[key] = (request.content, request.headers["content-type"])
            return httpx.Response(200, json={"Key": key})
        if key not in self.files:
            return self._missing("Object not found")
        return httpx.Response(200, content=self.files[key][0])

    @staticmethod
    def _missing(message: str) -> httpx.Response:
        body = {"statusCode": "404", "error": "not_found", "message": message}
        return httpx.Response(400, json=body)


@pytest.fixture()
def supabase(local_storage, monkeypatch, tmp_path):
    fake = FakeSupabase()
    monkeypatch.setattr(settings, "UPLOAD_DIR", tmp_path)
    monkeypatch.setattr(settings, "SUPABASE_URL", "https://project.supabase.co")
    monkeypatch.setattr(settings, "SUPABASE_SECRET_KEY", SecretStr(KEY))
    monkeypatch.setattr(settings, "SUPABASE_BUCKET", "relay-files")
    real_client = httpx.Client
    monkeypatch.setattr(
        file_storage.httpx,
        "Client",
        lambda **options: real_client(transport=httpx.MockTransport(fake), **options),
    )
    file_storage._supabase.cache_clear()
    yield fake
    file_storage._supabase.cache_clear()


@pytest.fixture()
def project_id(client, manager_headers) -> int:
    res = client.post("/api/v1/projects", headers=manager_headers, json={"name": "Files"})
    return res.json()["id"]


def _upload(client, headers, project_id):
    return client.post(
        URL,
        headers=headers,
        data={"project_id": project_id},
        files={"file": ("screen.png", PNG, "image/png")},
    )


def test_files_are_kept_in_supabase(client, manager_headers, project_id, supabase, tmp_path):
    file_id = _upload(client, manager_headers, project_id).json()["id"]
    assert list(supabase.files.values()) == [(PNG, "image/png")]
    assert list(tmp_path.iterdir()) == []

    res = client.get(f"{URL}/{file_id}/file", headers=manager_headers)
    assert (res.content, res.headers["content-type"]) == (PNG, "image/png")
    assert client.delete(f"{URL}/{file_id}", headers=manager_headers).status_code == 204
    assert supabase.files == {}
    for request in supabase.requests:
        assert request.headers["apikey"] == KEY
        assert "authorization" not in request.headers


def test_deleting_a_project_deletes_its_files_in_one_request(
    client, admin_headers, project_id, supabase
):
    _upload(client, admin_headers, project_id)
    _upload(client, admin_headers, project_id)
    supabase.requests.clear()
    client.delete(f"/api/v1/projects/{project_id}", headers=admin_headers)
    assert supabase.files == {}
    assert len(supabase.requests) == 1


def test_a_missing_file_is_404_but_a_missing_bucket_is_503(
    client, manager_headers, project_id, supabase
):
    file_id = _upload(client, manager_headers, project_id).json()["id"]
    supabase.files.clear()
    assert client.get(f"{URL}/{file_id}/file", headers=manager_headers).status_code == 404
    supabase.bucket = None
    assert client.get(f"{URL}/{file_id}/file", headers=manager_headers).status_code == 503


def test_when_supabase_is_down(client, manager_headers, project_id, supabase):
    file_id = _upload(client, manager_headers, project_id).json()["id"]
    supabase.down = True
    res = _upload(client, manager_headers, project_id)
    assert res.status_code == 503
    assert KEY not in res.text
    assert client.get(f"{URL}/{file_id}/file", headers=manager_headers).status_code == 503
    listed = client.get(f"{URL}?project_id={project_id}", headers=manager_headers).json()
    assert [file["id"] for file in listed] == [file_id]
    # The user's delete still works. Only an unused file stays behind.
    assert client.delete(f"{URL}/{file_id}", headers=manager_headers).status_code == 204


def test_setup_creates_a_private_bucket_and_copies_local_files(
    client, manager_headers, project_id, supabase, db_session, monkeypatch, tmp_path
):
    with monkeypatch.context() as local:
        local.setattr(settings, "SUPABASE_URL", "")
        file_id = _upload(client, manager_headers, project_id).json()["id"]
    supabase.bucket = None

    assert setup_storage.create_bucket() is True
    assert supabase.bucket["public"] is False
    assert setup_storage.create_bucket() is False
    assert setup_storage.copy_local_files(db_session) == 1
    assert len(list(tmp_path.iterdir())) == 1
    assert client.get(f"{URL}/{file_id}/file", headers=manager_headers).content == PNG

    supabase.bucket = {"public": True}
    with pytest.raises(SystemExit):
        setup_storage.create_bucket()


@pytest.mark.parametrize(
    ("url", "key"),
    [("https://a.supabase.co", ""), ("", KEY), ("https://a.supabase.co", "sb_publishable_x")],
)
def test_wrong_settings_stop_the_app_without_showing_the_key(url, key):
    with pytest.raises(ValidationError) as error:
        Settings(_env_file=None, SUPABASE_URL=url, SUPABASE_SECRET_KEY=key)
    assert not key or key not in str(error.value)
