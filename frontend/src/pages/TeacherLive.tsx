import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import type { SessionInfo } from "../types";

export default function TeacherLive() {
  const [sessions, setSessions] = useState<SessionInfo[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const list = await api<SessionInfo[]>("/api/teacher/sessions/active");
        if (!cancelled) {
          setSessions(list);
          setError("");
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    }
    load();
    const poll = setInterval(load, 5000);
    return () => {
      cancelled = true;
      clearInterval(poll);
    };
  }, []);

  return (
    <div>
      <h1 className="page-title">Live Attendance Monitoring</h1>
      {error && <div className="notice notice-error">{error}</div>}
      {sessions !== null && sessions.length === 0 && (
        <div className="card center-text empty">
          <h2>No session is running</h2>
          <p className="muted">Start a session to watch students check in live.</p>
          <Link className="btn btn-primary" to="/teacher/qr-attendance">Create Attendance Session</Link>
        </div>
      )}
      <div className="class-grid">
        {sessions?.map((s) => (
          <article className="card class-card" key={s.id}>
            <h2>{s.class_name}</h2>
            <p className="muted">{s.subject_name} - {s.method === "qr" ? "QR code" : s.method === "session_id" ? "Session ID" : "Manual"}</p>
            <div className="chips">
              <span className="chip">{s.present + s.late + s.od} / {s.enrolled} attended</span>
              {s.pending > 0 && <span className="chip chip-review">{s.pending} need review</span>}
              <span className="chip">{s.status === "paused" ? "Paused" : "Running"}</span>
            </div>
            <Link className="btn btn-primary" to={`/teacher/sessions/${s.id}`}>Open</Link>
          </article>
        ))}
      </div>
    </div>
  );
}
