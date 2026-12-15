import os
from dotenv import load_dotenv

load_dotenv()

ENVIRONMENT = os.getenv("ENVIRONMENT", "development").lower()
IS_PRODUCTION = ENVIRONMENT == "production"

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./qrattend.db")
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg://", 1)
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)

SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-secret-change-me")
if IS_PRODUCTION and SECRET_KEY == "dev-only-secret-change-me":
    raise RuntimeError("Set a strong SECRET_KEY environment variable in production.")

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")
CORS_ORIGINS = [o.strip().rstrip("/") for o in os.getenv("CORS_ORIGINS", FRONTEND_URL).split(",") if o.strip()]

REQUIRE_EMAIL_VERIFICATION = os.getenv("REQUIRE_EMAIL_VERIFICATION", "false").lower() == "true"

EMAIL_FROM = os.getenv("EMAIL_FROM", "QR-Attend <no-reply@example.com>")
RESEND_API_KEY = os.getenv("RESEND_API_KEY", "")
BREVO_API_KEY = os.getenv("BREVO_API_KEY", "")
SMTP_HOST = os.getenv("SMTP_HOST", "")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")

TOKEN_HOURS_SHORT = 12
TOKEN_DAYS_REMEMBER = 30
MAX_FAILED_LOGINS = 5
LOCKOUT_MINUTES = 15

QR_REFRESH_SECONDS = int(os.getenv("QR_REFRESH_SECONDS", "5"))
QR_GRACE_SECONDS = int(os.getenv("QR_GRACE_SECONDS", "20"))
GPS_ACCURACY_LIMIT_M = int(os.getenv("GPS_ACCURACY_LIMIT_M", "100"))
LOW_ATTENDANCE_PERCENT = 75
