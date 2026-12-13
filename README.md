# QR-Attend - Part 1

Smart Attendance Management System. This part contains the landing page, registration, login,
password reset, email verification and the Teacher and Student dashboards.

## What works in Part 1 (written, but NOT yet run by me)
- Teacher and student registration with duplicate checks (Teacher ID / USN / email)
- Password hashing (bcrypt), login with JWT, role protection, logout
- One active login per student account (a new login logs out the old one)
- Login attempt logging and a 15 minute lockout after 5 failed attempts
- Forgot password and reset, email verification links
- Landing page, both dashboards, profile page, attendance shortage calculator
- Responsive layout

## Not built yet
- Classes, subjects, enrolment (Part 2)
- QR, Session ID, GPS, device registration, manual attendance, live monitoring (Part 3)
- History, reports, alerts, corrections, timetable, notifications (Part 4)
- Dashboard numbers are zero until those parts exist

## Run locally (Windows PowerShell, VS Code)

Backend, in terminal 1:

    cd backend
    python -m venv venv
    .\venv\Scripts\Activate.ps1
    pip install -r requirements.txt
    uvicorn main:app --reload

Open http://localhost:8000 - you should see {"message":"QR-Attend backend is running"}.
API docs: http://localhost:8000/docs

Frontend, in terminal 2:

    cd frontend
    npm install
    npm run dev

Open http://localhost:5173

Locally, emails (verification and password reset) are printed in the backend terminal.
Copy the link from there.

## Test checklist
1. Register a teacher, then log in as that teacher.
2. Register a student, then log in.
3. Try registering the same email again: you should get an "already registered" message.
4. As student, open http://localhost:5173/teacher : you should be sent back to the student dashboard.
5. Forgot password: copy the reset link from the backend terminal.
6. Refresh the page while logged in: you should stay logged in.

## Deploy

1. Push this folder to GitHub.
2. Backend and database on Render: New, Blueprint, pick the repo (it reads render.yaml).
   When asked, leave FRONTEND_URL and CORS_ORIGINS empty for now.
3. Frontend on Vercel: New Project, pick the repo, set Root Directory to frontend,
   add environment variable VITE_API_URL = your Render API URL (https://...onrender.com).
4. Back on Render, set FRONTEND_URL and CORS_ORIGINS to your Vercel URL (no trailing slash), then redeploy.
5. Open the Vercel URL and run the test checklist.

Email in production: Render's free plan may block SMTP. Use an email API such as Resend:
set RESEND_API_KEY and EMAIL_FROM. Until email works, keep REQUIRE_EMAIL_VERIFICATION=false,
otherwise nobody can log in. Password reset also needs working email.
Free Render services sleep when idle and free databases can expire; check Render's current free-tier terms.
