import hmac
import hashlib
from .config import settings


def verify_token(token: str) -> bool:
    """
    Constant-time comparison of the bearer token against the configured secret.
    """
    expected = settings.ai_service_token.encode()
    provided = token.encode()
    return hmac.compare_digest(
        hashlib.sha256(expected).digest(),
        hashlib.sha256(provided).digest(),
    )
