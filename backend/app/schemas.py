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
