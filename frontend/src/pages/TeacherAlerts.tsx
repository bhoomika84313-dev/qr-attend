import { useEffect, useState } from "react";
import { api } from "../api";
import type { ClassSummary } from "../types";

interface Alert {
  student_id: number;
  name: string;
  usn: string;
  class_name: string;
  subject_name: string;
  attended: number;
  total: number;
  percentage: number;
}

export default function TeacherAlerts() {
  const [rows, setRows] = useState<Alert[] | null>(null);
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [threshold, setThreshold] = useState("75");
  const [classId, setClassId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<ClassSummary[]>("/api/teacher/classes").then(setClasses).catch(() => setClasses([]));
  }, []);

  useEffect(() => {
    const value = Number(threshold);
    if (!Number.isInteger(value) || value < 1 || value > 99) {
      setError("Limit must be a whole number between 1 and 99.");
      return;
    }
    let cancelled = false;
    const params = new URLSearchParams({ threshold: String(value) });
    if (classId) params.set("class_id", classId);
    api<{ rows: Alert[] }>(`/api/teacher/alerts?${params.toString()}`)
      .then((r) => {
        if (!cancelled) {
          setRows(r.rows);
          setError("");
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [threshold, classId]);

  return (
    <div>
      <h1 className="page-title">Low Attendance Alerts</h1>
      <div className="toolbar">
        <label className="inline-label" htmlFor="limit">Alert below (%)</label>
        <input id="limit" className="input narrow-input" inputMode="numeric" value={threshold} onChange={(e) => setThreshold(e.target.value)} />
        <select className="input" value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Class">
          <option value="">All classes</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>
      {error && <div className="notice notice-error">{error}</div>}
      {rows !== null && rows.length === 0 && !error && (
        <div className="card center-text empty"><p className="muted">No student is below {threshold}% in a subject.</p></div>
      )}
      {rows !== null && rows.length > 0 && (
        <div className="card table-card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>USN</th>
                  <th>Class</th>
                  <th>Subject</th>
                  <th>Attended</th>
                  <th>%</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.student_id}-${r.class_name}-${r.subject_name}`}>
                    <td>{r.name}</td>
                    <td>{r.usn}</td>
                    <td>{r.class_name}</td>
                    <td>{r.subject_name}</td>
                    <td>{r.attended} / {r.total}</td>
                    <td className="low-pct">{r.percentage}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
