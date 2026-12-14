from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_student, require_teacher
from app.models import ClassRoom, Enrolment, Student, Subject, Teacher, TimetableEntry
from app.schemas import TimetableIn

router = APIRouter(prefix="/api", tags=["timetable"])


def entry_out(entry: TimetableEntry, classroom: ClassRoom, subject: Subject, teacher_name: str = "") -> dict:
    return {
        "id": entry.id,
        "class_id": classroom.id,
        "class_name": classroom.name,
        "subject_id": subject.id,
        "subject_name": subject.name,
        "day_of_week": entry.day_of_week,
        "start_time": entry.start_time,
        "end_time": entry.end_time,
        "room": entry.room,
        "teacher_name": teacher_name,
    }


@router.get("/teacher/timetable")
def teacher_timetable(teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    rows = (
        db.query(TimetableEntry, ClassRoom, Subject)
        .join(ClassRoom, TimetableEntry.class_id == ClassRoom.id)
        .join(Subject, TimetableEntry.subject_id == Subject.id)
        .filter(ClassRoom.teacher_id == teacher.id)
        .order_by(TimetableEntry.day_of_week, TimetableEntry.start_time)
        .all()
    )
    return [entry_out(e, c, s) for e, c, s in rows]


@router.post("/teacher/timetable", status_code=201)
def add_entry(data: TimetableIn, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    classroom = db.get(ClassRoom, data.class_id)
    if classroom is None or classroom.teacher_id != teacher.id:
        raise HTTPException(status_code=404, detail="Class not found")
    subject = db.get(Subject, data.subject_id)
    if subject is None or subject.class_id != classroom.id:
        raise HTTPException(status_code=400, detail="Choose a subject that belongs to this class")
    clash = (
        db.query(TimetableEntry)
        .join(ClassRoom, TimetableEntry.class_id == ClassRoom.id)
        .filter(
            ClassRoom.teacher_id == teacher.id,
            TimetableEntry.day_of_week == data.day_of_week,
            TimetableEntry.start_time < data.end_time,
            TimetableEntry.end_time > data.start_time,
        )
        .first()
    )
    if clash is not None:
        raise HTTPException(status_code=409, detail="You already have a class at this time on that day.")
    entry = TimetableEntry(
        class_id=classroom.id,
        subject_id=subject.id,
        day_of_week=data.day_of_week,
        start_time=data.start_time,
        end_time=data.end_time,
        room=data.room,
    )
    db.add(entry)
    db.commit()
    return entry_out(entry, classroom, subject)


@router.delete("/teacher/timetable/{entry_id}")
def delete_entry(entry_id: int, teacher: Teacher = Depends(require_teacher), db: Session = Depends(get_db)):
    entry = db.get(TimetableEntry, entry_id)
    classroom = db.get(ClassRoom, entry.class_id) if entry else None
    if entry is None or classroom is None or classroom.teacher_id != teacher.id:
        raise HTTPException(status_code=404, detail="Timetable entry not found")
    db.delete(entry)
    db.commit()
    return {"message": "Entry deleted"}


@router.get("/student/timetable")
def student_timetable(student: Student = Depends(require_student), db: Session = Depends(get_db)):
    rows = (
        db.query(TimetableEntry, ClassRoom, Subject, Teacher)
        .select_from(TimetableEntry)
        .join(ClassRoom, TimetableEntry.class_id == ClassRoom.id)
        .join(Subject, TimetableEntry.subject_id == Subject.id)
        .join(Teacher, ClassRoom.teacher_id == Teacher.id)
        .join(Enrolment, Enrolment.class_id == ClassRoom.id)
        .filter(Enrolment.student_id == student.id)
        .order_by(TimetableEntry.day_of_week, TimetableEntry.start_time)
        .all()
    )
    return [entry_out(e, c, s, t.full_name) for e, c, s, t in rows]
