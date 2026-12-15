from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import models
from app.config import CORS_ORIGINS
from app.database import Base, engine
from app.routers import attendance, auth, classes, corrections, dashboard, leave, notifications, records, timetable

Base.metadata.create_all(bind=engine)

app = FastAPI(title="QR-Attend API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError):
    messages = []
    for error in exc.errors():
        message = str(error.get("msg", "Invalid input")).removeprefix("Value error, ")
        location = [str(part) for part in error.get("loc", []) if part != "body"]
        messages.append(f"{location[-1]}: {message}" if location else message)
    return JSONResponse(
        status_code=422,
        content={"detail": messages[0] if messages else "Invalid input", "errors": messages},
    )


app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(classes.router)
app.include_router(attendance.router)
app.include_router(records.router)
app.include_router(corrections.router)
app.include_router(leave.router)
app.include_router(timetable.router)
app.include_router(notifications.router)


@app.get("/")
def home():
    return {"message": "QR-Attend backend is running"}


@app.get("/health")
def health():
    return {"status": "ok"}
