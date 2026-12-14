import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import StatusBadge from "../components/StatusBadge";
import { fmtDateTime } from "../lib/format";

interface Item {
  id: number;
  subject_name: string;
  class_name: string;
  session_date: string;
  reason: string;
  status: string;
  teacher_note: string;
  created_at: string;
}

export default function StudentCorrections() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Item[]>("/api/student/corrections").then(setItems).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <h1 className="page-title">Correction Requests</h1>
      <p className="muted">To ask for a correction, open Attendance History and click Request correction next to a session where you were marked absent.</p>
      {error && <div className="notice notice-error">{error}</div>}
      {items !== null && items.length === 0 && (
        <div className="card center-text empty">
          <p className="muted">You have not sent any correction requests.</p>
          <Link className="btn btn-primary" to="/student/history">Open Attendance History</Link>
        </div>
      )}
      {items?.map((c) => (
        <article className="card" key={c.id}>
          <div className="page-head">
            <h2>{c.subject_name} <span className="muted">({c.class_name})</span></h2>
            <StatusBadge status={c.status} />
          </div>
          <p className="muted">Session: {fmtDateTime(c.session_date)}. Sent: {fmtDateTime(c.created_at)}</p>
          <p>{c.reason}</p>
          {c.teacher_note && <p><strong>Teacher's note:</strong> {c.teacher_note}</p>}
        </article>
      ))}
    </div>
  );
}
