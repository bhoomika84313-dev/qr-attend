from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_student, require_teacher
from app.models import (
    AttendanceRecord,
    AttendanceSession,
    ClassRoom,
    CorrectionRequest,
    Student,
    Subject,
    Teacher,
    utcnow,
)
from app.notify import notify
from app.routers.attendance import audit, upsert_teacher_record
from app.schemas import CorrectionCreate, CorrectionResolve

router = APIRouter(prefix="/api", tags=["corrections"])


def iso(value):
    return value.isoformat() + "Z" if value else None


@router.post("/student/corrections", status_code=201)
def create_correction(
    data: CorrectionCreate,
    request: Request,
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    record = (
        db.query(AttendanceRecord)
        .filter(AttendanceRecord.session_id == data.session_id, AttendanceRecord.student_id == student.id)
        .first()
    )
    if record is None or record.status not in ("absent", "pending"):
        raise HTTPException(
            status_code=400,
            detail="You can only ask for a correction on a session where you were marked absent or are waiting for review.",
        )
    existing = (
        db.query(CorrectionRequest)
        .filter(CorrectionRequest.session_id == data.session_id, CorrectionRequest.student_id == student.id)
        .first()
    )
    if existing is not None:
        raise HTTPException(status_code=409, detail="You have already sent a correction request for this session.")

    session = db.get(AttendanceSession, data.session_id)
    subject = db.get(Subject, session.subject_id)
    db.add(CorrectionRequest(session_id=session.id, student_id=student.id, reason=data.reason))
    notify(
        db,
        "teacher",
        session.teacher_id,
        "New correction request",
        f"{student.full_name} ({student.usn}) asked for a correction in {subject.name if subject else 'a subject'}.",
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="You have already sent a correction request for this session.")
    audit(db, request, "student", student.id, "correction_requested", f"session {session.id}")
    return {"message": "Correction request sent to your teacher."}


@router.get("/student/corrections")
def my_corrections(student: Student = Depends(require_student), db: Session = Depends(get_db)):
    rows = (
        db.query(CorrectionRequest, AttendanceSession, Subject, ClassRoom)
        .select_from(CorrectionRequest)
        .join(AttendanceSession, CorrectionRequest.session_id == AttendanceSession.id)
        .join(Subject, AttendanceSession.subject_id == Subject.id)
        .join(ClassRoom, AttendanceSession.class_id == ClassRoom.id)
        .filter(CorrectionRequest.student_id == student.id)
        .order_by(CorrectionRequest.created_at.desc())
        .all()
    )
    return [
        {
            "id": c.id,
            "subject_name": subject.name,
            "class_name": classroom.name,
            "session_date": iso(session.started_at),
            "reason": c.reason,
            "status": c.status,
            "teacher_note": c.teacher_note,
            "created_at": iso(c.created_at),
        }
        for c, session, subject, classroom in rows
    ]


@router.get("/teacher/corrections")
def teacher_corrections(status: str = "", teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    query = (
        db.query(CorrectionRequest, AttendanceSession, Subject, ClassRoom, Student, AttendanceRecord)
        .select_from(CorrectionRequest)
        .join(AttendanceSession, CorrectionRequest.session_id == AttendanceSession.id)
        .join(Subject, AttendanceSession.subject_id == Subject.id)
        .join(ClassRoom, AttendanceSession.class_id == ClassRoom.id)
        .join(Student, CorrectionRequest.student_id == Student.id)
        .outerjoin(
            AttendanceRecord,
            (AttendanceRecord.session_id == CorrectionRequest.session_id)
            & (AttendanceRecord.student_id == CorrectionRequest.student_id),
        )
        .filter(AttendanceSession.teacher_id == teacher.id)
    )
    if status in ("pending", "approved", "rejected"):
        query = query.filter(CorrectionRequest.status == status)
    rows = query.order_by(CorrectionRequest.created_at.desc()).limit(200).all()
    return [
        {
            "id": c.id,
            "student_name": student.full_name,
            "usn": student.usn,
            "class_name": classroom.name,
            "subject_name": subject.name,
            "session_id": session.id,
            "session_date": iso(session.started_at),
            "reason": c.reason,
            "status": c.status,
            "teacher_note": c.teacher_note,
            "created_at": iso(c.created_at),
            "record_status": record.status if record else None,
            "flag_reason": record.flag_reason if record else "",
        }
        for c, session, subject, classroom, student, record in rows
    ]


@router.post("/teacher/corrections/{correction_id}/resolve")
def resolve_correction(
    correction_id: int,
    data: CorrectionResolve,
    request: Request,
    teacher: Teacher = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    correction = db.get(CorrectionRequest, correction_id)
    if correction is None:
        raise HTTPException(status_code=404, detail="Request not found")
    session = db.get(AttendanceSession, correction.session_id)
    if session is None or session.teacher_id != teacher.id:
        raise HTTPException(status_code=404, detail="Request not found")
    if correction.status != "pending":
        raise HTTPException(status_code=409, detail="This request has already been handled")

    subject = db.get(Subject, session.subject_id)
    subject_name = subject.name if subject else "the subject"
    if data.action == "approve":
        upsert_teacher_record(db, session, correction.student_id, "present")
        correction.status = "approved"
        title = "Correction approved"
        message = f"Your attendance in {subject_name} was corrected to present."
    else:
        correction.status = "rejected"
        title = "Correction not approved"
        message = f"Your correction request for {subject_name} was not approved."
    if data.note:
        correction.teacher_note = data.note
        message = f"{message} Note: {data.note}"
    correction.resolved_at = utcnow()
    notify(db, "student", correction.student_id, title, message)
    db.commit()
    audit(db, request, "teacher", teacher.id, "correction_" + correction.status, f"request {correction.id}")
    return {"message": "Request " + correction.status}
