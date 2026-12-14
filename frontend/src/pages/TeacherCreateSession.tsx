import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import type { ClassDetailData, ClassSummary, SessionInfo } from "../types";

type Method = "qr" | "session_id";

export default function TeacherCreateSession() {
  const navigate = useNavigate();
  const [classes, setClasses] = useState<ClassSummary[] | null>(null);
  const [running, setRunning] = useState<SessionInfo[]>([]);
  const [classId, setClassId] = useState("");
  const [detail, setDetail] = useState<ClassDetailData | null>(null);
  const [subjectId, setSubjectId] = useState("");
  const [duration, setDuration] = useState("15");
  const [useGps, setUseGps] = useState(true);
  const [step, setStep] = useState<1 | 2>(1);
  const [method, setMethod] = useState<Method | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<ClassSummary[]>("/api/teacher/classes").then(setClasses).catch((e) => setError(e.message));
    api<SessionInfo[]>("/api/teacher/sessions/active").then(setRunning).catch(() => setRunning([]));
  }, []);

  useEffect(() => {
    setDetail(null);
    setSubjectId("");
    if (!classId) return;
    api<ClassDetailData>(`/api/teacher/classes/${classId}`)
      .then((d) => {
        setDetail(d);
        setUseGps(d.latitude !== null && d.longitude !== null);
      })
      .catch((e) => setError(e.message));
  }, [classId]);

  const hasLocation = detail !== null && detail.latitude !== null && detail.longitude !== null;
  const subject = detail?.subjects.find((s) => String(s.id) === subjectId);

  function goToMethod() {
    setError("");
    if (!classId) return setError("Select a class.");
    if (!subjectId) return setError("Select a subject.");
    const minutes = Number(duration);
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 180) return setError("Duration must be between 5 and 180 minutes.");
    setStep(2);
  }

  async function start() {
    if (!method) {
      setError("Choose QR Code or Session ID before starting.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const session = await api<SessionInfo>("/api/teacher/sessions", {
        body: {
          class_id: Number(classId),
          subject_id: Number(subjectId),
          method,
          duration_minutes: Number(duration),
          require_gps: useGps,
        },
      });
      navigate(`/teacher/sessions/${session.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="page-title">{step === 1 ? "Create Attendance Session" : "Choose Attendance Method"}</h1>

      {running.length > 0 && (
        <div className="notice notice-warn">
          You have a running session:{" "}
          {running.map((s) => (
            <Link key={s.id} to={`/teacher/sessions/${s.id}`}>{s.class_name} - {s.subject_name}</Link>
          ))}
        </div>
      )}
      {error && <div className="notice notice-error">{error}</div>}

      {classes !== null && classes.length === 0 && (
        <div className="card center-text empty">
          <h2>Create a class first</h2>
          <p className="muted">You need a class with at least one subject before you can take attendance.</p>
          <Link className="btn btn-primary" to="/teacher/classes">Go to My Classes</Link>
        </div>
      )}

      {classes !== null && classes.length > 0 && step === 1 && (
        <div className="card narrow-card">
          <div className="form-field">
            <label htmlFor="cs-class">Class</label>
            <select id="cs-class" className="input" value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">Select class</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="cs-subject">Subject</label>
            <select id="cs-subject" className="input" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} disabled={!detail}>
              <option value="">{detail ? "Select subject" : "Select a class first"}</option>
              {detail?.subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
              ))}
            </select>
            {detail && detail.subjects.length === 0 && <small className="hint">This class has no subjects. Add one on the class page.</small>}
          </div>
          <div className="form-field">
            <label htmlFor="cs-duration">Session length (minutes)</label>
            <input id="cs-duration" className="input" inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} />
            <small className="hint">The Session ID and QR code stop working after this time. You can extend or end the session at any time.</small>
          </div>
          <label className="check">
            <input type="checkbox" checked={useGps && hasLocation} disabled={!hasLocation} onChange={(e) => setUseGps(e.target.checked)} />
            Verify student location (GPS)
          </label>
          {detail && !hasLocation && (
            <small className="hint">
              This class has no classroom location, so the GPS check is off. Set it on the <Link to={`/teacher/classes/${detail.id}`}>class page</Link> to turn it on.
            </small>
          )}
          <div className="action-row form-actions">
            <button className="btn btn-primary" onClick={goToMethod}>Continue</button>
          </div>
        </div>
      )}

      {classes !== null && classes.length > 0 && step === 2 && (
        <div>
          <p className="muted">
            {detail?.name} - {subject?.name} - {duration} minutes - location check {useGps && hasLocation ? "on" : "off"}
          </p>
          <div className="method-grid">
            <button type="button" className={method === "qr" ? "method-card selected" : "method-card"} onClick={() => setMethod("qr")} aria-pressed={method === "qr"}>
              <h2>Dynamic QR Code</h2>
              <ul className="tick-list">
                <li>A QR code that changes every 5 seconds</li>
                <li>Students scan it with their phone camera</li>
                <li>Countdown and live attendance count</li>
              </ul>
            </button>
            <button type="button" className={method === "session_id" ? "method-card selected" : "method-card"} onClick={() => setMethod("session_id")} aria-pressed={method === "session_id"}>
              <h2>Session ID</h2>
              <ul className="tick-list">
                <li>A random ID shown on your screen</li>
                <li>Share or announce it in class</li>
                <li>Students type it in their dashboard</li>
              </ul>
            </button>
          </div>
          <p className="hint">Students can only use the method you choose. Both check enrolment, device and location.</p>
          <div className="action-row form-actions">
            <button className="btn btn-outline" onClick={() => setStep(1)}>Back</button>
            <button className="btn btn-primary" onClick={start} disabled={busy || !method}>
              {busy ? "Starting..." : "Start attendance"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
