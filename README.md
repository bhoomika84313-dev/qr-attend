# QR-Attend - Part 4 + leave requests and CSV sheets

Smart Attendance Management System. Part 1: landing page, registration, login, password reset,
email verification, dashboards. Part 2: classes, subjects, enrolment. Part 3: attendance sessions. Part 4: history, reports, alerts, corrections, notifications, timetable.

## Part 1 (tested by you locally)
- Teacher and student registration with duplicate checks (Teacher ID / USN / email)
- Password hashing (bcrypt), login with JWT, role protection, logout
- One active login per student account (a new login logs out the old one)
- Login attempt logging and a 15 minute lockout after 5 failed attempts
- Forgot password and reset, email verification links
- Landing page, both dashboards, profile page, attendance shortage calculator
- Responsive layout

## Leave requests and CSV sheets (written, NOT yet run by me)
- Student: Leave Requests (Personal, Medical, On duty OD), dates, reason, choose which classes; can cancel while pending
- Teacher: Leave Requests (approve or reject with a note)
- Approved OD counts as attended. Approved personal or medical leave is left out of the percentage (neither attended nor absent)
- Approval updates absences already recorded on those dates; sessions that end later follow the same rule
- Teacher: export a session sheet (CSV) from the session page, and a class attendance sheet (CSV, one row per student, one column per finished session) from Reports
- Teachers can also set a student to OD or Leave by hand on the session page

## Part 4 (written, NOT yet run by me)
- Student: Attendance History (filters), Subject-Wise Attendance (classes to attend or can miss), Attendance Calendar, Timetable, Reports (CSV and PDF), Correction Requests, Notifications
- Teacher: Attendance History, Reports (CSV and PDF per class and subject), Low Attendance Alerts (adjustable limit), Correction Requests (approve marks the student present), Timetable, Notifications
- Notifications are created when: a student needs review, a correction is sent or answered, a student is added to a class, a student drops below 75 percent after an absence
- A class or subject that has attendance records can no longer be deleted
- PDF and CSV files are created in the browser

## Part 3 (tested by you)
- Teacher: Create Attendance Session, Choose Attendance Method (Dynamic QR or Session ID), start, pause, resume, add 5 minutes, end
- QR changes every 5 seconds; each code stays valid for 25 seconds to allow for scanning (change with QR_REFRESH_SECONDS and QR_GRACE_SECONDS)
- Session ID and QR both expire at the session end time; students cannot use the method you did not choose
- Students scan with the phone camera or type the Session ID; duplicates are refused
- GPS check against the class location. Unclear or far readings go to the teacher as Needs review (Approve or Reject)
- Device registration: the first phone a student uses is registered; another phone is refused until a device change is confirmed by email
- Manual attendance (Present, Late, Absent) saves to the same database
- Live monitoring (the page refreshes every 3 seconds)
- Dashboards and Student Records show real attendance numbers
- Audit log table records session, device and attendance events

## Part 2 (written, you tested it)
- Teachers create, edit and delete classes (optional classroom location and radius)
- Teachers add subjects to a class
- Teachers add students by USN, or share the class invite code
- Teachers can regenerate the code, close or open joining, and remove students
- Students join a class with the invite code and see their classes, teacher and subjects
- My Subjects and Student Records pages with search and class filter
- Dashboards show real counts from the database

## Not built yet
- Nothing from the original plan. Still to do: real phone testing over https and deployment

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

## Test checklist for Part 4
1. Student: Attendance History, Subject-Wise, Calendar. Numbers match the sessions you took.
2. Student: in History, click Request correction on an absent row and send a reason.
3. Teacher: Correction Requests, Approve. The student's History changes to Present.
4. Student: Notifications shows the answer. The menu badge count drops after reading.
5. Teacher: Low Attendance Alerts, change the limit to 100 to list everyone below 100 percent.
6. Teacher: Reports, pick a class, Create report, download the CSV and the PDF.
7. Student: Reports, Create report, download both files.
8. Teacher: Timetable, add a slot. Student: Timetable shows it.

## Phone testing needs https
Browsers only allow camera and location on https pages (or localhost on the same computer).
http://192.168.x.x from a phone will NOT work. Test on a phone after deploying, or use a tunnel such as ngrok.
On your laptop, the Session ID flow works on localhost (the laptop location is rough, so expect "Needs review" unless GPS is off).

## Test checklist for Part 3
1. Teacher: set the class location (Use my current location) or leave it empty.
2. Teacher: Create Attendance Session, pick class and subject, Continue, choose Session ID, Start.
3. Student (another browser or private window): Mark Attendance, Enter Session ID, submit. Allow location.
4. Teacher: the student appears in the list. End the session. Others become absent.
5. Repeat with Dynamic QR. The QR image changes every 5 seconds.
6. Student submits the same session twice: the second is refused.
7. Student uses the Session ID on a QR session: refused with a clear message.
8. Teacher: Manual Attendance, mark Present, Late, Absent, Save.
9. Student dashboard shows percentages. Teacher dashboard shows recent sessions.

## Test checklist for Part 2
1. Teacher: My Classes, Create class, fill the form, save. The class card appears.
2. Open Manage class. Add two subjects. Adding the same code twice should be refused.
3. Register a student (or use your existing one). In the class, Add student by USN.
4. Student: log in, open My Classes. The class and its subjects appear.
5. Teacher: create another class, copy its invite code. Student: My Classes, Join a class, enter the code.
6. Teacher: Close joining, then try the code again as student. It should be refused.
7. Teacher: Student Records and My Subjects. Try the search box and class filter.
8. Teacher: Remove a student. Student refreshes: the class is gone.
9. Both dashboards show the new numbers.

## Test checklist for Part 1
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
