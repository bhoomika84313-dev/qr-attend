import secrets
from datetime import timedelta
from math import asin, cos, radians, sin, sqrt

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from sqlalchemy import and_, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import FRONTEND_URL, GPS_ACCURACY_LIMIT_M, LOW_ATTENDANCE_PERCENT, QR_GRACE_SECONDS, QR_REFRESH_SECONDS
from app.database import get_db
from app.deps import require_student, require_teacher
from app.emailer import send_email
from app.models import (
    LeaveRequest,
    AttendanceRecord,
    AttendanceSession,
    AuditLog,
    ClassRoom,
    EmailToken,
    Enrolment,
    QrToken,
    RegisteredDevice,
    Student,
    Subject,
    Teacher,
    utcnow,
)
from app.notify import notify
from app.routers.auth import issue_token
from app.schemas import ManualSave, MarkRequest, RecordUpdate, SessionCreate, TokenRequest
from app.security import hash_token

router = APIRouter(prefix="/api", tags=["attendance"])

CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
ATTENDED = ("present", "late", "od")
METHOD_LABEL = {"qr": "the QR code", "session_id": "the Session ID"}


def iso(value):
    return value.isoformat() + "Z" if value else None


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()[:64]
    return request.client.host[:64] if request.client else ""


def audit(db: Session, request: Request, role: str, actor_id: int | None, action: str, detail: str = "") -> None:
    db.add(AuditLog(actor_role=role, actor_id=actor_id, action=action, detail=detail[:500], ip_address=client_ip(request)))
    db.commit()


def new_session_code(db: Session) -> str:
    for _ in range(30):
        code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(6))
        if db.query(AttendanceSession).filter(AttendanceSession.session_code == code).first() is None:
            return code
    raise HTTPException(status_code=500, detail="Could not create a session ID. Please try again.")


def distance_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius = 6371000.0
    p1, p2 = radians(lat1), radians(lat2)
    d_phi = p2 - p1
    d_lambda = radians(lon2 - lon1)
    a = sin(d_phi / 2) ** 2 + cos(p1) * cos(p2) * sin(d_lambda / 2) ** 2
    return 2 * radius * asin(sqrt(a))


def describe_device(user_agent: str) -> str:
    ua = user_agent or ""
    if "iPhone" in ua:
        system = "iPhone"
    elif "iPad" in ua:
        system = "iPad"
    elif "Android" in ua:
        system = "Android phone"
    elif "Windows" in ua:
        system = "Windows computer"
    elif "Mac OS" in ua or "Macintosh" in ua:
        system = "Mac"
    elif "Linux" in ua:
        system = "Linux computer"
    else:
        system = "Unknown device"
    if "Edg/" in ua:
        browser = "Edge"
    elif "Firefox/" in ua:
        browser = "Firefox"
    elif "Chrome/" in ua or "CriOS" in ua:
        browser = "Chrome"
    elif "Safari/" in ua:
        browser = "Safari"
    else:
        browser = "browser"
    return f"{system} ({browser})"


def notify_low_attendance(db: Session, session: AttendanceSession) -> None:
    subject = db.get(Subject, session.subject_id)
    rows = (
        db.query(AttendanceRecord.student_id, AttendanceRecord.status, func.count(AttendanceRecord.id))
        .select_from(AttendanceRecord)
        .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
        .filter(
            AttendanceSession.subject_id == session.subject_id,
            AttendanceRecord.status.in_(("present", "late", "absent")),
        )
        .group_by(AttendanceRecord.student_id, AttendanceRecord.status)
        .all()
    )
    stats = {}
    for student_id, status, n in rows:
        entry = stats.setdefault(student_id, [0, 0])
        if status in ATTENDED:
            entry[0] += n
        else:
            entry[1] += n
    absent_now = [
        row[0]
        for row in db.query(AttendanceRecord.student_id)
        .filter(AttendanceRecord.session_id == session.id, AttendanceRecord.status == "absent")
        .all()
    ]
    for student_id in absent_now:
        attended, absent = stats.get(student_id, [0, 0])
        total = attended + absent
        if total and attended * 100 < LOW_ATTENDANCE_PERCENT * total:
            pct = round(attended * 100 / total, 1)
            notify(
                db,
                "student",
                student_id,
                "Low attendance warning",
                f"Your attendance in {subject.name if subject else 'a subject'} is {pct}%, below {LOW_ATTENDANCE_PERCENT}%.",
            )


def finalize_session(db: Session, session: AttendanceSession, at=None) -> None:
    if session.status == "ended":
        return
    session.status = "ended"
    session.ended_at = at or utcnow()
    enrolled = [row[0] for row in db.query(Enrolment.student_id).filter(Enrolment.class_id == session.class_id).all()]
    marked = {row[0] for row in db.query(AttendanceRecord.student_id).filter(AttendanceRecord.session_id == session.id).all()}
    day = session.started_at.strftime("%Y-%m-%d")
    leave_status = {}
    for leave in (
        db.query(LeaveRequest)
        .filter(
            LeaveRequest.class_id == session.class_id,
            LeaveRequest.status == "approved",
            LeaveRequest.start_date <= day,
            LeaveRequest.end_date >= day,
        )
        .all()
    ):
        leave_status[leave.student_id] = ("od" if leave.leave_type == "od" else "leave", leave.leave_type)
    for student_id in enrolled:
        if student_id not in marked:
            status, kind = leave_status.get(student_id, ("absent", ""))
            db.add(
                AttendanceRecord(
                    session_id=session.id,
                    student_id=student_id,
                    status=status,
                    method=session.method,
                    marked_by="system",
                    marked_at=session.ended_at,
                    gps_status="not_required",
                    flag_reason=("Approved leave: " + kind) if kind else "",
                )
            )
    db.flush()
    notify_low_attendance(db, session)
    db.commit()


def refresh_session(db: Session, session: AttendanceSession) -> None:
    if session.status in ("active", "paused") and session.expires_at is not None and utcnow() >= session.expires_at:
        finalize_session(db, session, at=session.expires_at)


def owned_session(db: Session, teacher: Teacher, session_id: int) -> AttendanceSession:
    session = db.get(AttendanceSession, session_id)
    if session is None or session.teacher_id != teacher.id:
        raise HTTPException(status_code=404, detail="Session not found")
    refresh_session(db, session)
    return session


def session_out(db: Session, s: AttendanceSession) -> dict:
    counts = dict(
        db.query(AttendanceRecord.status, func.count(AttendanceRecord.id))
        .filter(AttendanceRecord.session_id == s.id)
        .group_by(AttendanceRecord.status)
        .all()
    )
    enrolled = db.query(func.count(Enrolment.id)).filter(Enrolment.class_id == s.class_id).scalar() or 0
    classroom = db.get(ClassRoom, s.class_id)
    subject = db.get(Subject, s.subject_id)
    remaining = None
    if s.expires_at is not None and s.status in ("active", "paused"):
        remaining = max(0, int((s.expires_at - utcnow()).total_seconds()))
    present = counts.get("present", 0)
    late = counts.get("late", 0)
    absent = counts.get("absent", 0)
    pending = counts.get("pending", 0)
    on_duty = counts.get("od", 0)
    on_leave = counts.get("leave", 0)
    return {
        "id": s.id,
        "class_id": s.class_id,
        "class_name": classroom.name if classroom else "",
        "subject_id": s.subject_id,
        "subject_name": subject.name if subject else "",
        "subject_code": subject.code if subject else "",
        "method": s.method,
        "session_code": s.session_code,
        "status": s.status,
        "require_gps": s.require_gps,
        "started_at": iso(s.started_at),
        "expires_at": iso(s.expires_at),
        "ended_at": iso(s.ended_at),
        "seconds_remaining": remaining,
        "enrolled": enrolled,
        "present": present,
        "late": late,
        "absent": absent,
        "pending": pending,
        "od": on_duty,
        "leave": on_leave,
        "not_marked": max(0, enrolled - present - late - absent - pending - on_duty - on_leave),
    }


def upsert_teacher_record(db: Session, session: AttendanceSession, student_id: int, status: str) -> AttendanceRecord:
    record = (
        db.query(AttendanceRecord)
        .filter(AttendanceRecord.session_id == session.id, AttendanceRecord.student_id == student_id)
        .first()
    )
    if record is None:
        record = AttendanceRecord(
            session_id=session.id,
            student_id=student_id,
            status=status,
            method="manual",
            marked_by="teacher",
            marked_at=utcnow(),
            gps_status="manual",
        )
        db.add(record)
    else:
        record.status = status
        record.marked_by = "teacher"
        record.marked_at = utcnow()
        if record.gps_status in ("unreliable", "outside", "unavailable"):
            record.flag_reason = (record.flag_reason + " (reviewed by teacher)")[:255]
    return record


@router.post("/teacher/sessions", status_code=201)
def create_session(
    data: SessionCreate,
    request: Request,
    teacher: Teacher = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    classroom = db.get(ClassRoom, data.class_id)
    if classroom is None or classroom.teacher_id != teacher.id:
        raise HTTPException(status_code=404, detail="Class not found")
    subject = db.get(Subject, data.subject_id)
    if subject is None or subject.class_id != classroom.id:
        raise HTTPException(status_code=400, detail="Choose a subject that belongs to this class")

    open_sessions = (
        db.query(AttendanceSession)
        .filter(AttendanceSession.class_id == classroom.id, AttendanceSession.status.in_(("active", "paused")))
        .all()
    )
    for existing in open_sessions:
        refresh_session(db, existing)
    if any(s.status in ("active", "paused") for s in open_sessions):
        raise HTTPException(status_code=409, detail="This class already has a running session. End it before starting a new one.")

    require_gps = data.require_gps and data.method != "manual"
    if require_gps and (classroom.latitude is None or classroom.longitude is None):
        raise HTTPException(
            status_code=400,
            detail="This class has no classroom location. Set it on the class page, or turn off the location check.",
        )

    now = utcnow()
    session = AttendanceSession(
        class_id=classroom.id,
        subject_id=subject.id,
        teacher_id=teacher.id,
        method=data.method,
        session_code=new_session_code(db),
        status="active",
        require_gps=require_gps,
        started_at=now,
        expires_at=None if data.method == "manual" else now + timedelta(minutes=data.duration_minutes),
    )
    db.add(session)
    db.commit()
    audit(db, request, "teacher", teacher.id, "session_created", f"session {session.id} method {session.method}")
    return session_out(db, session)


@router.get("/teacher/sessions/active")
def active_sessions(teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    sessions = (
        db.query(AttendanceSession)
        .filter(AttendanceSession.teacher_id == teacher.id, AttendanceSession.status.in_(("active", "paused")))
        .order_by(AttendanceSession.started_at.desc())
        .all()
    )
    result = []
    for s in sessions:
        refresh_session(db, s)
        if s.status in ("active", "paused"):
            result.append(session_out(db, s))
    return result


@router.get("/teacher/sessions/{session_id}")
def session_detail(session_id: int, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    session = owned_session(db, teacher, session_id)
    rows = (
        db.query(Student, AttendanceRecord)
        .select_from(Student)
        .join(Enrolment, Enrolment.student_id == Student.id)
        .outerjoin(
            AttendanceRecord,
            and_(AttendanceRecord.student_id == Student.id, AttendanceRecord.session_id == session.id),
        )
        .filter(Enrolment.class_id == session.class_id)
        .order_by(Student.full_name)
        .all()
    )
    students = []
    for student, record in rows:
        students.append(
            {
                "student_id": student.id,
                "full_name": student.full_name,
                "usn": student.usn,
                "status": record.status if record else None,
                "method": record.method if record else None,
                "marked_by": record.marked_by if record else None,
                "marked_at": iso(record.marked_at) if record else None,
                "gps_status": record.gps_status if record else None,
                "distance_m": round(record.distance_m) if record and record.distance_m is not None else None,
                "gps_accuracy": round(record.gps_accuracy) if record and record.gps_accuracy is not None else None,
                "flag_reason": record.flag_reason if record else "",
            }
        )
    result = session_out(db, session)
    result["students"] = students
    return result


@router.get("/teacher/sessions/{session_id}/qr")
def current_qr(session_id: int, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    session = owned_session(db, teacher, session_id)
    if session.method != "qr":
        raise HTTPException(status_code=400, detail="This session does not use a QR code")
    if session.status != "active":
        raise HTTPException(status_code=409, detail=f"Session is {session.status}")
    now = utcnow()
    latest = (
        db.query(QrToken).filter(QrToken.session_id == session.id).order_by(QrToken.created_at.desc()).first()
    )
    if latest is None or (now - latest.created_at).total_seconds() >= QR_REFRESH_SECONDS:
        db.query(QrToken).filter(QrToken.session_id == session.id, QrToken.expires_at < now - timedelta(minutes=5)).delete()
        latest = QrToken(
            session_id=session.id,
            token=secrets.token_urlsafe(9),
            created_at=now,
            expires_at=now + timedelta(seconds=QR_REFRESH_SECONDS + QR_GRACE_SECONDS),
        )
        db.add(latest)
        db.commit()
    age = (now - latest.created_at).total_seconds()
    return {
        "payload": f"QRA1:{session.session_code}:{latest.token}",
        "seconds_left": max(0, int(QR_REFRESH_SECONDS - age)),
        "refresh_seconds": QR_REFRESH_SECONDS,
    }


@router.post("/teacher/sessions/{session_id}/pause")
def pause_session(session_id: int, request: Request, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    session = owned_session(db, teacher, session_id)
    if session.status != "active":
        raise HTTPException(status_code=409, detail="Only a running session can be paused")
    session.status = "paused"
    db.commit()
    audit(db, request, "teacher", teacher.id, "session_paused", f"session {session.id}")
    return session_out(db, session)


@router.post("/teacher/sessions/{session_id}/resume")
def resume_session(session_id: int, request: Request, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    session = owned_session(db, teacher, session_id)
    if session.status != "paused":
        raise HTTPException(status_code=409, detail="Only a paused session can be resumed")
    session.status = "active"
    db.commit()
    audit(db, request, "teacher", teacher.id, "session_resumed", f"session {session.id}")
    return session_out(db, session)


@router.post("/teacher/sessions/{session_id}/extend")
def extend_session(session_id: int, request: Request, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    session = owned_session(db, teacher, session_id)
    if session.status == "ended" or session.expires_at is None:
        raise HTTPException(status_code=409, detail="This session cannot be extended")
    session.expires_at = max(utcnow(), session.expires_at) + timedelta(minutes=5)
    db.commit()
    audit(db, request, "teacher", teacher.id, "session_extended", f"session {session.id}")
    return session_out(db, session)


@router.post("/teacher/sessions/{session_id}/end")
def end_session(session_id: int, request: Request, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    session = owned_session(db, teacher, session_id)
    if session.status != "ended":
        finalize_session(db, session)
        audit(db, request, "teacher", teacher.id, "session_ended", f"session {session.id}")
    return session_out(db, session)


@router.put("/teacher/sessions/{session_id}/records/{student_id}")
def update_record(
    session_id: int,
    student_id: int,
    data: RecordUpdate,
    request: Request,
    teacher: Teacher = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    session = owned_session(db, teacher, session_id)
    enrolled = (
        db.query(Enrolment).filter(Enrolment.class_id == session.class_id, Enrolment.student_id == student_id).first()
    )
    if enrolled is None:
        raise HTTPException(status_code=404, detail="This student is not in the class")
    upsert_teacher_record(db, session, student_id, data.status)
    db.commit()
    audit(db, request, "teacher", teacher.id, "record_overridden", f"session {session.id} student {student_id} -> {data.status}")
    return session_out(db, session)


@router.post("/teacher/sessions/{session_id}/manual-save")
def manual_save(
    session_id: int,
    data: ManualSave,
    request: Request,
    teacher: Teacher = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    session = owned_session(db, teacher, session_id)
    if session.method != "manual" or session.status != "active":
        raise HTTPException(status_code=409, detail="This is not an open manual attendance session")
    enrolled_ids = {row[0] for row in db.query(Enrolment.student_id).filter(Enrolment.class_id == session.class_id).all()}
    for mark in data.marks:
        if mark.student_id in enrolled_ids:
            upsert_teacher_record(db, session, mark.student_id, mark.status)
    db.commit()
    finalize_session(db, session)
    audit(db, request, "teacher", teacher.id, "manual_attendance_saved", f"session {session.id}")
    return session_out(db, session)


def evaluate_gps(session: AttendanceSession, classroom: ClassRoom, data: MarkRequest):
    if not session.require_gps:
        return "present", "not_required", None, "", "Attendance marked."
    if classroom.latitude is None or classroom.longitude is None:
        return "pending", "unavailable", None, "Classroom location is not set", "The classroom location is not set, so your attendance was sent to your teacher for review."
    if data.gps_unavailable or data.latitude is None or data.longitude is None:
        return "pending", "unavailable", None, "Student location was not available", "Your location was not available, so your attendance was sent to your teacher for review."
    if not (-90 <= data.latitude <= 90 and -180 <= data.longitude <= 180):
        raise HTTPException(status_code=400, detail="Invalid location received")
    accuracy = data.accuracy if data.accuracy is not None else 99999.0
    dist = distance_m(data.latitude, data.longitude, classroom.latitude, classroom.longitude)
    if accuracy > GPS_ACCURACY_LIMIT_M:
        reason = f"Location accuracy was only {round(accuracy)} m (limit {GPS_ACCURACY_LIMIT_M} m)"
        return "pending", "unreliable", dist, reason, "Your location reading was not accurate enough, so your attendance was sent to your teacher for review. Move near a window or outdoors and try again."
    if dist > classroom.radius_m:
        reason = f"{round(dist)} m from the classroom (limit {classroom.radius_m} m)"
        return "pending", "outside", dist, reason, f"You appear to be {round(dist)} m from the classroom, so your attendance was sent to your teacher for review."
    return "present", "verified", dist, "", "Attendance marked."


def check_device(db: Session, request: Request, student: Student, device_id: str) -> str:
    device_hash = hash_token(device_id)
    mine = db.query(RegisteredDevice).filter(RegisteredDevice.student_id == student.id, RegisteredDevice.status == "active").first()
    if mine is not None:
        if mine.device_hash != device_hash:
            audit(db, request, "student", student.id, "device_mismatch", f"student {student.usn}")
            raise HTTPException(
                status_code=403,
                detail="This is not your registered device. Use your own phone, or request a device change from your Profile page.",
            )
        return device_hash
    taken = (
        db.query(RegisteredDevice)
        .filter(RegisteredDevice.device_hash == device_hash, RegisteredDevice.status == "active", RegisteredDevice.student_id != student.id)
        .first()
    )
    if taken is not None:
        audit(db, request, "student", student.id, "device_in_use", f"student {student.usn}")
        raise HTTPException(status_code=403, detail="This device is already registered to another student account.")
    db.add(RegisteredDevice(student_id=student.id, device_hash=device_hash, label=describe_device(request.headers.get("user-agent", ""))))
    db.commit()
    audit(db, request, "student", student.id, "device_registered", f"student {student.usn}")
    return device_hash


@router.post("/student/attendance/mark")
def mark_attendance(
    data: MarkRequest,
    request: Request,
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    session = (
        db.query(AttendanceSession)
        .filter(AttendanceSession.session_code == data.session_code, AttendanceSession.method != "manual")
        .first()
    )
    if session is None:
        raise HTTPException(status_code=404, detail="No session found with this ID. Check it and try again.")
    refresh_session(db, session)
    if session.status == "ended":
        raise HTTPException(status_code=410, detail="This attendance session has ended.")
    if session.status == "paused":
        raise HTTPException(status_code=409, detail="Attendance is paused by your teacher. Try again in a moment.")

    enrolled = db.query(Enrolment).filter(Enrolment.class_id == session.class_id, Enrolment.student_id == student.id).first()
    if enrolled is None:
        audit(db, request, "student", student.id, "not_enrolled_attempt", f"session {session.id} student {student.usn}")
        raise HTTPException(status_code=403, detail="You are not enrolled in this class.")

    if data.method != session.method:
        if session.method == "qr":
            raise HTTPException(status_code=400, detail="This session uses a QR code. Scan the QR code shown by your teacher.")
        raise HTTPException(status_code=400, detail="This session uses a Session ID. Enter the Session ID shown by your teacher.")

    if session.method == "qr":
        valid = (
            db.query(QrToken)
            .filter(QrToken.session_id == session.id, QrToken.token == (data.token or ""), QrToken.expires_at >= utcnow())
            .first()
        )
        if valid is None:
            audit(db, request, "student", student.id, "bad_qr_token", f"session {session.id} student {student.usn}")
            raise HTTPException(status_code=400, detail="This QR code has expired. Scan the code currently shown on your teacher's screen.")

    existing = (
        db.query(AttendanceRecord)
        .filter(AttendanceRecord.session_id == session.id, AttendanceRecord.student_id == student.id)
        .first()
    )
    if existing is not None and existing.status != "pending":
        raise HTTPException(status_code=409, detail="Your attendance for this session is already recorded.")

    device_hash = check_device(db, request, student, data.device_id)

    classroom = db.get(ClassRoom, session.class_id)
    status, gps_status, dist, reason, message = evaluate_gps(session, classroom, data)

    if existing is None:
        record = AttendanceRecord(session_id=session.id, student_id=student.id, status=status, method=session.method, marked_by="student")
        db.add(record)
    else:
        record = existing
        record.status = status
    record.marked_at = utcnow()
    record.gps_latitude = data.latitude
    record.gps_longitude = data.longitude
    record.gps_accuracy = data.accuracy
    record.distance_m = dist
    record.gps_status = gps_status
    record.flag_reason = reason
    record.device_hash = device_hash
    if status == "pending":
        subject_for_note = db.get(Subject, session.subject_id)
        notify(
            db,
            "teacher",
            session.teacher_id,
            "Attendance needs review",
            f"{student.full_name} ({student.usn}) in {classroom.name} - {subject_for_note.name if subject_for_note else ''}: {reason or 'needs review'}.",
        )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Your attendance for this session is already recorded.")

    audit(db, request, "student", student.id, "attendance_marked", f"session {session.id} status {status} gps {gps_status}")
    subject = db.get(Subject, session.subject_id)
    return {
        "status": status,
        "gps_status": gps_status,
        "message": message,
        "subject_name": subject.name if subject else "",
        "class_name": classroom.name if classroom else "",
    }


@router.get("/student/device")
def device_info(student: Student = Depends(require_student), db: Session = Depends(get_db)):
    device = db.query(RegisteredDevice).filter(RegisteredDevice.student_id == student.id, RegisteredDevice.status == "active").first()
    if device is None:
        return {"registered": False, "label": "", "registered_at": None}
    return {"registered": True, "label": device.label, "registered_at": iso(device.created_at)}


@router.post("/student/device/change-request")
def device_change_request(
    background: BackgroundTasks,
    request: Request,
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    device = db.query(RegisteredDevice).filter(RegisteredDevice.student_id == student.id, RegisteredDevice.status == "active").first()
    if device is None:
        raise HTTPException(status_code=400, detail="You have no registered device yet. Your device is registered the first time you mark attendance.")
    raw = issue_token(db, "student", student.id, "device_change", 1)
    link = f"{FRONTEND_URL}/confirm-device?token={raw}"
    body = (
        f"Hello {student.full_name},\n\n"
        "You asked to change your registered attendance device. Open this link to confirm:\n"
        f"{link}\n\n"
        "After confirming, the next device you use to mark attendance becomes your registered device. "
        "The link is valid for 1 hour. If you did not ask for this, ignore this email."
    )
    background.add_task(send_email, student.email, "Confirm your QR-Attend device change", body)
    audit(db, request, "student", student.id, "device_change_requested", f"student {student.usn}")
    return {"message": "We sent a confirmation link to your email address."}


@router.post("/device/confirm")
def confirm_device_change(data: TokenRequest, request: Request, db: Session = Depends(get_db)):
    record = (
        db.query(EmailToken)
        .filter(EmailToken.token_hash == hash_token(data.token), EmailToken.purpose == "device_change")
        .first()
    )
    if record is None or record.used or record.expires_at < utcnow():
        raise HTTPException(status_code=400, detail="This confirmation link is invalid or has expired")
    devices = db.query(RegisteredDevice).filter(RegisteredDevice.student_id == record.user_id, RegisteredDevice.status == "active").all()
    for device in devices:
        device.status = "replaced"
        device.replaced_at = utcnow()
    record.used = True
    db.commit()
    audit(db, request, "student", record.user_id, "device_change_confirmed", "")
    return {"message": "Device change confirmed. The next device you use to mark attendance will become your registered device."}


@router.delete("/teacher/sessions/{session_id}")
def discard_manual_session(session_id: int, request: Request, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    session = owned_session(db, teacher, session_id)
    has_records = db.query(AttendanceRecord.id).filter(AttendanceRecord.session_id == session.id).first() is not None
    if session.method != "manual" or session.status != "active" or has_records:
        raise HTTPException(status_code=409, detail="Only an unsaved manual session can be discarded")
    db.delete(session)
    db.commit()
    audit(db, request, "teacher", teacher.id, "manual_session_discarded", f"session {session_id}")
    return {"message": "Session discarded"}
