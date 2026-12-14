import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import type { ClassDetailData, ClassSummary, SessionDetail, SessionInfo } from "../types";

type Mark = "present" | "late" | "absent";

export default function TeacherManual() {
  const [classes, setClasses] = useState<ClassSummary[] | null>(null);
  const [classId, setClassId] = useState("");
  const [detail, setDetail] = useState<ClassDetailData | null>(null);
  const [subjectId, setSubjectId] = useState("");
  const [session, setSession] = useState<SessionDetail | null>(null);
  const [marks, setMarks] = useState<Record<number, Mark>>({});
  const [blocking, setBlocking] = useState<SessionInfo | null>(null);
  const [saved, setSaved] = useState<SessionInfo | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function openSession(s: SessionDetail) {
    setSession(s);
    const initial: Record<number, Mark> = {};
    s.students.forEach((st) => {
      initial[st.student_id] = "present";
    });
    setMarks(initial);
  }

  useEffect(() => {
    api<ClassSummary[]>("/api/teacher/classes").then(setClasses).catch((e) => setError(e.message));
    api<SessionInfo[]>("/api/teacher/sessions/active")
      .then(async (list) => {
        const manual = list.find((s) => s.method === "manual");
        if (manual) {
          openSession(await api<SessionDetail>(`/api/teacher/sessions/${manual.id}`));
        } else if (list.length > 0) {
          setBlocking(list[0]);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setDetail(null);
    setSubjectId("");
    if (!classId) return;
    api<ClassDetailData>(`/api/teacher/classes/${classId}`).then(setDetail).catch((e) => setError(e.message));
  }, [classId]);

  async function begin() {
    setError("");
    if (!classId) return setError("Select a class.");
    if (!subjectId) return setError("Select a subject.");
    setBusy(true);
    try {
      const created = await api<SessionInfo>("/api/teacher/sessions", {
        body: { class_id: Number(classId), subject_id: Number(subjectId), method: "manual", require_gps: false },
      });
      const full = await api<SessionDetail>(`/api/teacher/sessions/${created.id}`);
      if (full.students.length === 0) {
        await api(`/api/teacher/sessions/${created.id}`, { method: "DELETE" });
        setError("This class has no students yet. Add students first.");
        return;
      }
      openSession(full);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function setAll(value: Mark) {
    if (!session) return;
    const next: Record<number, Mark> = {};
    session.students.forEach((s) => {
      next[s.student_id] = value;
    });
    setMarks(next);
  }

  async function save() {
    if (!session) return;
    setError("");
    setBusy(true);
    try {
      const result = await api<SessionInfo>(`/api/teacher/sessions/${session.id}/manual-save`, {
        body: { marks: Object.entries(marks).map(([id, status]) => ({ student_id: Number(id), status })) },
      });
      setSaved(result);
      setSession(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function discard() {
    if (!session) return;
    if (!window.confirm("Discard this attendance sheet without saving?")) return;
    try {
      await api(`/api/teacher/sessions/${session.id}`, { method: "DELETE" });
      setSession(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (saved) {
    return (
      <div>
        <h1 className="page-title">Manual Attendance</h1>
        <div className="card center-text empty">
          <h2>Attendance saved</h2>
          <p>
            {saved.class_name} - {saved.subject_name}: {saved.present} present, {saved.late} late, {saved.absent} absent.
          </p>
          <div className="action-row center-row">
            <button className="btn btn-primary" onClick={() => setSaved(null)}>Take more attendance</button>
            <Link className="btn btn-outline" to={`/teacher/sessions/${saved.id}`}>View session</Link>
          </div>
        </div>
      </div>
    );
  }

  if (session) {
    const counts = { present: 0, late: 0, absent: 0 };
    Object.values(marks).forEach((m) => {
      counts[m] += 1;
    });
    return (
      <div>
        <h1 className="page-title">Manual Attendance</h1>
        <p className="muted">{session.class_name} - {session.subject_name}</p>
        {error && <div className="notice notice-error">{error}</div>}
        <div className="card">
          <div className="action-row">
            <button className="btn btn-outline btn-sm" onClick={() => setAll("present")}>Mark all present</button>
            <button className="btn btn-outline btn-sm" onClick={() => setAll("absent")}>Mark all absent</button>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>USN</th>
                  <th>Attendance</th>
                </tr>
              </thead>
              <tbody>
                {session.students.map((s) => (
                  <tr key={s.student_id}>
                    <td>{s.full_name}</td>
                    <td>{s.usn}</td>
                    <td>
                      <div className="radio-row" role="radiogroup" aria-label={`Attendance for ${s.full_name}`}>
                        {(["present", "late", "absent"] as Mark[]).map((m) => (
                          <label key={m} className={marks[s.student_id] === m ? `radio-pill on-${m}` : "radio-pill"}>
                            <input
                              type="radio"
                              name={`mark-${s.student_id}`}
                              checked={marks[s.student_id] === m}
                              onChange={() => setMarks((prev) => ({ ...prev, [s.student_id]: m }))}
                            />
                            {m === "present" ? "Present" : m === "late" ? "Late" : "Absent"}
                          </label>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted">{counts.present} present, {counts.late} late, {counts.absent} absent</p>
          <div className="action-row form-actions">
            <button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? "Saving..." : "Save attendance"}</button>
            <button className="btn btn-outline" onClick={discard}>Discard</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">Manual Attendance</h1>
      {blocking && (
        <div className="notice notice-warn">
          A session is already running for {blocking.class_name}.{" "}
          <Link to={`/teacher/sessions/${blocking.id}`}>Open it</Link> or end it before starting a manual sheet for that class.
        </div>
      )}
      {error && <div className="notice notice-error">{error}</div>}
      {classes !== null && classes.length === 0 && (
        <div className="card center-text empty">
          <p className="muted">Create a class first.</p>
          <Link className="btn btn-primary" to="/teacher/classes">Go to My Classes</Link>
        </div>
      )}
      {classes !== null && classes.length > 0 && (
        <div className="card narrow-card">
          <div className="form-field">
            <label htmlFor="mn-class">Class</label>
            <select id="mn-class" className="input" value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">Select class</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="mn-subject">Subject</label>
            <select id="mn-subject" className="input" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} disabled={!detail}>
              <option value="">{detail ? "Select subject" : "Select a class first"}</option>
              {detail?.subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
              ))}
            </select>
          </div>
          <button className="btn btn-primary" onClick={begin} disabled={busy}>{busy ? "Opening..." : "Open attendance sheet"}</button>
        </div>
      )}
    </div>
  );
}
