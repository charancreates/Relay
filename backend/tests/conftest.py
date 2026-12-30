import os
from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models import Organization, User, UserRole


def _get_test_database_url() -> str:
    override = os.getenv("TEST_DATABASE_URL")
    if override:
        return override
    url = make_url(settings.sqlalchemy_database_url)
    return url.set(database=f"{url.database}_test").render_as_string(hide_password=False)


def _ensure_database_exists(test_url_str: str) -> None:
    test_url = make_url(test_url_str)
    if not test_url.drivername.startswith("postgresql"):
        return

    db_name = test_url.database
    if not db_name:
        return

    admin_url = test_url.set(database="postgres")
    admin_engine = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    try:
        with admin_engine.connect() as conn:
            exists = conn.scalar(
                text("SELECT 1 FROM pg_database WHERE datname = :name"),
                {"name": db_name},
            )
            if not exists:
                safe_name = db_name.replace('"', '""')
                conn.execute(text(f'CREATE DATABASE "{safe_name}"'))
    finally:
        admin_engine.dispose()


TEST_DATABASE_URL = _get_test_database_url()


@pytest.fixture(autouse=True)
def local_storage(monkeypatch):
    """Tests must never touch the real Supabase bucket set in a developer's .env."""
    monkeypatch.setattr(settings, "SUPABASE_URL", "")


@pytest.fixture(scope="session")
def test_engine():
    _ensure_database_exists(TEST_DATABASE_URL)
    engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield engine
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.fixture()
def db_session(test_engine) -> Generator[Session, None, None]:
    """Run each test inside a rolled-back transaction using SAVEPOINTs.

    Even when endpoints call `db.commit()`, SQLAlchemy commits only the savepoint
    so the outer transaction rolls back cleanly after every test.
    """
    connection = test_engine.connect()
    transaction = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    def override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def users(db_session: Session) -> dict[str, User]:
    org = Organization(name="Relay Test Org", slug="relay-test-org")
    db_session.add(org)
    db_session.flush()

    hashed = hash_password("TestPass123!")
    specs = {
        "admin": ("Ada Admin", "admin@test.dev", UserRole.ADMIN),
        "manager": ("Maya Manager", "manager@test.dev", UserRole.MANAGER),
        "alice": ("Alice Rivera", "alice@test.dev", UserRole.EMPLOYEE),
        "bob": ("Bob Patel", "bob@test.dev", UserRole.EMPLOYEE),
    }
    created: dict[str, User] = {}
    for key, (full_name, email, role) in specs.items():
        user = User(
            full_name=full_name,
            email=email,
            hashed_password=hashed,
            role=role,
            is_active=True,
            organization_id=org.id,
        )
        db_session.add(user)
        created[key] = user
    db_session.flush()
    return created


def _bearer_headers(user: User) -> dict[str, str]:
    token = create_access_token(subject=user.id, role=user.role.value)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def admin_headers(users: dict[str, User]) -> dict[str, str]:
    return _bearer_headers(users["admin"])


@pytest.fixture()
def manager_headers(users: dict[str, User]) -> dict[str, str]:
    return _bearer_headers(users["manager"])


@pytest.fixture()
def alice_headers(users: dict[str, User]) -> dict[str, str]:
    return _bearer_headers(users["alice"])


@pytest.fixture()
def bob_headers(users: dict[str, User]) -> dict[str, str]:
    return _bearer_headers(users["bob"])
