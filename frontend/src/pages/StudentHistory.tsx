import { FormEvent, useCallback, useEffect, useState } from "react";
import { api } from "../api";
import StatusBadge from "../components/StatusBadge";
import { fmtDateTime, methodLabel } from "../lib/format";
import type { HistoryRow, SubjectStat } from "../types";

export default function StudentHistory() {
  const [rows, setRows] = useState<HistoryRow[] | null>(null);
  const [subjects, setSubjects] = useState<SubjectStat[]>([]);
  const [subjectId, setSubjectId] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [requesting, setRequesting] = useState<HistoryRow | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ subjects: SubjectStat[] }>("/api/student/subject-wise").then((r) => setSubjects(r.subjects)).catch(() => setSubjects([]));
  }, []);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (subjectId) params.set("subject_id", subjectId);
    if (status) params.set("status", status);
    if (from) params.set("date_from", from);
    if (to) params.set("date_to", to);
    try {
      setRows(await api<HistoryRow[]>(`/api/student/history?${params.toString()}`));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [subjectId, status, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  async function sendRequest(e: FormEvent) {
    e.preventDefault();
    if (!requesting) return;
    if (reason.trim().length < 5) {
      setError("Explain the problem in at least 5 characters.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await api<{ message: string }>("/api/student/corrections", { body: { session_id: requesting.session_id, reason } });
      setMessage(r.message);
      setRequesting(null);
      setReason("");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="page-title">Attendance History</h1>
      <div className="toolbar">
        <select className="input" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} aria-label="Subject">
          <option value="">All subjects</option>
          {subjects.map((s) => (
            <option key={s.subject_id} value={s.subject_id}>{s.name}</option>
          ))}
        </select>
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="">All statuses</option>
          <option value="present">Present</option>
          <option value="late">Late</option>
          <option value="absent">Absent</option>
          <option value="pending">Needs review</option>
          <option value="od">On duty (OD)</option>
          <option value="leave">Leave</option>
        </select>
        <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
        <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
      </div>

      {message && <div className="notice notice-ok">{message}</div>}
      {error && <div className="notice notice-error">{error}</div>}

      {requesting && (
        <form className="card" onSubmit={sendRequest} noValidate>
          <h2>Request a correction</h2>
          <p className="muted">{requesting.subject_name}, {fmtDateTime(requesting.date)}</p>
          <div className="form-field">
            <label htmlFor="reason">What went wrong?</label>
            <textarea id="reason" className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: my phone could not get a location signal in the classroom" />
          </div>
          <div className="action-row">
            <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Sending..." : "Send request"}</button>
            <button type="button" className="btn btn-outline" onClick={() => { setRequesting(null); setReason(""); }}>Cancel</button>
          </div>
        </form>
      )}

      {rows !== null && rows.length === 0 && (
        <div className="card center-text empty"><p className="muted">No attendance records match these filters.</p></div>
      )}
      {rows !== null && rows.length > 0 && (
        <div className="card table-card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Subject</th>
                  <th>Class</th>
                  <th>Status</th>
                  <th>Method</th>
                  <th>Correction</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.session_id}>
                    <td>{fmtDateTime(r.date)}</td>
                    <td>{r.subject_name}</td>
                    <td>{r.class_name}</td>
                    <td>
                      <StatusBadge status={r.status} />
                      {r.flag_reason && <div className="small-cell">{r.flag_reason}</div>}
                    </td>
                    <td>{methodLabel(r.method)}</td>
                    <td>
                      {r.can_request && (
                        <button className="btn btn-outline btn-sm" onClick={() => { setRequesting(r); setMessage(""); setError(""); }}>
                          Request correction
                        </button>
                      )}
                      {r.correction_status && <StatusBadge status={r.correction_status === "pending" ? "pending" : r.correction_status} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">Showing up to the latest 300 records.</p>
        </div>
      )}
    </div>
  );
}
