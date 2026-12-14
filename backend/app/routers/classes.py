import secrets

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_student, require_teacher
from app.models import AttendanceSession, ClassRoom, Enrolment, Student, Subject, Teacher, TimetableEntry
from app.notify import notify
from app.schemas import AddStudentRequest, ClassIn, InviteToggle, JoinRequest, SubjectIn

router = APIRouter(prefix="/api", tags=["classes"])

CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def new_invite_code(db: Session) -> str:
    for _ in range(20):
        code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(8))
        if db.query(ClassRoom).filter(ClassRoom.invite_code == code).first() is None:
            return code
    raise HTTPException(status_code=500, detail="Could not create an invite code. Please try again.")


def get_owned_class(db: Session, teacher: Teacher, class_id: int) -> ClassRoom:
    classroom = db.get(ClassRoom, class_id)
    if classroom is None or classroom.teacher_id != teacher.id:
        raise HTTPException(status_code=404, detail="Class not found")
    return classroom


def count_students(db: Session, class_id: int) -> int:
    return db.query(func.count(Enrolment.id)).filter(Enrolment.class_id == class_id).scalar() or 0


def count_subjects(db: Session, class_id: int) -> int:
    return db.query(func.count(Subject.id)).filter(Subject.class_id == class_id).scalar() or 0


def class_out(db: Session, c: ClassRoom) -> dict:
    return {
        "id": c.id,
        "name": c.name,
        "department": c.department,
        "semester": c.semester,
        "section": c.section,
        "invite_code": c.invite_code,
        "invites_open": c.invites_open,
        "latitude": c.latitude,
        "longitude": c.longitude,
        "radius_m": c.radius_m,
        "student_count": count_students(db, c.id),
        "subject_count": count_subjects(db, c.id),
        "created_at": c.created_at.isoformat(),
    }


def subject_out(s: Subject) -> dict:
    return {"id": s.id, "class_id": s.class_id, "name": s.name, "code": s.code}


def student_row(student: Student, enrolment: Enrolment) -> dict:
    return {
        "student_id": student.id,
        "full_name": student.full_name,
        "usn": student.usn,
        "email": student.email,
        "phone": student.phone,
        "department": student.department,
        "semester": student.semester,
        "section": student.section,
        "source": enrolment.source,
        "enrolled_at": enrolment.created_at.isoformat(),
    }


@router.get("/teacher/classes")
def list_classes(teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    classes = db.query(ClassRoom).filter(ClassRoom.teacher_id == teacher.id).order_by(ClassRoom.created_at.desc()).all()
    return [class_out(db, c) for c in classes]


@router.post("/teacher/classes", status_code=201)
def create_class(data: ClassIn, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    classroom = ClassRoom(
        teacher_id=teacher.id,
        name=data.name,
        department=data.department,
        semester=data.semester,
        section=data.section,
        radius_m=data.radius_m,
        latitude=data.latitude,
        longitude=data.longitude,
        invite_code=new_invite_code(db),
        invites_open=True,
    )
    db.add(classroom)
    db.commit()
    return class_out(db, classroom)


@router.get("/teacher/classes/{class_id}")
def class_detail(class_id: int, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    classroom = get_owned_class(db, teacher, class_id)
    subjects = db.query(Subject).filter(Subject.class_id == classroom.id).order_by(Subject.name).all()
    rows = (
        db.query(Enrolment, Student)
        .join(Student, Enrolment.student_id == Student.id)
        .filter(Enrolment.class_id == classroom.id)
        .order_by(Student.full_name)
        .all()
    )
    result = class_out(db, classroom)
    result["subjects"] = [subject_out(s) for s in subjects]
    result["students"] = [student_row(student, enrolment) for enrolment, student in rows]
    return result


@router.put("/teacher/classes/{class_id}")
def update_class(class_id: int, data: ClassIn, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    classroom = get_owned_class(db, teacher, class_id)
    classroom.name = data.name
    classroom.department = data.department
    classroom.semester = data.semester
    classroom.section = data.section
    classroom.radius_m = data.radius_m
    classroom.latitude = data.latitude
    classroom.longitude = data.longitude
    db.commit()
    return class_out(db, classroom)


@router.delete("/teacher/classes/{class_id}")
def delete_class(class_id: int, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    classroom = get_owned_class(db, teacher, class_id)
    if db.query(AttendanceSession.id).filter(AttendanceSession.class_id == classroom.id).first() is not None:
        raise HTTPException(status_code=409, detail="This class has attendance records and cannot be deleted.")
    db.query(TimetableEntry).filter(TimetableEntry.class_id == classroom.id).delete()
    db.query(Enrolment).filter(Enrolment.class_id == classroom.id).delete()
    db.query(Subject).filter(Subject.class_id == classroom.id).delete()
    db.delete(classroom)
    db.commit()
    return {"message": "Class deleted"}


@router.post("/teacher/classes/{class_id}/regenerate-code")
def regenerate_code(class_id: int, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    classroom = get_owned_class(db, teacher, class_id)
    classroom.invite_code = new_invite_code(db)
    db.commit()
    return class_out(db, classroom)


@router.post("/teacher/classes/{class_id}/invites")
def set_invites(class_id: int, data: InviteToggle, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    classroom = get_owned_class(db, teacher, class_id)
    classroom.invites_open = data.open
    db.commit()
    return class_out(db, classroom)


@router.post("/teacher/classes/{class_id}/subjects", status_code=201)
def add_subject(class_id: int, data: SubjectIn, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    classroom = get_owned_class(db, teacher, class_id)
    duplicate = db.query(Subject).filter(Subject.class_id == classroom.id, Subject.code == data.code).first()
    if duplicate:
        raise HTTPException(status_code=409, detail="This subject code already exists in this class")
    subject = Subject(class_id=classroom.id, name=data.name, code=data.code)
    db.add(subject)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="This subject code already exists in this class")
    return subject_out(subject)


@router.delete("/teacher/subjects/{subject_id}")
def delete_subject(subject_id: int, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    subject = db.get(Subject, subject_id)
    if subject is None:
        raise HTTPException(status_code=404, detail="Subject not found")
    get_owned_class(db, teacher, subject.class_id)
    if db.query(AttendanceSession.id).filter(AttendanceSession.subject_id == subject.id).first() is not None:
        raise HTTPException(status_code=409, detail="This subject has attendance records and cannot be deleted.")
    db.query(TimetableEntry).filter(TimetableEntry.subject_id == subject.id).delete()
    db.delete(subject)
    db.commit()
    return {"message": "Subject deleted"}


@router.get("/teacher/subjects")
def list_subjects(q: str = "", teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    query = (
        db.query(Subject, ClassRoom)
        .join(ClassRoom, Subject.class_id == ClassRoom.id)
        .filter(ClassRoom.teacher_id == teacher.id)
    )
    term = q.strip()
    if term:
        like = f"%{term}%"
        query = query.filter(or_(Subject.name.ilike(like), Subject.code.ilike(like), ClassRoom.name.ilike(like)))
    rows = query.order_by(ClassRoom.name, Subject.name).all()

    counts = dict(
        db.query(Enrolment.class_id, func.count(Enrolment.id))
        .join(ClassRoom, Enrolment.class_id == ClassRoom.id)
        .filter(ClassRoom.teacher_id == teacher.id)
        .group_by(Enrolment.class_id)
        .all()
    )
    return [
        {
            "id": subject.id,
            "name": subject.name,
            "code": subject.code,
            "class_id": classroom.id,
            "class_name": classroom.name,
            "student_count": counts.get(classroom.id, 0),
        }
        for subject, classroom in rows
    ]


@router.post("/teacher/classes/{class_id}/students", status_code=201)
def add_student(class_id: int, data: AddStudentRequest, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    classroom = get_owned_class(db, teacher, class_id)
    student = db.query(Student).filter(Student.usn == data.usn).first()
    if student is None:
        raise HTTPException(status_code=404, detail="No student is registered with this USN. Ask the student to register first.")
    existing = db.query(Enrolment).filter(Enrolment.class_id == classroom.id, Enrolment.student_id == student.id).first()
    if existing:
        raise HTTPException(status_code=409, detail="This student is already in the class")
    enrolment = Enrolment(class_id=classroom.id, student_id=student.id, source="teacher_added")
    db.add(enrolment)
    notify(db, "student", student.id, "Added to a class", f"{teacher.full_name} added you to {classroom.name}.")
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="This student is already in the class")
    return student_row(student, enrolment)


@router.delete("/teacher/classes/{class_id}/students/{student_id}")
def remove_student(class_id: int, student_id: int, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    classroom = get_owned_class(db, teacher, class_id)
    enrolment = db.query(Enrolment).filter(Enrolment.class_id == classroom.id, Enrolment.student_id == student_id).first()
    if enrolment is None:
        raise HTTPException(status_code=404, detail="This student is not in the class")
    db.delete(enrolment)
    db.commit()
    return {"message": "Student removed from the class"}


@router.get("/teacher/students")
def student_records(
    q: str = "",
    class_id: int | None = None,
    teacher: Teacher = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Enrolment, Student, ClassRoom)
        .join(Student, Enrolment.student_id == Student.id)
        .join(ClassRoom, Enrolment.class_id == ClassRoom.id)
        .filter(ClassRoom.teacher_id == teacher.id)
    )
    if class_id is not None:
        query = query.filter(ClassRoom.id == class_id)
    term = q.strip()
    if term:
        like = f"%{term}%"
        query = query.filter(or_(Student.full_name.ilike(like), Student.usn.ilike(like), Student.email.ilike(like)))
    rows = query.order_by(Student.full_name).limit(500).all()
    result = []
    for enrolment, student, classroom in rows:
        row = student_row(student, enrolment)
        row["class_id"] = classroom.id
        row["class_name"] = classroom.name
        result.append(row)
    return result


def student_class_out(db: Session, classroom: ClassRoom, enrolment: Enrolment) -> dict:
    teacher = db.get(Teacher, classroom.teacher_id)
    subjects = db.query(Subject).filter(Subject.class_id == classroom.id).order_by(Subject.name).all()
    return {
        "id": classroom.id,
        "name": classroom.name,
        "department": classroom.department,
        "semester": classroom.semester,
        "section": classroom.section,
        "teacher_name": teacher.full_name if teacher else "",
        "enrolled_at": enrolment.created_at.isoformat(),
        "subjects": [subject_out(s) for s in subjects],
    }


@router.get("/student/classes")
def my_classes(student: Student = Depends(require_student), db: Session = Depends(get_db)):
    rows = (
        db.query(Enrolment, ClassRoom)
        .join(ClassRoom, Enrolment.class_id == ClassRoom.id)
        .filter(Enrolment.student_id == student.id)
        .order_by(ClassRoom.name)
        .all()
    )
    return [student_class_out(db, classroom, enrolment) for enrolment, classroom in rows]


@router.post("/student/join", status_code=201)
def join_class(data: JoinRequest, student: Student = Depends(require_student), db: Session = Depends(get_db)):
    classroom = db.query(ClassRoom).filter(ClassRoom.invite_code == data.code).first()
    if classroom is None:
        raise HTTPException(status_code=404, detail="Invalid invite code. Check it with your teacher.")
    if not classroom.invites_open:
        raise HTTPException(status_code=403, detail="This class is not accepting new students right now.")
    existing = db.query(Enrolment).filter(Enrolment.class_id == classroom.id, Enrolment.student_id == student.id).first()
    if existing:
        raise HTTPException(status_code=409, detail="You are already in this class")
    enrolment = Enrolment(class_id=classroom.id, student_id=student.id, source="invite_code")
    db.add(enrolment)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="You are already in this class")
    return student_class_out(db, classroom, enrolment)
