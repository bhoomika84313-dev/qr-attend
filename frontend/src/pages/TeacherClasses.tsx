import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import ClassForm from "../components/ClassForm";
import type { ClassPayload, ClassSummary } from "../types";

export default function TeacherClasses() {
  const [classes, setClasses] = useState<ClassSummary[] | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    try {
      setClasses(await api<ClassSummary[]>("/api/teacher/classes"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function create(payload: ClassPayload) {
    await api("/api/teacher/classes", { body: payload });
    setShowForm(false);
    setMessage("Class created.");
    await load();
  }

  return (
    <div>
      <div className="page-head">
        <h1 className="page-title">My Classes</h1>
        {!showForm && (
          <button className="btn btn-primary" onClick={() => { setShowForm(true); setMessage(""); }}>
            Create class
          </button>
        )}
      </div>

      {message && <div className="notice notice-ok">{message}</div>}
      {error && <div className="notice notice-error">{error}</div>}

      {showForm && (
        <div className="card">
          <h2>New class</h2>
          <ClassForm submitLabel="Create class" onSubmit={create} onCancel={() => setShowForm(false)} />
        </div>
      )}

      {classes === null && !error && <p className="muted">Loading classes...</p>}
      {classes !== null && classes.length === 0 && !showForm && (
        <div className="card center-text empty">
          <h2>No classes yet</h2>
          <p className="muted">Create your first class, then add subjects and students.</p>
        </div>
      )}

      <div className="class-grid">
        {classes?.map((c) => (
          <article className="card class-card" key={c.id}>
            <h2>{c.name}</h2>
            <p className="muted">
              {c.department} - Semester {c.semester}, Section {c.section}
            </p>
            <div className="chips">
              <span className="chip">{c.student_count} students</span>
              <span className="chip">{c.subject_count} subjects</span>
            </div>
            <Link className="btn btn-primary" to={`/teacher/classes/${c.id}`}>Manage class</Link>
          </article>
        ))}
      </div>
    </div>
  );
}
