"""Typed domain exceptions mapped centrally to HTTP responses in app.main.

Keeping services free of FastAPI's HTTPException lets business logic stay
transport-agnostic and reusable across CLI jobs, tests, and background workers.
"""

from typing import Any


class DomainError(Exception):
    status_code: int = 500
    error_code: str = "internal_error"
    headers: dict[str, str] | None = None

    def __init__(
        self,
        message: str,
        *,
        error_code: str | None = None,
        details: Any = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        if error_code is not None:
            self.error_code = error_code
        self.details = details
        if headers is not None:
            self.headers = headers


class BadRequestError(DomainError):
    status_code = 400
    error_code = "bad_request"


class UnauthorizedError(DomainError):
    status_code = 401
    error_code = "unauthorized"
    headers = {"WWW-Authenticate": "Bearer"}


class ForbiddenError(DomainError):
    status_code = 403
    error_code = "forbidden"


class NotFoundError(DomainError):
    status_code = 404
    error_code = "not_found"


class ConflictError(DomainError):
    status_code = 409
    error_code = "conflict"


class ValidationError(DomainError):
    status_code = 422
    error_code = "validation_error"


class StorageUnavailableError(DomainError):
    status_code = 503
    error_code = "storage_unavailable"

    def __init__(self) -> None:
        super().__init__("File storage is not available right now. Please try again.")
