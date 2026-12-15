import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import StatusBadge from "../components/StatusBadge";

interface LeaveItem {
  id: number;
  student_name: string;
  usn: string;
  class_name: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: string;
  teacher_note: string;
}

const TYPES: Record<string, string> = { personal: "Personal leave", medical: "Medical leave", od: "On duty (OD)" };

export default function TeacherLeave() {
  const [items, setItems] = useState<LeaveItem[] | null>(null);
  const [filter, setFilter] = useState("pending");
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      setItems(await api<LeaveItem[]>(`/api/teacher/leave?status=${filter}`));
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
      await api(`/api/teacher/leave/${id}/resolve`, { body: { action, note: notes[id] ?? "" } });
      setMessage(action === "approve" ? "Approved. Matching absences were updated." : "Request rejected.");
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div>
      <h1 className="page-title">Leave Requests</h1>
      <p className="muted">Approved On duty (OD) counts as attended. Approved personal or medical leave is left out of the student's percentage. Absences already recorded on those dates are updated, and future sessions follow the same rule.</p>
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
      {items?.map((l) => (
        <article className="card" key={l.id}>
          <div className="page-head">
            <h2>{l.student_name} <span className="muted">({l.usn})</span></h2>
            <StatusBadge status={l.status} />
          </div>
          <p><strong>{TYPES[l.leave_type]}</strong>, {l.start_date} to {l.end_date}. <span className="muted">{l.class_name}</span></p>
          <p>{l.reason}</p>
          {l.teacher_note && <p><strong>Your note:</strong> {l.teacher_note}</p>}
          {l.status === "pending" && (
            <div>
              <input className="input" placeholder="Note for the student (optional)" value={notes[l.id] ?? ""} onChange={(e) => setNotes((prev) => ({ ...prev, [l.id]: e.target.value }))} aria-label="Note" />
              <div className="action-row form-actions">
                <button className="btn btn-primary" onClick={() => resolve(l.id, "approve")}>Approve</button>
                <button className="btn btn-danger" onClick={() => resolve(l.id, "reject")}>Reject</button>
              </div>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
