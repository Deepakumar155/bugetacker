from datetime import datetime, timedelta, timezone
from typing import Optional
import jwt
from jwt.exceptions import InvalidTokenError, ExpiredSignatureError
from fastapi.security import HTTPBearer
from pwdlib import PasswordHash
from uuid import UUID, uuid4
from core.config import settings


ALGORITHM = settings.ALGORITHM
password_hash = PasswordHash.recommended()

security_scheme = HTTPBearer(auto_error=True)


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return password_hash.verify(plain_password, hashed_password)


def create_token(user_id: UUID, role: str, tenant_id: Optional[UUID] = None) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "role": role,
        "tenant_id": str(tenant_id) if tenant_id else None,
        "type": "access",
        "jti": str(uuid4()),
        "iat": now,
        "exp": now + timedelta(
            seconds=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
        )
    }

    return jwt.encode(
        payload,
        settings.PRIVATE_KEY,
        algorithm=ALGORITHM
    )


def validate_token(token: str) -> Optional[dict]:
    try:
        payload = jwt.decode(
            token,
            settings.PUBLIC_KEY,
            algorithms=[ALGORITHM],
            options={
                "require": ["sub", "iat", "exp", "type", "role","jti"]
            }
        )
        if payload.get("type") != "access":
            return None
        return payload
    except (InvalidTokenError, ExpiredSignatureError):
        return None

import secrets
import string


def generate_temporary_password():

    characters = string.ascii_letters + string.digits + "!@#$"

    return "".join(
        secrets.choice(characters)
        for _ in range(14)
    )