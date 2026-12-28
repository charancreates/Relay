import logging
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.exceptions import DomainError
from app.core.logging import RequestContextMiddleware, configure_logging

configure_logging(settings.LOG_LEVEL)
logger = logging.getLogger("relay.app")


def _build_error_payload(
    request: Request,
    *,
    code: str,
    message: str,
    detail: Any = None,
) -> dict[str, Any]:
    request_id = getattr(request.state, "request_id", None)
    return {
        # Keep top-level `detail` for standard FastAPI/OpenAPI compatibility.
        "detail": message if detail is None else detail,
        "error": {
            "code": code,
            "message": message,
            "request_id": request_id,
        },
    }


def create_app() -> FastAPI:
    docs_enabled = settings.ENABLE_API_DOCS
    application = FastAPI(
        title=settings.PROJECT_NAME,
        version="1.1.0",
        openapi_url=f"{settings.API_V1_PREFIX}/openapi.json" if docs_enabled else None,
        docs_url=f"{settings.API_V1_PREFIX}/docs" if docs_enabled else None,
        redoc_url=f"{settings.API_V1_PREFIX}/redoc" if docs_enabled else None,
    )

    application.add_middleware(RequestContextMiddleware)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=settings.CORS_ALLOW_METHODS,
        allow_headers=settings.CORS_ALLOW_HEADERS,
        expose_headers=["X-Request-ID"],
    )

    @application.exception_handler(DomainError)
    async def domain_error_handler(request: Request, exc: DomainError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=_build_error_payload(
                request,
                code=exc.error_code,
                message=exc.message,
                detail=exc.details if exc.details is not None else exc.message,
            ),
            headers=exc.headers,
        )

    @application.exception_handler(HTTPException)
    async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
        message = exc.detail if isinstance(exc.detail, str) else "Request failed"
        return JSONResponse(
            status_code=exc.status_code,
            content=_build_error_payload(
                request,
                code=f"http_{exc.status_code}",
                message=message,
                detail=exc.detail,
            ),
            headers=exc.headers,
        )

    @application.exception_handler(RequestValidationError)
    async def validation_error_handler(
        request: Request,
        exc: RequestValidationError,
    ) -> JSONResponse:
        first = exc.errors()[0] if exc.errors() else {}
        loc = first.get("loc") or ()
        field = str(loc[-1]) if loc and loc[-1] != "body" else ""
        raw_msg = str(first.get("msg", "Invalid request input"))
        message = f"{field}: {raw_msg}" if field else raw_msg
        safe_errors = [
            {
                "loc": list(err.get("loc", ())),
                "msg": str(err.get("msg", "")),
                "type": str(err.get("type", "")),
            }
            for err in exc.errors()
        ]
        return JSONResponse(
            status_code=422,
            content=_build_error_payload(
                request,
                code="validation_error",
                message=message,
                detail=safe_errors,
            ),
        )

    @application.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        request_id = getattr(request.state, "request_id", None)
        logger.exception("Unhandled error request_id=%s", request_id, exc_info=exc)
        return JSONResponse(
            status_code=500,
            content=_build_error_payload(
                request,
                code="internal_error",
                message="An unexpected internal error occurred",
            ),
        )

    application.include_router(api_router, prefix=settings.API_V1_PREFIX)

    @application.get("/", tags=["root"])
    def root() -> dict[str, str]:
        return {"message": f"{settings.PROJECT_NAME} is running"}

    return application


app = create_app()
