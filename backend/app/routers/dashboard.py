from fastapi import APIRouter, Depends

from app.deps import require_student, require_teacher
from app.models import Student, Teacher

router = APIRouter(prefix="/api", tags=["dashboard"])


@router.get("/teacher/dashboard")
def teacher_dashboard(teacher: Teacher = Depends(require_teacher)):
    return {
        "total_classes": 0,
        "total_students": 0,
        "total_subjects": 0,
        "sessions_conducted": 0,
        "todays_attendance": 0,
        "average_attendance": None,
        "recent_sessions": [],
        "low_attendance_alerts": [],
    }


@router.get("/student/dashboard")
def student_dashboard(student: Student = Depends(require_student)):
    return {
        "overall_percentage": None,
        "total_classes": 0,
        "classes_attended": 0,
        "classes_missed": 0,
        "todays_status": None,
        "subjects": [],
        "recent_activity": [],
        "warnings": [],
    }
