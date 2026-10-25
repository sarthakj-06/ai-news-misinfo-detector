"""
Bearer token authentication dependency for FastAPI.
"""
import hmac
import hashlib
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from .config import settings

_bearer = HTTPBearer(auto_error=True)


def _check_token(token: str) -> bool:
    """Constant-time comparison."""
    expected = settings.ai_service_token.encode()
    provided = token.encode()
    return hmac.compare_digest(
        hashlib.sha256(expected).digest(),
        hashlib.sha256(provided).digest(),
    )


async def verify_token(
    credentials: HTTPAuthorizationCredentials = Depends(_bearer),
) -> None:
    """FastAPI dependency that validates the Bearer token. Returns None on success."""
    if not _check_token(credentials.credentials):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid or missing authentication token",
        )
