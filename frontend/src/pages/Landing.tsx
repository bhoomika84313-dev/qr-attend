import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

const features = [
  ["Dynamic QR Attendance", "A QR code that refreshes every 30 seconds, so a screenshot shared later does not work."],
  ["GPS-Based Verification", "Check that students are inside the classroom radius. Unclear readings go to the teacher for review."],
  ["Unique Session ID", "Every session gets its own random ID. Teachers can share it when scanning is not practical."],
  ["Device Registration", "Each student account is tied to a registered device, with a verified process to change it."],
  ["Manual Attendance", "Teachers can mark Present, Absent or Late. Manual and QR records share one database."],
  ["Live Attendance Monitoring", "Watch students check in as it happens and pause, resume or end the session."],
  ["Attendance Reports", "Subject-wise percentages, history and downloadable PDF and CSV reports."],
  ["Proxy Attendance Detection", "Duplicate entries, shared devices and suspicious readings are flagged for review."],
];

const steps = [
  ["Register once", "Teachers and students create an account a single time."],
  ["Set up the class", "Teachers add classes and subjects, then enrol students."],
  ["Start a session", "The teacher picks QR code or Session ID and starts attendance."],
  ["Students check in", "Students scan or enter the ID. Location and device are verified."],
  ["Review and report", "Attendance appears in both dashboards and in reports."],
];

const teacherPoints = [
  "Manage classes, subjects and enrolment",
  "Choose QR code or Session ID for each session",
  "Monitor attendance live and end the session when ready",
  "Mark manual attendance and handle correction requests",
  "See low attendance alerts and reports",
];

const studentPoints = [
  "Mark attendance from your phone in seconds",
  "See overall and subject-wise attendance",
  "Check how many classes you can miss or must attend",
  "Raise correction requests when GPS fails",
  "Get warnings before attendance runs low",
];

function seededCells(seed: number): boolean[][] {
  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const size = 21;
  const grid: boolean[][] = [];
  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) row.push(rand() > 0.52);
    grid.push(row);
  }
  return grid;
}

function inFinder(r: number, c: number): boolean {
  const size = 21;
  const zones = [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ];
  return zones.some(([zr, zc]) => r >= zr && r < zr + 7 && c >= zc && c < zc + 7);
}

function finderFilled(r: number, c: number): boolean {
  const size = 21;
  const zones = [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ];
  for (const [zr, zc] of zones) {
    if (r >= zr && r < zr + 7 && c >= zc && c < zc + 7) {
      const lr = r - zr;
      const lc = c - zc;
      const edge = lr === 0 || lr === 6 || lc === 0 || lc === 6;
      const core = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
      return edge || core;
    }
  }
  return false;
}

function HeroQr() {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const seconds = 30 - (tick % 30);
  const cycle = Math.floor(tick / 30) + 1;

  const cells = useMemo(() => seededCells(cycle), [cycle]);
  const size = 21;
  const cell = 10;

  return (
    <figure className="hero-qr" aria-label="Illustration of a QR code that refreshes every 30 seconds">
      <div className="hero-qr-card">
        <svg viewBox={`0 0 ${size * cell} ${size * cell}`} width="100%" role="img" aria-hidden="true">
          {cells.map((row, r) =>
            row.map((on, c) => {
              const fill = inFinder(r, c) ? finderFilled(r, c) : on;
              return fill ? <rect key={`${r}-${c}`} x={c * cell} y={r * cell} width={cell} height={cell} fill="#40464D" /> : null;
            })
          )}
        </svg>
      </div>
      <div className="hero-qr-timer">
        <div className="timer-bar">
          <span style={{ width: `${(seconds / 30) * 100}%` }} />
        </div>
        <span>New code in {seconds}s</span>
      </div>
      <figcaption>Illustration only. Real codes are generated when a teacher starts a session.</figcaption>
    </figure>
  );
}

export default function Landing() {
  return (
    <div>
      <section className="hero" id="home">
        <div className="container hero-grid">
          <div>
            <h1>Attendance that takes seconds and can be trusted.</h1>
            <p className="lead">
              QR-Attend lets teachers start a session with a refreshing QR code or a one-time Session ID. Students check
              in from their phones, and location and device checks keep entries honest.
            </p>
            <div className="action-row">
              <Link className="btn btn-accent btn-lg" to="/register">Get Started</Link>
              <Link className="btn btn-light btn-lg" to="/login">Login</Link>
            </div>
            <p className="hero-note">Software only. No scanners or special hardware.</p>
          </div>
          <HeroQr />
        </div>
      </section>

      <section className="section" id="about">
        <div className="container narrow">
          <h2>About QR-Attend</h2>
          <p>
            Roll calls take time and paper registers get lost. QR-Attend replaces them with one shared record that
            teachers and students both see. A teacher marks attendance once, and the student's dashboard updates from
            the same database.
          </p>
        </div>
      </section>

      <section className="section alt" id="features">
        <div className="container">
          <h2>Features</h2>
          <div className="notice notice-info feature-note">
            Registration, login and dashboards are available now. The attendance features below are being released in stages.
          </div>
          <div className="features-grid">
            {features.map(([title, text]) => (
              <article className="card feature" key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="how">
        <div className="container">
          <h2>How it works</h2>
          <ol className="steps">
            {steps.map(([title, text], i) => (
              <li key={title}>
                <span className="step-num">{i + 1}</span>
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section alt" id="roles">
        <div className="container two-col">
          <div className="card">
            <h2>For teachers</h2>
            <ul className="tick-list">
              {teacherPoints.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <Link className="btn btn-primary" to="/register?role=teacher">Register as Teacher</Link>
          </div>
          <div className="card">
            <h2>For students</h2>
            <ul className="tick-list">
              {studentPoints.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <Link className="btn btn-primary" to="/register?role=student">Register as Student</Link>
          </div>
        </div>
      </section>

      <section className="section cta">
        <div className="container center-text">
          <h2>Ready to try QR-Attend?</h2>
          <p>Create your account once, then log in any time.</p>
          <div className="action-row center-row">
            <Link className="btn btn-accent btn-lg" to="/register">Create account</Link>
            <Link className="btn btn-light btn-lg" to="/login">Login</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
