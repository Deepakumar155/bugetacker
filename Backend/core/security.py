
from pwdlib import PasswordHash
from datetime import datetime, timedelta, timezone

import jwt
from jwt.exceptions import InvalidTokenError

from core.config import settings
from uuid import UUID

ALGORITHM = settings.ALGORITHM

password_hash = PasswordHash.recommended()


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(plain_password: str,hashed_password: str) -> bool:

    return password_hash.verify(plain_password,hashed_password)


def create_token(user_id: UUID,role: str) -> str:

    now = datetime.now(timezone.utc)

    payload = {
        "sub": str(user_id),
        "role": role,
        "type": "access",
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


def validate_token(token: str):

    try:

        payload = jwt.decode(
            token,
            settings.PUBLIC_KEY,
            algorithms=[ALGORITHM],
            options={
                "require": ["sub", "iat", "exp", "type", "role"]
            }
        )

        if payload["type"] != "access":
            return None

        return payload

    except InvalidTokenError:
        return None
