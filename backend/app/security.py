import hashlib
import secrets
from datetime import timedelta

import bcrypt
import jwt

from app.config import SECRET_KEY, TOKEN_DAYS_REMEMBER, TOKEN_HOURS_SHORT
from app.models import utcnow

ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(user_id: int, role: str, session_id: str, remember: bool) -> str:
    lifetime = timedelta(days=TOKEN_DAYS_REMEMBER) if remember else timedelta(hours=TOKEN_HOURS_SHORT)
    payload = {
        "sub": str(user_id),
        "role": role,
        "sid": session_id,
        "exp": utcnow() + lifetime,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict:
    return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])


def new_random_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
