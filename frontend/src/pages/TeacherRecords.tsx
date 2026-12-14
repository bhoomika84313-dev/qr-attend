import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import type { ClassSummary, StudentRow } from "../types";

interface Row extends StudentRow {
  class_id: number;
  class_name: string;
}

export default function TeacherRecords() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [q, setQ] = useState("");
  const [classId, setClassId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<ClassSummary[]>("/api/teacher/classes").then(setClasses).catch(() => setClasses([]));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (classId) params.set("class_id", classId);
    api<Row[]>(`/api/teacher/students?${params.toString()}`)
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
  }, [q, classId]);

  return (
    <div>
      <h1 className="page-title">Student Records</h1>
      <div className="toolbar">
        <input className="input" placeholder="Search by name, USN or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" />
        <select className="input" value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Filter by class">
          <option value="">All classes</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>
      {error && <div className="notice notice-error">{error}</div>}
      {rows !== null && rows.length === 0 && (
        <div className="card center-text empty">
          <p className="muted">{q || classId ? "No students match your search." : "No students yet. Add students inside a class."}</p>
          {!q && !classId && <Link className="btn btn-primary" to="/teacher/classes">Go to My Classes</Link>}
        </div>
      )}
      {rows !== null && rows.length > 0 && (
        <div className="card table-card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>USN</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Class</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.class_id}-${r.student_id}`}>
                    <td>{r.full_name}</td>
                    <td>{r.usn}</td>
                    <td>{r.email}</td>
                    <td>{r.phone}</td>
                    <td><Link to={`/teacher/classes/${r.class_id}`}>{r.class_name}</Link></td>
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
