from datetime import datetime, time

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import LOW_ATTENDANCE_PERCENT
from app.database import get_db
from app.deps import require_student, require_teacher
from app.routers.records import compute_low_alerts
from app.models import (
    AttendanceRecord,
    AttendanceSession,
    ClassRoom,
    Enrolment,
    Student,
    Subject,
    Teacher,
    utcnow,
)

router = APIRouter(prefix="/api", tags=["dashboard"])

ATTENDED = ("present", "late", "od")
COUNTED = ("present", "late", "absent", "od")


def iso(value):
    return value.isoformat() + "Z" if value else None


def start_of_today() -> datetime:
    return datetime.combine(utcnow().date(), time.min)


@router.get("/teacher/dashboard")
def teacher_dashboard(teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    total_classes = db.query(func.count(ClassRoom.id)).filter(ClassRoom.teacher_id == teacher.id).scalar() or 0
    total_students = (
        db.query(func.count(func.distinct(Enrolment.student_id)))
        .select_from(Enrolment)
        .join(ClassRoom, Enrolment.class_id == ClassRoom.id)
        .filter(ClassRoom.teacher_id == teacher.id)
        .scalar()
        or 0
    )
    total_subjects = (
        db.query(func.count(Subject.id))
        .select_from(Subject)
        .join(ClassRoom, Subject.class_id == ClassRoom.id)
        .filter(ClassRoom.teacher_id == teacher.id)
        .scalar()
        or 0
    )
    sessions_conducted = (
        db.query(func.count(AttendanceSession.id)).filter(AttendanceSession.teacher_id == teacher.id).scalar() or 0
    )
    todays_attendance = (
        db.query(func.count(AttendanceRecord.id))
        .select_from(AttendanceRecord)
        .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
        .filter(
            AttendanceSession.teacher_id == teacher.id,
            AttendanceRecord.status.in_(ATTENDED),
            AttendanceRecord.marked_at >= start_of_today(),
        )
        .scalar()
        or 0
    )
    attended = (
        db.query(func.count(AttendanceRecord.id))
        .select_from(AttendanceRecord)
        .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
        .filter(AttendanceSession.teacher_id == teacher.id, AttendanceRecord.status.in_(ATTENDED))
        .scalar()
        or 0
    )
    counted = (
        db.query(func.count(AttendanceRecord.id))
        .select_from(AttendanceRecord)
        .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
        .filter(AttendanceSession.teacher_id == teacher.id, AttendanceRecord.status.in_(COUNTED))
        .scalar()
        or 0
    )
    average = round(attended * 100 / counted, 1) if counted else None

    recent = (
        db.query(AttendanceSession, ClassRoom, Subject)
        .join(ClassRoom, AttendanceSession.class_id == ClassRoom.id)
        .join(Subject, AttendanceSession.subject_id == Subject.id)
        .filter(AttendanceSession.teacher_id == teacher.id)
        .order_by(AttendanceSession.started_at.desc())
        .limit(5)
        .all()
    )
    recent_sessions = []
    for session, classroom, subject in recent:
        present = (
            db.query(func.count(AttendanceRecord.id))
            .filter(AttendanceRecord.session_id == session.id, AttendanceRecord.status.in_(ATTENDED))
            .scalar()
            or 0
        )
        enrolled = db.query(func.count(Enrolment.id)).filter(Enrolment.class_id == classroom.id).scalar() or 0
        recent_sessions.append(
            {
                "id": session.id,
                "class_name": classroom.name,
                "subject_name": subject.name,
                "method": session.method,
                "status": session.status,
                "started_at": iso(session.started_at),
                "present": present,
                "enrolled": enrolled,
            }
        )

    return {
        "total_classes": total_classes,
        "total_students": total_students,
        "total_subjects": total_subjects,
        "sessions_conducted": sessions_conducted,
        "todays_attendance": todays_attendance,
        "average_attendance": average,
        "recent_sessions": recent_sessions,
        "low_attendance_alerts": compute_low_alerts(db, teacher, LOW_ATTENDANCE_PERCENT)[:5],
    }


@router.get("/student/dashboard")
def student_dashboard(student: Student = Depends(require_student), db: Session = Depends(get_db)):
    enrolled_classes = db.query(func.count(Enrolment.id)).filter(Enrolment.student_id == student.id).scalar() or 0

    counts = {}
    rows = (
        db.query(AttendanceSession.subject_id, AttendanceRecord.status, func.count(AttendanceRecord.id))
        .select_from(AttendanceRecord)
        .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
        .filter(AttendanceRecord.student_id == student.id, AttendanceRecord.status.in_(COUNTED))
        .group_by(AttendanceSession.subject_id, AttendanceRecord.status)
        .all()
    )
    for subject_id, status, count in rows:
        entry = counts.setdefault(subject_id, {"attended": 0, "absent": 0})
        if status in ATTENDED:
            entry["attended"] += count
        else:
            entry["absent"] += count

    subject_rows = (
        db.query(Subject, ClassRoom)
        .join(ClassRoom, Subject.class_id == ClassRoom.id)
        .join(Enrolment, Enrolment.class_id == ClassRoom.id)
        .filter(Enrolment.student_id == student.id)
        .order_by(ClassRoom.name, Subject.name)
        .all()
    )
    subjects = []
    warnings = []
    total_attended = 0
    total_absent = 0
    for subject, classroom in subject_rows:
        entry = counts.get(subject.id, {"attended": 0, "absent": 0})
        total = entry["attended"] + entry["absent"]
        percentage = round(entry["attended"] * 100 / total, 1) if total else None
        total_attended += entry["attended"]
        total_absent += entry["absent"]
        subjects.append(
            {
                "id": subject.id,
                "name": subject.name,
                "code": subject.code,
                "class_name": classroom.name,
                "attended": entry["attended"],
                "total": total,
                "percentage": percentage,
            }
        )
        if percentage is not None and percentage < LOW_ATTENDANCE_PERCENT:
            warnings.append({"subject_name": subject.name, "percentage": percentage})

    total_classes = total_attended + total_absent
    overall = round(total_attended * 100 / total_classes, 1) if total_classes else None

    recent_rows = (
        db.query(AttendanceRecord, AttendanceSession, Subject)
        .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
        .join(Subject, AttendanceSession.subject_id == Subject.id)
        .filter(AttendanceRecord.student_id == student.id)
        .order_by(AttendanceRecord.marked_at.desc())
        .limit(8)
        .all()
    )
    recent_activity = [
        {
            "subject_name": subject.name,
            "status": record.status,
            "method": record.method,
            "marked_at": iso(record.marked_at),
        }
        for record, session, subject in recent_rows
    ]

    today_record = (
        db.query(AttendanceRecord)
        .filter(AttendanceRecord.student_id == student.id, AttendanceRecord.marked_at >= start_of_today())
        .order_by(AttendanceRecord.marked_at.desc())
        .first()
    )

    return {
        "overall_percentage": overall,
        "enrolled_classes": enrolled_classes,
        "total_classes": total_classes,
        "classes_attended": total_attended,
        "classes_missed": total_absent,
        "todays_status": today_record.status if today_record else None,
        "subjects": subjects,
        "recent_activity": recent_activity,
        "warnings": warnings,
    }
