import uuid
from contextvars import ContextVar
from typing import Any, Dict, Optional

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

from core.rate_limiter import get_client_ip

_audit_request_context: ContextVar[Optional[Dict[str, Any]]] = ContextVar(
    "audit_request_context",
    default=None,
)


def get_audit_request_context() -> Dict[str, Any]:
    """Return a copy of the current request's audit metadata, or an empty dict outside a request."""
    ctx = _audit_request_context.get()
    return dict(ctx) if ctx else {}


class AuditContextMiddleware(BaseHTTPMiddleware):
    """
    Captures request-level metadata (request_id, ip_address, user_agent, method, endpoint)
    into a ContextVar so AuditService.log() can enrich domain audit entries automatically.
    """

    async def dispatch(self, request: Request, call_next) -> Response:
        request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex
        ctx = {
            "request_id": request_id,
            "ip_address": get_client_ip(request),
            "user_agent": request.headers.get("user-agent"),
            "method": request.method,
            "endpoint": request.url.path,
        }
        token = _audit_request_context.set(ctx)
        try:
            response: Response = await call_next(request)
            response.headers["X-Request-ID"] = request_id
            return response
        finally:
            _audit_request_context.reset(token)
