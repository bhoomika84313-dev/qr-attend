from sqlalchemy.orm import Session

from app.models import Notification


def notify(db: Session, role: str, user_id: int, title: str, message: str) -> None:
    db.add(Notification(user_role=role, user_id=user_id, title=title[:120], message=message[:400]))
