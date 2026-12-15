import re
from typing import Literal

from pydantic import BaseModel, field_validator, model_validator

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_RE = re.compile(r"^\+?[0-9]{10,13}$")

Role = Literal["teacher", "student"]


def clean_text(value: str, label: str, max_len: int = 120) -> str:
    value = (value or "").strip()
    if not value:
        raise ValueError(f"{label} is required")
    if len(value) > max_len:
        raise ValueError(f"{label} is too long")
    return value


def check_password(value: str) -> str:
    if len(value) < 8:
        raise ValueError("Password must be at least 8 characters")
    if len(value.encode("utf-8")) > 72:
        raise ValueError("Password is too long (maximum 72 bytes)")
    if not re.search(r"[A-Za-z]", value) or not re.search(r"[0-9]", value):
        raise ValueError("Password must contain at least one letter and one number")
    return value


class RegisterBase(BaseModel):
    full_name: str
    email: str
    phone: str
    department: str
    password: str
    confirm_password: str

    @field_validator("full_name")
    @classmethod
    def v_name(cls, v):
        return clean_text(v, "Full name")

    @field_validator("department")
    @classmethod
    def v_department(cls, v):
        return clean_text(v, "Department", 80)

    @field_validator("email")
    @classmethod
    def v_email(cls, v):
        v = (v or "").strip().lower()
        if not EMAIL_RE.match(v) or len(v) > 190:
            raise ValueError("Enter a valid email address")
        return v

    @field_validator("phone")
    @classmethod
    def v_phone(cls, v):
        v = re.sub(r"[\s\-]", "", v or "")
        if not PHONE_RE.match(v):
            raise ValueError("Enter a valid phone number (10 to 13 digits)")
        return v

    @field_validator("password")
    @classmethod
    def v_password(cls, v):
        return check_password(v)

    @model_validator(mode="after")
    def passwords_match(self):
        if self.password != self.confirm_password:
            raise ValueError("Password and confirm password do not match")
        return self


class TeacherRegister(RegisterBase):
    teacher_id: str

    @field_validator("teacher_id")
    @classmethod
    def v_teacher_id(cls, v):
        return clean_text(v, "Teacher ID", 40).upper()


class StudentRegister(RegisterBase):
    usn: str
    semester: int
    section: str

    @field_validator("usn")
    @classmethod
    def v_usn(cls, v):
        return clean_text(v, "USN / Student ID", 40).upper()

    @field_validator("semester")
    @classmethod
    def v_semester(cls, v):
        if v < 1 or v > 8:
            raise ValueError("Semester must be between 1 and 8")
        return v

    @field_validator("section")
    @classmethod
    def v_section(cls, v):
        return clean_text(v, "Section", 10).upper()


class LoginRequest(BaseModel):
    role: Role
    identifier: str
    password: str
    remember: bool = False


class TokenRequest(BaseModel):
    token: str


class EmailRoleRequest(BaseModel):
    role: Role
    email: str


class ResetPasswordRequest(BaseModel):
    token: str
    password: str
    confirm_password: str

    @field_validator("password")
    @classmethod
    def v_password(cls, v):
        return check_password(v)

    @model_validator(mode="after")
    def passwords_match(self):
        if self.password != self.confirm_password:
            raise ValueError("Password and confirm password do not match")
        return self


class ClassIn(BaseModel):
    name: str
    department: str
    semester: int
    section: str
    radius_m: int = 100
    latitude: float | None = None
    longitude: float | None = None

    @field_validator("name")
    @classmethod
    def v_name(cls, v):
        return clean_text(v, "Class name", 100)

    @field_validator("department")
    @classmethod
    def v_department(cls, v):
        return clean_text(v, "Department", 80)

    @field_validator("semester")
    @classmethod
    def v_semester(cls, v):
        if v < 1 or v > 8:
            raise ValueError("Semester must be between 1 and 8")
        return v

    @field_validator("section")
    @classmethod
    def v_section(cls, v):
        return clean_text(v, "Section", 10).upper()

    @field_validator("radius_m")
    @classmethod
    def v_radius(cls, v):
        if v < 20 or v > 1000:
            raise ValueError("Location radius must be between 20 and 1000 metres")
        return v

    @field_validator("latitude")
    @classmethod
    def v_latitude(cls, v):
        if v is not None and (v < -90 or v > 90):
            raise ValueError("Latitude must be between -90 and 90")
        return v

    @field_validator("longitude")
    @classmethod
    def v_longitude(cls, v):
        if v is not None and (v < -180 or v > 180):
            raise ValueError("Longitude must be between -180 and 180")
        return v

    @model_validator(mode="after")
    def location_pair(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Enter both latitude and longitude, or leave both empty")
        return self


class SubjectIn(BaseModel):
    name: str
    code: str

    @field_validator("name")
    @classmethod
    def v_name(cls, v):
        return clean_text(v, "Subject name", 100)

    @field_validator("code")
    @classmethod
    def v_code(cls, v):
        return clean_text(v, "Subject code", 20).upper()


class AddStudentRequest(BaseModel):
    usn: str

    @field_validator("usn")
    @classmethod
    def v_usn(cls, v):
        return clean_text(v, "USN / Student ID", 40).upper()


class InviteToggle(BaseModel):
    open: bool


class JoinRequest(BaseModel):
    code: str

    @field_validator("code")
    @classmethod
    def v_code(cls, v):
        return clean_text((v or "").replace(" ", ""), "Invite code", 20).upper()


class SessionCreate(BaseModel):
    class_id: int
    subject_id: int
    method: Literal["qr", "session_id", "manual"]
    duration_minutes: int = 15
    require_gps: bool = True

    @field_validator("duration_minutes")
    @classmethod
    def v_duration(cls, v):
        if v < 5 or v > 180:
            raise ValueError("Duration must be between 5 and 180 minutes")
        return v


class MarkRequest(BaseModel):
    method: Literal["qr", "session_id"]
    session_code: str
    token: str | None = None
    device_id: str
    latitude: float | None = None
    longitude: float | None = None
    accuracy: float | None = None
    gps_unavailable: bool = False

    @field_validator("session_code")
    @classmethod
    def v_code(cls, v):
        return clean_text((v or "").replace(" ", ""), "Session ID", 20).upper()

    @field_validator("device_id")
    @classmethod
    def v_device(cls, v):
        v = (v or "").strip()
        if len(v) < 16 or len(v) > 128:
            raise ValueError("Invalid device identifier. Refresh the page and try again")
        return v


class RecordUpdate(BaseModel):
    status: Literal["present", "late", "absent", "od", "leave"]


class ManualMark(BaseModel):
    student_id: int
    status: Literal["present", "late", "absent"]


class ManualSave(BaseModel):
    marks: list[ManualMark]


TIME_RE = re.compile(r"^([01][0-9]|2[0-3]):[0-5][0-9]$")


class CorrectionCreate(BaseModel):
    session_id: int
    reason: str

    @field_validator("reason")
    @classmethod
    def v_reason(cls, v):
        v = (v or "").strip()
        if len(v) < 5:
            raise ValueError("Explain the problem in at least 5 characters")
        if len(v) > 500:
            raise ValueError("Reason is too long (maximum 500 characters)")
        return v


class CorrectionResolve(BaseModel):
    action: Literal["approve", "reject"]
    note: str = ""

    @field_validator("note")
    @classmethod
    def v_note(cls, v):
        v = (v or "").strip()
        if len(v) > 300:
            raise ValueError("Note is too long (maximum 300 characters)")
        return v


class TimetableIn(BaseModel):
    class_id: int
    subject_id: int
    day_of_week: int
    start_time: str
    end_time: str
    room: str = ""

    @field_validator("day_of_week")
    @classmethod
    def v_day(cls, v):
        if v < 0 or v > 6:
            raise ValueError("Day must be between 0 (Monday) and 6 (Sunday)")
        return v

    @field_validator("start_time", "end_time")
    @classmethod
    def v_time(cls, v):
        v = (v or "").strip()
        if not TIME_RE.match(v):
            raise ValueError("Time must look like 09:30")
        return v

    @field_validator("room")
    @classmethod
    def v_room(cls, v):
        v = (v or "").strip()
        if len(v) > 40:
            raise ValueError("Room is too long")
        return v

    @model_validator(mode="after")
    def order(self):
        if self.start_time >= self.end_time:
            raise ValueError("End time must be after start time")
        return self


class LeaveCreate(BaseModel):
    class_ids: list[int]
    leave_type: Literal["personal", "medical", "od"]
    start_date: str
    end_date: str
    reason: str

    @field_validator("class_ids")
    @classmethod
    def v_classes(cls, v):
        v = list(dict.fromkeys(v))
        if not v:
            raise ValueError("Select at least one class")
        if len(v) > 20:
            raise ValueError("Too many classes selected")
        return v

    @field_validator("reason")
    @classmethod
    def v_reason(cls, v):
        v = (v or "").strip()
        if len(v) < 5:
            raise ValueError("Explain the reason in at least 5 characters")
        if len(v) > 500:
            raise ValueError("Reason is too long (maximum 500 characters)")
        return v

    @model_validator(mode="after")
    def check_dates(self):
        from datetime import datetime, timedelta, timezone

        try:
            start = datetime.strptime(self.start_date, "%Y-%m-%d")
            end = datetime.strptime(self.end_date, "%Y-%m-%d")
        except ValueError:
            raise ValueError("Dates must look like 2026-12-31")
        today = datetime.now(timezone.utc).replace(tzinfo=None, hour=0, minute=0, second=0, microsecond=0)
        if end < start:
            raise ValueError("The end date cannot be before the start date")
        if (end - start).days > 30:
            raise ValueError("A leave request can cover at most 31 days")
        if start < today - timedelta(days=30):
            raise ValueError("Leave can only be requested for the last 30 days or later")
        if end > today + timedelta(days=90):
            raise ValueError("Leave can only be requested up to 90 days ahead")
        return self
