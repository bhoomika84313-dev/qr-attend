import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import QrDisplay from "../components/QrDisplay";
import { downloadCsv } from "../lib/export";
import type { SessionDetail, SessionStudent } from "../types";

function formatClock(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function statusBadge(s: SessionStudent) {
  if (!s.status) return <span className="badge badge-muted">Not marked</span>;
  if (s.status === "present") return <span className="badge badge-ok">Present</span>;
  if (s.status === "late") return <span className="badge badge-warn">Late</span>;
  if (s.status === "pending") return <span className="badge badge-review">Needs review</span>;
  if (s.status === "od") return <span className="badge badge-od">On duty</span>;
  if (s.status === "leave") return <span className="badge badge-muted">Leave</span>;
  return <span className="badge badge-bad">Absent</span>;
}

export default function TeacherSession() {
  const { sessionId } = useParams();
  const [data, setData] = useState<SessionDetail | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [remaining, setRemaining] = useState<number | null>(null);
  const [filter, setFilter] = useState("");

  const load = useCallback(async () => {
    try {
      const d = await api<SessionDetail>(`/api/teacher/sessions/${sessionId}`);
      setData(d);
      setRemaining(d.seconds_remaining);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [sessionId]);

  useEffect(() => {
    load();
  }, [load]);

  const status = data?.status;

  useEffect(() => {
    if (status === "ended") return;
    const poll = setInterval(load, 3000);
    return () => clearInterval(poll);
  }, [status, load]);

  useEffect(() => {
    if (status !== "active") return;
    const tick = setInterval(() => setRemaining((r) => (r === null ? r : Math.max(0, r - 1))), 1000);
    return () => clearInterval(tick);
  }, [status]);

  async function control(action: "pause" | "resume" | "extend" | "end", success: string) {
    setError("");
    setMessage("");
    try {
      await api(`/api/teacher/sessions/${sessionId}/${action}`, { body: {} });
      setMessage(success);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function endSession() {
    if (!window.confirm("End this session? Students who have not marked attendance will be recorded as absent.")) return;
    control("end", "Session ended. Students who did not mark attendance are recorded as absent.");
  }

  async function setRecord(studentId: number, value: string) {
    if (!value) return;
    setError("");
    setMessage("");
    try {
      await api(`/api/teacher/sessions/${sessionId}/records/${studentId}`, { method: "PUT", body: { status: value } });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!data) {
    return (
      <div>
        <Link to="/teacher">Back to dashboard</Link>
        {error ? <div className="notice notice-error">{error}</div> : <p className="muted">Loading session...</p>}
      </div>
    );
  }

  const ended = data.status === "ended";
  const term = filter.trim().toLowerCase();
  const students = data.students.filter((s) => !term || s.full_name.toLowerCase().includes(term) || s.usn.toLowerCase().includes(term));
  const attended = data.present + data.late + data.od;

  function exportSheet() {
    if (!data) return;
    const label: Record<string, string> = { present: "Present", late: "Late", absent: "Absent", pending: "Needs review", od: "On duty (OD)", leave: "Leave" };
    downloadCsv(`attendance-${data.class_name}-${data.subject_name}-${data.id}.csv`.replace(/[^A-Za-z0-9._-]+/g, "_"), [
      ["Class", data.class_name, "Subject", data.subject_name],
      ["Started", data.started_at ? new Date(data.started_at).toLocaleString() : "", "Method", data.method],
      [],
      ["USN", "Name", "Status", "Marked by", "Time", "Note"],
      ...data.students.map((s) => [
        s.usn,
        s.full_name,
        s.status ? label[s.status] : "Not marked",
        s.marked_by ?? "",
        s.marked_at ? new Date(s.marked_at).toLocaleTimeString() : "",
        s.flag_reason,
      ]),
    ]);
  }

  return (
    <div>
      <Link to="/teacher/live-monitoring">Back to live monitoring</Link>
      <div className="page-head top-gap">
        <h1 className="page-title">{data.class_name} - {data.subject_name}</h1>
        <span className={ended ? "badge badge-muted" : data.status === "paused" ? "badge badge-warn" : "badge badge-ok"}>
          {ended ? "Ended" : data.status === "paused" ? "Paused" : "Running"}
        </span>
      </div>

      {message && <div className="notice notice-ok">{message}</div>}
      {error && <div className="notice notice-error">{error}</div>}

      {data.method !== "manual" && (
        <section className="card center-text">
          {data.method === "qr" ? (
            <>
              <h2>Scan this QR code</h2>
              <QrDisplay sessionId={data.id} active={data.status === "active"} />
              <p className="muted">Session ID for reference: <strong>{data.session_code}</strong>. Students cannot use it to mark attendance in this session.</p>
            </>
          ) : (
            <>
              <h2>Session ID</h2>
              {data.status === "active" ? (
                <div className="session-code">{data.session_code}</div>
              ) : (
                <p className="muted">{ended ? "This session has ended." : "Paused. The Session ID is hidden until you resume."}</p>
              )}
              <p className="muted">Share or announce this ID. Students enter it under Mark Attendance.</p>
            </>
          )}
          {!ended && remaining !== null && <p className="expiry">Session closes in <strong>{formatClock(remaining)}</strong></p>}
          {!ended && (
            <div className="action-row center-row">
              {data.status === "active" ? (
                <button className="btn btn-outline" onClick={() => control("pause", "Session paused. Students cannot mark attendance.")}>Pause</button>
              ) : (
                <button className="btn btn-primary" onClick={() => control("resume", "Session resumed.")}>Resume</button>
              )}
              <button className="btn btn-outline" onClick={() => control("extend", "Added 5 minutes.")}>Add 5 minutes</button>
              <button className="btn btn-danger" onClick={endSession}>End session</button>
            </div>
          )}
          {data.require_gps ? <p className="hint">Location check is on.</p> : <p className="hint">Location check is off for this session.</p>}
        </section>
      )}

      <div className="stat-grid">
        <div className="stat"><span className="stat-label">Attended</span><strong className="stat-value">{attended} / {data.enrolled}</strong></div>
        <div className="stat"><span className="stat-label">Late</span><strong className="stat-value">{data.late}</strong></div>
        <div className="stat"><span className="stat-label">On duty / leave</span><strong className="stat-value">{data.od + data.leave}</strong></div>
        <div className="stat"><span className="stat-label">Needs review</span><strong className="stat-value">{data.pending}</strong></div>
        <div className="stat"><span className="stat-label">{ended ? "Absent" : "Not yet marked"}</span><strong className="stat-value">{ended ? data.absent : data.not_marked}</strong></div>
      </div>

      <section className="card">
        <div className="page-head">
          <h2>Students</h2>
          <button className="btn btn-outline btn-sm" onClick={exportSheet}>Export CSV</button>
          <input className="input search-input" placeholder="Search name or USN" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Search students" />
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>USN</th>
                <th>Status</th>
                <th>Details</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.student_id}>
                  <td>{s.full_name}</td>
                  <td>{s.usn}</td>
                  <td>{statusBadge(s)}</td>
                  <td className="small-cell">
                    {s.status && s.marked_at && <span>{s.marked_by === "teacher" ? "By you" : s.marked_by === "system" ? "Auto" : s.method === "qr" ? "QR" : "Session ID"}, {new Date(s.marked_at).toLocaleTimeString()}</span>}
                    {s.flag_reason && <span className="flag"> {s.flag_reason}</span>}
                    {s.distance_m !== null && !s.flag_reason && s.status && <span> {s.distance_m} m away</span>}
                  </td>
                  <td>
                    {s.status === "pending" ? (
                      <span className="action-row">
                        <button className="btn btn-primary btn-sm" onClick={() => setRecord(s.student_id, "present")}>Approve</button>
                        <button className="btn btn-danger btn-sm" onClick={() => setRecord(s.student_id, "absent")}>Reject</button>
                      </span>
                    ) : (
                      <select className="input select-sm" value={s.status ?? ""} onChange={(e) => setRecord(s.student_id, e.target.value)} aria-label={`Change status for ${s.full_name}`}>
                        <option value="">Not marked</option>
                        <option value="present">Present</option>
                        <option value="late">Late</option>
                        <option value="absent">Absent</option>
                        <option value="od">On duty (OD)</option>
                        <option value="leave">Leave</option>
                      </select>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.students.length === 0 && <p className="muted">No students are enrolled in this class.</p>}
      </section>
    </div>
  );
}
