from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_account
from app.models import Notification

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


def unread_count(db: Session, role: str, user_id: int) -> int:
    return (
        db.query(func.count(Notification.id))
        .filter(Notification.user_role == role, Notification.user_id == user_id, Notification.is_read.is_(False))
        .scalar()
        or 0
    )


@router.get("")
def list_notifications(account=Depends(get_current_account), db: Session = Depends(get_db)):
    role, user = account
    rows = (
        db.query(Notification)
        .filter(Notification.user_role == role, Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )
    return {
        "unread": unread_count(db, role, user.id),
        "items": [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "is_read": n.is_read,
                "created_at": n.created_at.isoformat() + "Z",
            }
            for n in rows
        ],
    }


@router.get("/summary")
def summary(account=Depends(get_current_account), db: Session = Depends(get_db)):
    role, user = account
    return {"unread": unread_count(db, role, user.id)}


@router.post("/read-all")
def read_all(account=Depends(get_current_account), db: Session = Depends(get_db)):
    role, user = account
    db.query(Notification).filter(
        Notification.user_role == role, Notification.user_id == user.id, Notification.is_read.is_(False)
    ).update({"is_read": True})
    db.commit()
    return {"unread": 0}


@router.post("/{notification_id}/read")
def read_one(notification_id: int, account=Depends(get_current_account), db: Session = Depends(get_db)):
    role, user = account
    note = db.get(Notification, notification_id)
    if note is not None and note.user_role == role and note.user_id == user.id:
        note.is_read = True
        db.commit()
    return {"unread": unread_count(db, role, user.id)}
