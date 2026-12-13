import secrets
from datetime import timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import (
    FRONTEND_URL,
    LOCKOUT_MINUTES,
    MAX_FAILED_LOGINS,
    REQUIRE_EMAIL_VERIFICATION,
)
from app.database import get_db
from app.deps import get_current_account
from app.emailer import send_email
from app.models import EmailToken, LoginAttempt, Student, Teacher, utcnow
from app.schemas import (
    EmailRoleRequest,
    LoginRequest,
    ResetPasswordRequest,
    StudentRegister,
    TeacherRegister,
    TokenRequest,
)
from app.security import (
    create_access_token,
    hash_password,
    hash_token,
    new_random_token,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])

ACCOUNT_EXISTS = "An account with these details already exists. Please log in instead."


def user_out(role: str, user) -> dict:
    data = {
        "id": user.id,
        "role": role,
        "full_name": user.full_name,
        "email": user.email,
        "phone": user.phone,
        "department": user.department,
        "is_verified": user.is_verified,
        "created_at": user.created_at.isoformat(),
    }
    if role == "teacher":
        data["teacher_id"] = user.teacher_id
    else:
        data["usn"] = user.usn
        data["semester"] = user.semester
        data["section"] = user.section
    return data


def find_by_email(db: Session, role: str, email: str):
    model = Teacher if role == "teacher" else Student
    return db.query(model).filter(model.email == email.strip().lower()).first()


def email_in_use(db: Session, email: str) -> bool:
    return (
        db.query(Teacher).filter(Teacher.email == email).first() is not None
        or db.query(Student).filter(Student.email == email).first() is not None
    )


def issue_token(db: Session, role: str, user_id: int, purpose: str, hours: int) -> str:
    raw = new_random_token()
    db.add(
        EmailToken(
            role=role,
            user_id=user_id,
            purpose=purpose,
            token_hash=hash_token(raw),
            expires_at=utcnow() + timedelta(hours=hours),
        )
    )
    db.commit()
    return raw


def queue_verification_email(db: Session, background: BackgroundTasks, role: str, user) -> None:
    raw = issue_token(db, role, user.id, "verify", 48)
    link = f"{FRONTEND_URL}/verify-email?token={raw}"
    body = (
        f"Hello {user.full_name},\n\n"
        f"Welcome to QR-Attend. Please verify your email address by opening this link:\n{link}\n\n"
        "The link is valid for 48 hours."
    )
    background.add_task(send_email, user.email, "Verify your QR-Attend email", body)


def log_attempt(db: Session, request: Request, role: str, identifier: str, success: bool, reason: str = "") -> None:
    forwarded = request.headers.get("x-forwarded-for", "")
    ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "")
    db.add(LoginAttempt(role=role, identifier=identifier[:190], success=success, reason=reason, ip_address=ip[:64]))
    db.commit()


@router.post("/register/teacher", status_code=201)
def register_teacher(data: TeacherRegister, background: BackgroundTasks, db: Session = Depends(get_db)):
    if db.query(Teacher).filter(Teacher.teacher_id == data.teacher_id).first():
        raise HTTPException(status_code=409, detail="This Teacher ID is already registered. Please log in instead.")
    if email_in_use(db, data.email):
        raise HTTPException(status_code=409, detail="This email address is already registered. Please log in instead.")
    teacher = Teacher(
        full_name=data.full_name,
        teacher_id=data.teacher_id,
        email=data.email,
        phone=data.phone,
        department=data.department,
        password_hash=hash_password(data.password),
        is_verified=False,
    )
    db.add(teacher)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail=ACCOUNT_EXISTS)
    queue_verification_email(db, background, "teacher", teacher)
    return {"message": "Registration successful. Please log in.", "verification_required": REQUIRE_EMAIL_VERIFICATION}


@router.post("/register/student", status_code=201)
def register_student(data: StudentRegister, background: BackgroundTasks, db: Session = Depends(get_db)):
    if db.query(Student).filter(Student.usn == data.usn).first():
        raise HTTPException(status_code=409, detail="This USN / Student ID is already registered. Please log in instead.")
    if email_in_use(db, data.email):
        raise HTTPException(status_code=409, detail="This email address is already registered. Please log in instead.")
    student = Student(
        full_name=data.full_name,
        usn=data.usn,
        email=data.email,
        phone=data.phone,
        department=data.department,
        semester=data.semester,
        section=data.section,
        password_hash=hash_password(data.password),
        is_verified=False,
    )
    db.add(student)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail=ACCOUNT_EXISTS)
    queue_verification_email(db, background, "student", student)
    return {"message": "Registration successful. Please log in.", "verification_required": REQUIRE_EMAIL_VERIFICATION}


@router.post("/login")
def login(data: LoginRequest, request: Request, db: Session = Depends(get_db)):
    identifier = data.identifier.strip()
    if not identifier or not data.password:
        raise HTTPException(status_code=422, detail="Enter your ID or email and your password")
    key = identifier.lower() if "@" in identifier else identifier.upper()

    window_start = utcnow() - timedelta(minutes=LOCKOUT_MINUTES)
    recent_failures = (
        db.query(LoginAttempt)
        .filter(
            LoginAttempt.role == data.role,
            LoginAttempt.identifier == key,
            LoginAttempt.success == False,  # noqa: E712
            LoginAttempt.created_at >= window_start,
        )
        .count()
    )
    if recent_failures >= MAX_FAILED_LOGINS:
        log_attempt(db, request, data.role, key, False, "locked")
        raise HTTPException(
            status_code=429,
            detail=f"Too many failed attempts. Try again after {LOCKOUT_MINUTES} minutes or reset your password.",
        )

    if data.role == "teacher":
        column = Teacher.email if "@" in key else Teacher.teacher_id
        user = db.query(Teacher).filter(column == key).first()
    else:
        column = Student.email if "@" in key else Student.usn
        user = db.query(Student).filter(column == key).first()

    if user is None or not verify_password(data.password, user.password_hash):
        log_attempt(db, request, data.role, key, False, "bad_credentials")
        raise HTTPException(status_code=401, detail="Incorrect ID/email or password")

    if REQUIRE_EMAIL_VERIFICATION and not user.is_verified:
        log_attempt(db, request, data.role, key, False, "unverified")
        raise HTTPException(status_code=403, detail="Please verify your email address first. Check your inbox for the link.")

    if data.role == "student":
        session_id = secrets.token_hex(16)
        user.active_session = session_id
        db.commit()
    else:
        session_id = "teacher"

    log_attempt(db, request, data.role, key, True, "ok")
    token = create_access_token(user.id, data.role, session_id, data.remember)
    return {"access_token": token, "token_type": "bearer", "role": data.role, "user": user_out(data.role, user)}


@router.post("/logout")
def logout(account=Depends(get_current_account), db: Session = Depends(get_db)):
    role, user = account
    if role == "student":
        user.active_session = None
        db.commit()
    return {"message": "Logged out"}


@router.get("/me")
def me(account=Depends(get_current_account)):
    role, user = account
    return user_out(role, user)


@router.post("/verify-email")
def verify_email(data: TokenRequest, db: Session = Depends(get_db)):
    record = (
        db.query(EmailToken)
        .filter(EmailToken.token_hash == hash_token(data.token), EmailToken.purpose == "verify")
        .first()
    )
    if record is None or record.used or record.expires_at < utcnow():
        raise HTTPException(status_code=400, detail="This verification link is invalid or has expired")
    model = Teacher if record.role == "teacher" else Student
    user = db.get(model, record.user_id)
    if user is None:
        raise HTTPException(status_code=400, detail="This verification link is invalid or has expired")
    user.is_verified = True
    record.used = True
    db.commit()
    return {"message": "Email verified. You can now log in."}


@router.post("/resend-verification")
def resend_verification(data: EmailRoleRequest, background: BackgroundTasks, db: Session = Depends(get_db)):
    user = find_by_email(db, data.role, data.email)
    if user is not None and not user.is_verified:
        queue_verification_email(db, background, data.role, user)
    return {"message": "If that account exists and is not verified, a new link has been sent."}


@router.post("/forgot-password")
def forgot_password(data: EmailRoleRequest, background: BackgroundTasks, db: Session = Depends(get_db)):
    user = find_by_email(db, data.role, data.email)
    if user is not None:
        raw = issue_token(db, data.role, user.id, "reset", 1)
        link = f"{FRONTEND_URL}/reset-password?token={raw}"
        body = (
            f"Hello {user.full_name},\n\n"
            f"Reset your QR-Attend password by opening this link:\n{link}\n\n"
            "The link is valid for 1 hour. If you did not ask for this, ignore this email."
        )
        background.add_task(send_email, user.email, "Reset your QR-Attend password", body)
    return {"message": "If that account exists, a password reset link has been sent to its email address."}


@router.post("/reset-password")
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)):
    record = (
        db.query(EmailToken)
        .filter(EmailToken.token_hash == hash_token(data.token), EmailToken.purpose == "reset")
        .first()
    )
    if record is None or record.used or record.expires_at < utcnow():
        raise HTTPException(status_code=400, detail="This reset link is invalid or has expired")
    model = Teacher if record.role == "teacher" else Student
    user = db.get(model, record.user_id)
    if user is None:
        raise HTTPException(status_code=400, detail="This reset link is invalid or has expired")
    user.password_hash = hash_password(data.password)
    user.is_verified = True
    if record.role == "student":
        user.active_session = None
    record.used = True
    db.commit()
    return {"message": "Password changed. You can now log in."}
