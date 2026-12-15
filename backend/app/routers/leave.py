from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_student, require_teacher
from app.models import (
    AttendanceRecord,
    AttendanceSession,
    ClassRoom,
    Enrolment,
    LeaveRequest,
    Student,
    Teacher,
    utcnow,
)
from app.notify import notify
from app.routers.attendance import audit
from app.schemas import CorrectionResolve, LeaveCreate

router = APIRouter(prefix="/api", tags=["leave"])

LABEL = {"personal": "personal leave", "medical": "medical leave", "od": "on duty (OD)"}


def iso(value):
    return value.isoformat() + "Z" if value else None


def leave_out(leave: LeaveRequest, classroom: ClassRoom, student: Student | None = None) -> dict:
    data = {
        "id": leave.id,
        "class_id": classroom.id,
        "class_name": classroom.name,
        "leave_type": leave.leave_type,
        "start_date": leave.start_date,
        "end_date": leave.end_date,
        "reason": leave.reason,
        "status": leave.status,
        "teacher_note": leave.teacher_note,
        "created_at": iso(leave.created_at),
    }
    if student is not None:
        data["student_name"] = student.full_name
        data["usn"] = student.usn
    return data


def apply_leave_to_records(db: Session, leave: LeaveRequest) -> None:
    start = datetime.strptime(leave.start_date, "%Y-%m-%d")
    end = datetime.strptime(leave.end_date, "%Y-%m-%d") + timedelta(days=1)
    status = "od" if leave.leave_type == "od" else "leave"
    records = (
        db.query(AttendanceRecord)
        .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
        .filter(
            AttendanceRecord.student_id == leave.student_id,
            AttendanceSession.class_id == leave.class_id,
            AttendanceSession.started_at >= start,
            AttendanceSession.started_at < end,
            AttendanceRecord.status.in_(("absent", "pending")),
        )
        .all()
    )
    for record in records:
        record.status = status
        record.marked_by = "teacher"
        record.marked_at = utcnow()
        record.flag_reason = ("Approved " + LABEL[leave.leave_type])[:255]


@router.post("/student/leave", status_code=201)
def request_leave(
    data: LeaveCreate,
    request: Request,
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    created = []
    for class_id in data.class_ids:
        enrolled = db.query(Enrolment).filter(Enrolment.class_id == class_id, Enrolment.student_id == student.id).first()
        classroom = db.get(ClassRoom, class_id)
        if enrolled is None or classroom is None:
            raise HTTPException(status_code=400, detail="You can only request leave for classes you are in.")
        overlap = (
            db.query(LeaveRequest)
            .filter(
                LeaveRequest.student_id == student.id,
                LeaveRequest.class_id == class_id,
                LeaveRequest.status.in_(("pending", "approved")),
                LeaveRequest.start_date <= data.end_date,
                LeaveRequest.end_date >= data.start_date,
            )
            .first()
        )
        if overlap is not None:
            raise HTTPException(
                status_code=409,
                detail=f"You already have a leave request for {classroom.name} that overlaps these dates.",
            )
        leave = LeaveRequest(
            student_id=student.id,
            class_id=class_id,
            leave_type=data.leave_type,
            start_date=data.start_date,
            end_date=data.end_date,
            reason=data.reason,
        )
        db.add(leave)
        notify(
            db,
            "teacher",
            classroom.teacher_id,
            "New leave request",
            f"{student.full_name} ({student.usn}) requested {LABEL[data.leave_type]} from {data.start_date} to {data.end_date}.",
        )
        created.append(classroom.name)
    db.commit()
    audit(db, request, "student", student.id, "leave_requested", f"{data.leave_type} {data.start_date} to {data.end_date}")
    return {"message": "Leave request sent to: " + ", ".join(created)}


@router.get("/student/leave")
def my_leave(student: Student = Depends(require_student), db: Session = Depends(get_db)):
    rows = (
        db.query(LeaveRequest, ClassRoom)
        .join(ClassRoom, LeaveRequest.class_id == ClassRoom.id)
        .filter(LeaveRequest.student_id == student.id)
        .order_by(LeaveRequest.created_at.desc())
        .all()
    )
    return [leave_out(leave, classroom) for leave, classroom in rows]


@router.post("/student/leave/{leave_id}/cancel")
def cancel_leave(leave_id: int, student: Student = Depends(require_student), db: Session = Depends(get_db)):
    leave = db.get(LeaveRequest, leave_id)
    if leave is None or leave.student_id != student.id:
        raise HTTPException(status_code=404, detail="Leave request not found")
    if leave.status != "pending":
        raise HTTPException(status_code=409, detail="Only a pending request can be cancelled")
    leave.status = "cancelled"
    leave.resolved_at = utcnow()
    db.commit()
    return {"message": "Leave request cancelled"}


@router.get("/teacher/leave")
def teacher_leave(status: str = "", teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    query = (
        db.query(LeaveRequest, ClassRoom, Student)
        .select_from(LeaveRequest)
        .join(ClassRoom, LeaveRequest.class_id == ClassRoom.id)
        .join(Student, LeaveRequest.student_id == Student.id)
        .filter(ClassRoom.teacher_id == teacher.id)
    )
    if status in ("pending", "approved", "rejected", "cancelled"):
        query = query.filter(LeaveRequest.status == status)
    rows = query.order_by(LeaveRequest.created_at.desc()).limit(200).all()
    return [leave_out(leave, classroom, student) for leave, classroom, student in rows]


@router.post("/teacher/leave/{leave_id}/resolve")
def resolve_leave(
    leave_id: int,
    data: CorrectionResolve,
    request: Request,
    teacher: Teacher = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    leave = db.get(LeaveRequest, leave_id)
    classroom = db.get(ClassRoom, leave.class_id) if leave else None
    if leave is None or classroom is None or classroom.teacher_id != teacher.id:
        raise HTTPException(status_code=404, detail="Leave request not found")
    if leave.status != "pending":
        raise HTTPException(status_code=409, detail="This request has already been handled")

    if data.action == "approve":
        leave.status = "approved"
        apply_leave_to_records(db, leave)
        title = "Leave approved"
        message = f"Your {LABEL[leave.leave_type]} for {classroom.name} ({leave.start_date} to {leave.end_date}) was approved."
    else:
        leave.status = "rejected"
        title = "Leave not approved"
        message = f"Your {LABEL[leave.leave_type]} request for {classroom.name} was not approved."
    if data.note:
        leave.teacher_note = data.note
        message = f"{message} Note: {data.note}"
    leave.resolved_at = utcnow()
    notify(db, "student", leave.student_id, title, message)
    db.commit()
    audit(db, request, "teacher", teacher.id, "leave_" + leave.status, f"request {leave.id}")
    return {"message": "Request " + leave.status}
