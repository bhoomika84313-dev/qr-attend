import math
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import LOW_ATTENDANCE_PERCENT
from app.database import get_db
from app.deps import require_student, require_teacher
from app.models import (
    AttendanceRecord,
    AttendanceSession,
    ClassRoom,
    CorrectionRequest,
    Enrolment,
    Student,
    Subject,
    Teacher,
    utcnow,
)

router = APIRouter(prefix="/api", tags=["records"])

ATTENDED = ("present", "late", "od")
COUNTED = ("present", "late", "absent", "od")
STATUSES = ("present", "late", "absent", "pending", "od", "leave")


def iso(value):
    return value.isoformat() + "Z" if value else None


def parse_date(value: str | None, end: bool = False):
    if not value:
        return None
    try:
        day = datetime.strptime(value, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Dates must look like 2026-12-31")
    return day + timedelta(days=1) if end else day


def check_threshold(value: int) -> int:
    if value < 1 or value > 99:
        raise HTTPException(status_code=400, detail="Threshold must be between 1 and 99")
    return value


def percent(attended: int, total: int):
    return round(attended * 100 / total, 1) if total else None


def classes_to_reach(attended: int, total: int, threshold: int) -> int:
    if total == 0 or attended * 100 >= threshold * total:
        return 0
    return math.ceil((threshold * total - 100 * attended) / (100 - threshold))


def classes_can_miss(attended: int, total: int, threshold: int) -> int:
    if total == 0 or attended * 100 < threshold * total:
        return 0
    return max(0, math.floor(attended * 100 / threshold - total))


def student_subject_counts(db: Session, student_id: int, date_from=None, date_to=None) -> dict:
    query = (
        db.query(AttendanceSession.subject_id, AttendanceRecord.status, func.count(AttendanceRecord.id))
        .select_from(AttendanceRecord)
        .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
        .filter(AttendanceRecord.student_id == student_id, AttendanceRecord.status.in_(COUNTED))
    )
    if date_from is not None:
        query = query.filter(AttendanceSession.started_at >= date_from)
    if date_to is not None:
        query = query.filter(AttendanceSession.started_at < date_to)
    counts = {}
    for subject_id, status, n in query.group_by(AttendanceSession.subject_id, AttendanceRecord.status).all():
        entry = counts.setdefault(subject_id, {"present": 0, "late": 0, "absent": 0, "od": 0})
        entry[status] = n
    return counts


def enrolled_subjects(db: Session, student_id: int):
    return (
        db.query(Subject, ClassRoom)
        .join(ClassRoom, Subject.class_id == ClassRoom.id)
        .join(Enrolment, Enrolment.class_id == ClassRoom.id)
        .filter(Enrolment.student_id == student_id)
        .order_by(ClassRoom.name, Subject.name)
        .all()
    )


def subject_rows(db: Session, student_id: int, threshold: int, date_from=None, date_to=None) -> list:
    counts = student_subject_counts(db, student_id, date_from, date_to)
    rows = []
    for subject, classroom in enrolled_subjects(db, student_id):
        c = counts.get(subject.id, {"present": 0, "late": 0, "absent": 0, "od": 0})
        attended = c["present"] + c["late"] + c["od"]
        total = attended + c["absent"]
        rows.append(
            {
                "subject_id": subject.id,
                "name": subject.name,
                "code": subject.code,
                "class_name": classroom.name,
                "present": c["present"],
                "late": c["late"],
                "od": c["od"],
                "absent": c["absent"],
                "attended": attended,
                "total": total,
                "percentage": percent(attended, total),
                "classes_to_attend": classes_to_reach(attended, total, threshold),
                "can_miss": classes_can_miss(attended, total, threshold),
            }
        )
    return rows


@router.get("/student/history")
def student_history(
    subject_id: int | None = None,
    status: str = "",
    date_from: str | None = None,
    date_to: str | None = None,
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    query = (
        db.query(AttendanceRecord, AttendanceSession, Subject, ClassRoom)
        .select_from(AttendanceRecord)
        .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
        .join(Subject, AttendanceSession.subject_id == Subject.id)
        .join(ClassRoom, AttendanceSession.class_id == ClassRoom.id)
        .filter(AttendanceRecord.student_id == student.id)
    )
    if subject_id is not None:
        query = query.filter(AttendanceSession.subject_id == subject_id)
    if status in STATUSES:
        query = query.filter(AttendanceRecord.status == status)
    start, end = parse_date(date_from), parse_date(date_to, end=True)
    if start is not None:
        query = query.filter(AttendanceSession.started_at >= start)
    if end is not None:
        query = query.filter(AttendanceSession.started_at < end)
    rows = query.order_by(AttendanceSession.started_at.desc()).limit(300).all()

    corrections = {
        c.session_id: c.status
        for c in db.query(CorrectionRequest).filter(CorrectionRequest.student_id == student.id).all()
    }
    return [
        {
            "session_id": session.id,
            "date": iso(session.started_at),
            "subject_name": subject.name,
            "class_name": classroom.name,
            "status": record.status,
            "method": record.method,
            "marked_at": iso(record.marked_at),
            "flag_reason": record.flag_reason,
            "correction_status": corrections.get(session.id),
            "can_request": record.status in ("absent", "pending") and session.id not in corrections,
        }
        for record, session, subject, classroom in rows
    ]


@router.get("/student/subject-wise")
def student_subject_wise(threshold: int = LOW_ATTENDANCE_PERCENT, student: Student = Depends(require_student), db: Session = Depends(get_db)):
    check_threshold(threshold)
    return {"threshold": threshold, "subjects": subject_rows(db, student.id, threshold)}


@router.get("/student/calendar")
def student_calendar(year: int, month: int, student: Student = Depends(require_student), db: Session = Depends(get_db)):
    if month < 1 or month > 12 or year < 2000 or year > 2100:
        raise HTTPException(status_code=400, detail="Invalid month")
    start = datetime(year, month, 1)
    end = datetime(year + 1, 1, 1) if month == 12 else datetime(year, month + 1, 1)
    rows = (
        db.query(AttendanceRecord, AttendanceSession, Subject)
        .select_from(AttendanceRecord)
        .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
        .join(Subject, AttendanceSession.subject_id == Subject.id)
        .filter(
            AttendanceRecord.student_id == student.id,
            AttendanceSession.started_at >= start,
            AttendanceSession.started_at < end,
        )
        .order_by(AttendanceSession.started_at)
        .all()
    )
    days: dict = {}
    for record, session, subject in rows:
        key = session.started_at.strftime("%Y-%m-%d")
        days.setdefault(key, []).append({"subject_name": subject.name, "status": record.status})
    return {"year": year, "month": month, "days": days}


@router.get("/student/report")
def student_report(
    date_from: str | None = None,
    date_to: str | None = None,
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    start, end = parse_date(date_from), parse_date(date_to, end=True)
    subjects = subject_rows(db, student.id, LOW_ATTENDANCE_PERCENT, start, end)
    attended = sum(s["attended"] for s in subjects)
    total = sum(s["total"] for s in subjects)

    query = (
        db.query(AttendanceRecord, AttendanceSession, Subject)
        .select_from(AttendanceRecord)
        .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
        .join(Subject, AttendanceSession.subject_id == Subject.id)
        .filter(AttendanceRecord.student_id == student.id)
    )
    if start is not None:
        query = query.filter(AttendanceSession.started_at >= start)
    if end is not None:
        query = query.filter(AttendanceSession.started_at < end)
    records = query.order_by(AttendanceSession.started_at.desc()).limit(1000).all()

    return {
        "student": {
            "name": student.full_name,
            "usn": student.usn,
            "department": student.department,
            "semester": student.semester,
            "section": student.section,
        },
        "generated_at": iso(utcnow()),
        "date_from": date_from,
        "date_to": date_to,
        "subjects": subjects,
        "overall": {"attended": attended, "total": total, "percentage": percent(attended, total)},
        "records": [
            {"date": iso(session.started_at), "subject_name": subject.name, "status": record.status, "method": record.method}
            for record, session, subject in records
        ],
    }


@router.get("/teacher/history")
def teacher_history(
    class_id: int | None = None,
    subject_id: int | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    teacher: Teacher = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    query = (
        db.query(AttendanceSession, ClassRoom, Subject)
        .select_from(AttendanceSession)
        .join(ClassRoom, AttendanceSession.class_id == ClassRoom.id)
        .join(Subject, AttendanceSession.subject_id == Subject.id)
        .filter(AttendanceSession.teacher_id == teacher.id)
    )
    if class_id is not None:
        query = query.filter(AttendanceSession.class_id == class_id)
    if subject_id is not None:
        query = query.filter(AttendanceSession.subject_id == subject_id)
    start, end = parse_date(date_from), parse_date(date_to, end=True)
    if start is not None:
        query = query.filter(AttendanceSession.started_at >= start)
    if end is not None:
        query = query.filter(AttendanceSession.started_at < end)
    rows = query.order_by(AttendanceSession.started_at.desc()).limit(200).all()
    if not rows:
        return []

    session_ids = [s.id for s, _, _ in rows]
    counts: dict = {}
    for sid, status, n in (
        db.query(AttendanceRecord.session_id, AttendanceRecord.status, func.count(AttendanceRecord.id))
        .filter(AttendanceRecord.session_id.in_(session_ids))
        .group_by(AttendanceRecord.session_id, AttendanceRecord.status)
        .all()
    ):
        counts.setdefault(sid, {})[status] = n
    class_ids = {c.id for _, c, _ in rows}
    enrolled = dict(
        db.query(Enrolment.class_id, func.count(Enrolment.id))
        .filter(Enrolment.class_id.in_(class_ids))
        .group_by(Enrolment.class_id)
        .all()
    )
    return [
        {
            "id": session.id,
            "class_name": classroom.name,
            "subject_name": subject.name,
            "method": session.method,
            "status": session.status,
            "started_at": iso(session.started_at),
            "present": counts.get(session.id, {}).get("present", 0),
            "late": counts.get(session.id, {}).get("late", 0),
            "absent": counts.get(session.id, {}).get("absent", 0),
            "pending": counts.get(session.id, {}).get("pending", 0),
            "enrolled": enrolled.get(classroom.id, 0),
        }
        for session, classroom, subject in rows
    ]


def compute_low_alerts(db: Session, teacher: Teacher, threshold: int, class_id: int | None = None) -> list:
    query = (
        db.query(
            AttendanceSession.class_id,
            AttendanceSession.subject_id,
            AttendanceRecord.student_id,
            AttendanceRecord.status,
            func.count(AttendanceRecord.id),
        )
        .select_from(AttendanceRecord)
        .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
        .filter(AttendanceSession.teacher_id == teacher.id, AttendanceRecord.status.in_(COUNTED))
    )
    if class_id is not None:
        query = query.filter(AttendanceSession.class_id == class_id)
    stats: dict = {}
    for cid, sid, student_id, status, n in query.group_by(
        AttendanceSession.class_id, AttendanceSession.subject_id, AttendanceRecord.student_id, AttendanceRecord.status
    ).all():
        entry = stats.setdefault((cid, sid, student_id), [0, 0])
        if status in ATTENDED:
            entry[0] += n
        else:
            entry[1] += n
    if not stats:
        return []

    enrolled = {
        (cid, student_id)
        for cid, student_id in db.query(Enrolment.class_id, Enrolment.student_id)
        .join(ClassRoom, Enrolment.class_id == ClassRoom.id)
        .filter(ClassRoom.teacher_id == teacher.id)
        .all()
    }
    students = {s.id: s for s in db.query(Student).filter(Student.id.in_({k[2] for k in stats})).all()}
    subjects = {s.id: s for s in db.query(Subject).filter(Subject.id.in_({k[1] for k in stats})).all()}
    classes = {c.id: c for c in db.query(ClassRoom).filter(ClassRoom.id.in_({k[0] for k in stats})).all()}

    alerts = []
    for (cid, sid, student_id), (attended, absent) in stats.items():
        total = attended + absent
        if (cid, student_id) not in enrolled or total == 0:
            continue
        if attended * 100 >= threshold * total:
            continue
        student = students.get(student_id)
        if student is None:
            continue
        alerts.append(
            {
                "student_id": student_id,
                "name": student.full_name,
                "usn": student.usn,
                "class_name": classes[cid].name,
                "subject_name": subjects[sid].name,
                "attended": attended,
                "total": total,
                "percentage": percent(attended, total),
            }
        )
    alerts.sort(key=lambda a: (a["percentage"], a["name"]))
    return alerts


@router.get("/teacher/alerts")
def teacher_alerts(
    threshold: int = LOW_ATTENDANCE_PERCENT,
    class_id: int | None = None,
    teacher: Teacher = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    check_threshold(threshold)
    return {"threshold": threshold, "rows": compute_low_alerts(db, teacher, threshold, class_id)}


@router.get("/teacher/report")
def teacher_report(
    class_id: int,
    subject_id: int | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    teacher: Teacher = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    classroom = db.get(ClassRoom, class_id)
    if classroom is None or classroom.teacher_id != teacher.id:
        raise HTTPException(status_code=404, detail="Class not found")
    subject = None
    if subject_id is not None:
        subject = db.get(Subject, subject_id)
        if subject is None or subject.class_id != classroom.id:
            raise HTTPException(status_code=400, detail="Choose a subject that belongs to this class")
    start, end = parse_date(date_from), parse_date(date_to, end=True)

    session_query = db.query(func.count(AttendanceSession.id)).filter(AttendanceSession.class_id == classroom.id)
    record_query = (
        db.query(AttendanceRecord.student_id, AttendanceRecord.status, func.count(AttendanceRecord.id))
        .select_from(AttendanceRecord)
        .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
        .filter(AttendanceSession.class_id == classroom.id, AttendanceRecord.status.in_(COUNTED))
    )
    if subject is not None:
        session_query = session_query.filter(AttendanceSession.subject_id == subject.id)
        record_query = record_query.filter(AttendanceSession.subject_id == subject.id)
    if start is not None:
        session_query = session_query.filter(AttendanceSession.started_at >= start)
        record_query = record_query.filter(AttendanceSession.started_at >= start)
    if end is not None:
        session_query = session_query.filter(AttendanceSession.started_at < end)
        record_query = record_query.filter(AttendanceSession.started_at < end)

    counts: dict = {}
    for student_id, status, n in record_query.group_by(AttendanceRecord.student_id, AttendanceRecord.status).all():
        counts.setdefault(student_id, {"present": 0, "late": 0, "absent": 0, "od": 0})[status] = n

    students = (
        db.query(Student)
        .join(Enrolment, Enrolment.student_id == Student.id)
        .filter(Enrolment.class_id == classroom.id)
        .order_by(Student.usn)
        .all()
    )
    rows = []
    for student in students:
        c = counts.get(student.id, {"present": 0, "late": 0, "absent": 0, "od": 0})
        attended = c["present"] + c["late"] + c["od"]
        total = attended + c["absent"]
        rows.append(
            {
                "usn": student.usn,
                "name": student.full_name,
                "present": c["present"],
                "late": c["late"],
                "od": c["od"],
                "absent": c["absent"],
                "attended": attended,
                "total": total,
                "percentage": percent(attended, total),
            }
        )
    all_attended = sum(r["attended"] for r in rows)
    all_total = sum(r["total"] for r in rows)
    return {
        "class_name": classroom.name,
        "subject_name": subject.name if subject else "All subjects",
        "date_from": date_from,
        "date_to": date_to,
        "generated_at": iso(utcnow()),
        "sessions": session_query.scalar() or 0,
        "average": percent(all_attended, all_total),
        "rows": rows,
    }


@router.get("/teacher/sheet")
def attendance_sheet(
    class_id: int,
    subject_id: int | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    teacher: Teacher = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    classroom = db.get(ClassRoom, class_id)
    if classroom is None or classroom.teacher_id != teacher.id:
        raise HTTPException(status_code=404, detail="Class not found")
    subject = None
    if subject_id is not None:
        subject = db.get(Subject, subject_id)
        if subject is None or subject.class_id != classroom.id:
            raise HTTPException(status_code=400, detail="Choose a subject that belongs to this class")
    start, end = parse_date(date_from), parse_date(date_to, end=True)

    query = (
        db.query(AttendanceSession, Subject)
        .join(Subject, AttendanceSession.subject_id == Subject.id)
        .filter(AttendanceSession.class_id == classroom.id, AttendanceSession.status == "ended")
    )
    if subject is not None:
        query = query.filter(AttendanceSession.subject_id == subject.id)
    if start is not None:
        query = query.filter(AttendanceSession.started_at >= start)
    if end is not None:
        query = query.filter(AttendanceSession.started_at < end)
    sessions = query.order_by(AttendanceSession.started_at).limit(100).all()

    marks: dict = {}
    if sessions:
        ids = [s.id for s, _ in sessions]
        for session_id, student_id, status in (
            db.query(AttendanceRecord.session_id, AttendanceRecord.student_id, AttendanceRecord.status)
            .filter(AttendanceRecord.session_id.in_(ids))
            .all()
        ):
            marks.setdefault(student_id, {})[str(session_id)] = status

    students = (
        db.query(Student)
        .join(Enrolment, Enrolment.student_id == Student.id)
        .filter(Enrolment.class_id == classroom.id)
        .order_by(Student.usn)
        .all()
    )
    return {
        "class_name": classroom.name,
        "subject_name": subject.name if subject else "All subjects",
        "sessions": [{"id": s.id, "date": iso(s.started_at), "subject_name": sub.name} for s, sub in sessions],
        "students": [{"usn": st.usn, "name": st.full_name, "marks": marks.get(st.id, {})} for st in students],
    }
