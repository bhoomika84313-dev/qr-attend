import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";

interface Row {
  id: number;
  name: string;
  code: string;
  class_id: number;
  class_name: string;
  student_count: number;
}

export default function TeacherSubjects() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api<Row[]>(`/api/teacher/subjects?q=${encodeURIComponent(q)}`)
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
  }, [q]);

  return (
    <div>
      <h1 className="page-title">My Subjects</h1>
      <div className="toolbar">
        <input className="input" placeholder="Search by subject, code or class" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search subjects" />
      </div>
      {error && <div className="notice notice-error">{error}</div>}
      {rows !== null && rows.length === 0 && (
        <div className="card center-text empty">
          <p className="muted">{q ? "No subjects match your search." : "No subjects yet. Add subjects inside a class."}</p>
          {!q && <Link className="btn btn-primary" to="/teacher/classes">Go to My Classes</Link>}
        </div>
      )}
      {rows !== null && rows.length > 0 && (
        <div className="card table-card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Code</th>
                  <th>Class</th>
                  <th>Students</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.name}</td>
                    <td>{r.code}</td>
                    <td><Link to={`/teacher/classes/${r.class_id}`}>{r.class_name}</Link></td>
                    <td>{r.student_count}</td>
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
