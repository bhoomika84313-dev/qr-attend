import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Student, Teacher
from app.security import decode_access_token

bearer = HTTPBearer(auto_error=False)


def get_current_account(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
):
    if credentials is None:
        raise HTTPException(status_code=401, detail="Please log in to continue")
    try:
        payload = decode_access_token(credentials.credentials)
        role = payload["role"]
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(status_code=401, detail="Your session has expired. Please log in again")

    if role == "teacher":
        user = db.get(Teacher, user_id)
    elif role == "student":
        user = db.get(Student, user_id)
    else:
        user = None
    if user is None:
        raise HTTPException(status_code=401, detail="Account not found. Please log in again")

    if role == "student" and user.active_session != payload.get("sid"):
        raise HTTPException(status_code=401, detail="You were logged out because this account was used on another device")

    return role, user


def require_teacher(account=Depends(get_current_account)) -> Teacher:
    role, user = account
    if role != "teacher":
        raise HTTPException(status_code=403, detail="Teacher access only")
    return user


def require_student(account=Depends(get_current_account)) -> Student:
    role, user = account
    if role != "student":
        raise HTTPException(status_code=403, detail="Student access only")
    return user
