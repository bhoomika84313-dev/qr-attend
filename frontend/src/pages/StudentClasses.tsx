import { FormEvent, useCallback, useEffect, useState } from "react";
import { api } from "../api";
import type { StudentClass } from "../types";

export default function StudentClasses() {
  const [classes, setClasses] = useState<StudentClass[] | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setClasses(await api<StudentClass[]>("/api/student/classes"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function join(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!code.trim()) {
      setError("Enter the invite code from your teacher.");
      return;
    }
    setBusy(true);
    try {
      const joined = await api<StudentClass>("/api/student/join", { body: { code } });
      setMessage(`You joined ${joined.name}.`);
      setCode("");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="page-title">My Classes</h1>

      <section className="card">
        <h2>Join a class</h2>
        <p className="muted">Ask your teacher for the invite code, or ask them to add you by USN.</p>
        <form className="inline-form" onSubmit={join} noValidate>
          <input className="input code-input" placeholder="Invite code" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Invite code" autoCapitalize="characters" />
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Joining..." : "Join class"}</button>
        </form>
        {message && <div className="notice notice-ok">{message}</div>}
        {error && <div className="notice notice-error">{error}</div>}
      </section>

      {classes === null && !error && <p className="muted">Loading classes...</p>}
      {classes !== null && classes.length === 0 && (
        <div className="card center-text empty">
          <h2>You are not in any class yet</h2>
          <p className="muted">Join with an invite code or wait for your teacher to add you.</p>
        </div>
      )}

      <div className="class-grid">
        {classes?.map((c) => (
          <article className="card class-card" key={c.id}>
            <h2>{c.name}</h2>
            <p className="muted">
              {c.department} - Semester {c.semester}, Section {c.section}
            </p>
            <p>Teacher: <strong>{c.teacher_name}</strong></p>
            {c.subjects.length > 0 ? (
              <div className="chips">
                {c.subjects.map((s) => (
                  <span className="chip" key={s.id}>{s.name}</span>
                ))}
              </div>
            ) : (
              <p className="muted">No subjects added yet.</p>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
