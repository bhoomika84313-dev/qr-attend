import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { fmtDateTime, methodLabel } from "../lib/format";
import type { ClassDetailData, ClassSummary } from "../types";

interface Row {
  id: number;
  class_name: string;
  subject_name: string;
  method: string;
  status: string;
  started_at: string;
  present: number;
  late: number;
  absent: number;
  pending: number;
  enrolled: number;
}

export default function TeacherHistory() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [detail, setDetail] = useState<ClassDetailData | null>(null);
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<ClassSummary[]>("/api/teacher/classes").then(setClasses).catch(() => setClasses([]));
  }, []);

  useEffect(() => {
    setSubjectId("");
    setDetail(null);
    if (!classId) return;
    api<ClassDetailData>(`/api/teacher/classes/${classId}`).then(setDetail).catch(() => setDetail(null));
  }, [classId]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (classId) params.set("class_id", classId);
    if (subjectId) params.set("subject_id", subjectId);
    if (from) params.set("date_from", from);
    if (to) params.set("date_to", to);
    api<Row[]>(`/api/teacher/history?${params.toString()}`)
      .then((r) => {
        if (!cancelled) {
          setRows(r);
          setError("");
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [classId, subjectId, from, to]);

  return (
    <div>
      <h1 className="page-title">Attendance History</h1>
      <div className="toolbar">
        <select className="input" value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Class">
          <option value="">All classes</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select className="input" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} disabled={!detail} aria-label="Subject">
          <option value="">{detail ? "All subjects" : "Pick a class for subjects"}</option>
          {detail?.subjects.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
        <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
      </div>
      {error && <div className="notice notice-error">{error}</div>}
      {rows !== null && rows.length === 0 && (
        <div className="card center-text empty"><p className="muted">No sessions match these filters.</p></div>
      )}
      {rows !== null && rows.length > 0 && (
        <div className="card table-card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Class</th>
                  <th>Subject</th>
                  <th>Method</th>
                  <th>Present</th>
                  <th>Late</th>
                  <th>Absent</th>
                  <th>Review</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{fmtDateTime(r.started_at)}</td>
                    <td>{r.class_name}</td>
                    <td>{r.subject_name}</td>
                    <td>{methodLabel(r.method)}{r.status !== "ended" ? " (running)" : ""}</td>
                    <td>{r.present}</td>
                    <td>{r.late}</td>
                    <td>{r.absent}</td>
                    <td>{r.pending}</td>
                    <td><Link to={`/teacher/sessions/${r.id}`}>Open</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">Showing up to the latest 200 sessions. Open a session to change a student's status.</p>
        </div>
      )}
    </div>
  );
}
