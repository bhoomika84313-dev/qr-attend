import { FormEvent, useCallback, useEffect, useState } from "react";
import { api } from "../api";
import StatusBadge from "../components/StatusBadge";
import type { StudentClass } from "../types";

interface LeaveItem {
  id: number;
  class_name: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: string;
  teacher_note: string;
  created_at: string;
}

const TYPES: Record<string, string> = { personal: "Personal leave", medical: "Medical leave", od: "On duty (OD)" };

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function StudentLeave() {
  const [classes, setClasses] = useState<StudentClass[]>([]);
  const [items, setItems] = useState<LeaveItem[] | null>(null);
  const [type, setType] = useState("personal");
  const [start, setStart] = useState(today());
  const [end, setEnd] = useState(today());
  const [reason, setReason] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setItems(await api<LeaveItem[]>("/api/student/leave"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
    api<StudentClass[]>("/api/student/classes")
      .then((list) => {
        setClasses(list);
        setSelected(list.map((c) => c.id));
      })
      .catch(() => setClasses([]));
  }, [load]);

  function toggle(id: number) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (selected.length === 0) return setError("Select at least one class.");
    if (!start || !end) return setError("Choose the start and end dates.");
    if (end < start) return setError("The end date cannot be before the start date.");
    if (reason.trim().length < 5) return setError("Explain the reason in at least 5 characters.");
    setBusy(true);
    try {
      const r = await api<{ message: string }>("/api/student/leave", {
        body: { class_ids: selected, leave_type: type, start_date: start, end_date: end, reason },
      });
      setMessage(r.message);
      setReason("");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel(id: number) {
    if (!window.confirm("Cancel this leave request?")) return;
    setError("");
    setMessage("");
    try {
      await api(`/api/student/leave/${id}/cancel`, { body: {} });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div>
      <h1 className="page-title">Leave Requests</h1>

      {classes.length === 0 ? (
        <div className="card center-text empty"><p className="muted">Join a class first. Leave requests go to the teacher of each class.</p></div>
      ) : (
        <form className="card" onSubmit={submit} noValidate>
          <h2>New request</h2>
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="lv-type">Type of leave</label>
              <select id="lv-type" className="input" value={type} onChange={(e) => setType(e.target.value)}>
                {Object.entries(TYPES).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <div className="form-field" />
            <div className="form-field">
              <label htmlFor="lv-start">From</label>
              <input id="lv-start" className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="lv-end">To</label>
              <input id="lv-end" className="input" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="lv-reason">Reason</label>
            <textarea id="lv-reason" className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <fieldset className="location-box">
            <legend>Send to</legend>
            {classes.map((c) => (
              <label className="check block-check" key={c.id}>
                <input type="checkbox" checked={selected.includes(c.id)} onChange={() => toggle(c.id)} />
                {c.name} <span className="muted">({c.teacher_name})</span>
              </label>
            ))}
          </fieldset>
          <p className="hint">If approved, your absences in those classes on these dates become {type === "od" ? "On duty (OD), which counts as attended" : "Leave, which is not counted in your percentage"}. Bring any certificate to your teacher.</p>
          {message && <div className="notice notice-ok">{message}</div>}
          {error && <div className="notice notice-error">{error}</div>}
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Sending..." : "Send request"}</button>
        </form>
      )}

      {items !== null && items.length === 0 && classes.length > 0 && (
        <div className="card center-text empty"><p className="muted">You have not sent any leave requests.</p></div>
      )}
      {items?.map((l) => (
        <article className="card" key={l.id}>
          <div className="page-head">
            <h2>{TYPES[l.leave_type]} <span className="muted">({l.class_name})</span></h2>
            <StatusBadge status={l.status} />
          </div>
          <p className="muted">{l.start_date} to {l.end_date}</p>
          <p>{l.reason}</p>
          {l.teacher_note && <p><strong>Teacher's note:</strong> {l.teacher_note}</p>}
          {l.status === "pending" && <button className="btn btn-danger btn-sm" onClick={() => cancel(l.id)}>Cancel request</button>}
        </article>
      ))}
    </div>
  );
}
