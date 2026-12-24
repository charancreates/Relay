from contextlib import contextmanager
from collections.abc import Iterator

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session


@contextmanager
def transaction(db: Session) -> Iterator[None]:
    """Commit all staged repository changes atomically, rolling back on failure.

    This keeps repositories focused purely on persistence queries (`add`/`flush`/
    `delete`) while services define atomic transaction boundaries.
    """
    try:
        yield
        db.commit()
    except IntegrityError:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise
