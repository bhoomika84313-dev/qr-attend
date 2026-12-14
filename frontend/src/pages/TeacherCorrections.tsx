import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import StatusBadge from "../components/StatusBadge";
import { fmtDateTime } from "../lib/format";

interface Item {
  id: number;
  student_name: string;
  usn: string;
  class_name: string;
  subject_name: string;
  session_id: number;
  session_date: string;
  reason: string;
  status: string;
  teacher_note: string;
  created_at: string;
  record_status: string | null;
  flag_reason: string;
}

export default function TeacherCorrections() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [filter, setFilter] = useState("pending");
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      setItems(await api<Item[]>(`/api/teacher/corrections?status=${filter}`));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  async function resolve(id: number, action: "approve" | "reject") {
    setError("");
    setMessage("");
    try {
      await api(`/api/teacher/corrections/${id}/resolve`, { body: { action, note: notes[id] ?? "" } });
      setMessage(action === "approve" ? "Approved. The student is now marked present." : "Request rejected.");
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div>
      <h1 className="page-title">Correction Requests</h1>
      <div className="segmented four">
        {[["pending", "Pending"], ["approved", "Approved"], ["rejected", "Rejected"], ["", "All"]].map(([value, label]) => (
          <button key={label} type="button" className={filter === value ? "seg active" : "seg"} onClick={() => setFilter(value)}>{label}</button>
        ))}
      </div>
      {message && <div className="notice notice-ok">{message}</div>}
      {error && <div className="notice notice-error">{error}</div>}
      {items !== null && items.length === 0 && (
        <div className="card center-text empty"><p className="muted">No requests here.</p></div>
      )}
      {items?.map((c) => (
        <article className="card" key={c.id}>
          <div className="page-head">
            <h2>{c.student_name} <span className="muted">({c.usn})</span></h2>
            <StatusBadge status={c.status} />
          </div>
          <p className="muted">
            {c.class_name} - {c.subject_name}, session {fmtDateTime(c.session_date)}. Requested {fmtDateTime(c.created_at)}.
          </p>
          <p>{c.reason}</p>
          {c.flag_reason && <p className="flag">System note: {c.flag_reason}</p>}
          <p className="muted">Current record: {c.record_status ?? "none"}. <Link to={`/teacher/sessions/${c.session_id}`}>Open session</Link></p>
          {c.teacher_note && <p><strong>Your note:</strong> {c.teacher_note}</p>}
          {c.status === "pending" && (
            <div>
              <input className="input" placeholder="Note for the student (optional)" value={notes[c.id] ?? ""} onChange={(e) => setNotes((prev) => ({ ...prev, [c.id]: e.target.value }))} aria-label="Note" />
              <div className="action-row form-actions">
                <button className="btn btn-primary" onClick={() => resolve(c.id, "approve")}>Approve (mark present)</button>
                <button className="btn btn-danger" onClick={() => resolve(c.id, "reject")}>Reject</button>
              </div>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
