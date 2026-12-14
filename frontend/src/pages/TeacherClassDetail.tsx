import { FormEvent, useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import ClassForm from "../components/ClassForm";
import type { ClassDetailData, ClassPayload } from "../types";

export default function TeacherClassDetail() {
  const { classId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<ClassDetailData | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState(false);

  const [subjectName, setSubjectName] = useState("");
  const [subjectCode, setSubjectCode] = useState("");
  const [usn, setUsn] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await api<ClassDetailData>(`/api/teacher/classes/${classId}`));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [classId]);

  useEffect(() => {
    load();
  }, [load]);

  async function run(action: () => Promise<unknown>, success: string) {
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(success);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function saveClass(payload: ClassPayload) {
    await api(`/api/teacher/classes/${classId}`, { method: "PUT", body: payload });
    setEditing(false);
    setMessage("Class updated.");
    await load();
  }

  function addSubject(e: FormEvent) {
    e.preventDefault();
    if (!subjectName.trim() || !subjectCode.trim()) {
      setError("Enter both a subject name and a subject code.");
      return;
    }
    run(async () => {
      await api(`/api/teacher/classes/${classId}/subjects`, { body: { name: subjectName, code: subjectCode } });
      setSubjectName("");
      setSubjectCode("");
    }, "Subject added.");
  }

  function addStudent(e: FormEvent) {
    e.preventDefault();
    if (!usn.trim()) {
      setError("Enter the student's USN.");
      return;
    }
    run(async () => {
      await api(`/api/teacher/classes/${classId}/students`, { body: { usn } });
      setUsn("");
    }, "Student added to the class.");
  }

  function removeStudent(studentId: number, name: string) {
    if (!window.confirm(`Remove ${name} from this class?`)) return;
    run(() => api(`/api/teacher/classes/${classId}/students/${studentId}`, { method: "DELETE" }), "Student removed.");
  }

  function removeSubject(subjectId: number, name: string) {
    if (!window.confirm(`Delete the subject ${name}?`)) return;
    run(() => api(`/api/teacher/subjects/${subjectId}`, { method: "DELETE" }), "Subject deleted.");
  }

  function regenerate() {
    if (!window.confirm("Create a new invite code? The old code will stop working.")) return;
    run(() => api(`/api/teacher/classes/${classId}/regenerate-code`, { method: "POST", body: {} }), "New invite code created.");
  }

  function toggleInvites() {
    if (!data) return;
    run(
      () => api(`/api/teacher/classes/${classId}/invites`, { body: { open: !data.invites_open } }),
      data.invites_open ? "Joining with the invite code is now closed." : "Joining with the invite code is now open."
    );
  }

  async function copyCode() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.invite_code);
      setMessage("Invite code copied.");
    } catch {
      setMessage("Could not copy automatically. Select the code and copy it.");
    }
  }

  async function deleteClass() {
    if (!window.confirm("Delete this class with all its subjects and student links? This cannot be undone.")) return;
    try {
      await api(`/api/teacher/classes/${classId}`, { method: "DELETE" });
      navigate("/teacher/classes");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!data) {
    return (
      <div>
        <Link to="/teacher/classes">Back to classes</Link>
        {error ? <div className="notice notice-error">{error}</div> : <p className="muted">Loading...</p>}
      </div>
    );
  }

  return (
    <div>
      <Link to="/teacher/classes">Back to classes</Link>
      <h1 className="page-title top-gap">{data.name}</h1>
      <p className="muted">
        {data.department} - Semester {data.semester}, Section {data.section}
      </p>

      {message && <div className="notice notice-ok">{message}</div>}
      {error && <div className="notice notice-error">{error}</div>}

      <section className="card">
        <h2>Invite code</h2>
        <p className="muted">Students enter this code under My Classes to join. You can also add students by USN below.</p>
        <div className="code-row">
          <span className="code-box">{data.invite_code}</span>
          <button className="btn btn-outline btn-sm" onClick={copyCode}>Copy</button>
          <button className="btn btn-outline btn-sm" onClick={regenerate}>New code</button>
          <button className="btn btn-outline btn-sm" onClick={toggleInvites}>
            {data.invites_open ? "Close joining" : "Open joining"}
          </button>
          <span className={data.invites_open ? "badge badge-ok" : "badge badge-warn"}>
            {data.invites_open ? "Joining open" : "Joining closed"}
          </span>
        </div>
      </section>

      <section className="card">
        <div className="page-head">
          <h2>Class details</h2>
          {!editing && <button className="btn btn-outline btn-sm" onClick={() => setEditing(true)}>Edit</button>}
        </div>
        {editing ? (
          <ClassForm initial={data} submitLabel="Save changes" onSubmit={saveClass} onCancel={() => setEditing(false)} />
        ) : (
          <p className="muted">
            Classroom location:{" "}
            {data.latitude !== null && data.longitude !== null
              ? `${data.latitude}, ${data.longitude} (radius ${data.radius_m} m)`
              : "not set"}
          </p>
        )}
      </section>

      <section className="card">
        <h2>Subjects ({data.subjects.length})</h2>
        <form className="inline-form" onSubmit={addSubject} noValidate>
          <input className="input" placeholder="Subject name" value={subjectName} onChange={(e) => setSubjectName(e.target.value)} aria-label="Subject name" />
          <input className="input" placeholder="Code" value={subjectCode} onChange={(e) => setSubjectCode(e.target.value)} aria-label="Subject code" />
          <button className="btn btn-primary" type="submit">Add subject</button>
        </form>
        {data.subjects.length === 0 ? (
          <p className="muted">No subjects yet.</p>
        ) : (
          <ul className="plain-list">
            {data.subjects.map((s) => (
              <li key={s.id}>
                <span><strong>{s.name}</strong> <span className="muted">({s.code})</span></span>
                <button className="btn btn-danger btn-sm" onClick={() => removeSubject(s.id, s.name)}>Delete</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Students ({data.students.length})</h2>
        <form className="inline-form" onSubmit={addStudent} noValidate>
          <input className="input" placeholder="Student USN" value={usn} onChange={(e) => setUsn(e.target.value)} aria-label="Student USN" />
          <button className="btn btn-primary" type="submit">Add student</button>
        </form>
        {data.students.length === 0 ? (
          <p className="muted">No students yet. Add by USN or share the invite code.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>USN</th>
                  <th>Email</th>
                  <th>Joined by</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data.students.map((s) => (
                  <tr key={s.student_id}>
                    <td>{s.full_name}</td>
                    <td>{s.usn}</td>
                    <td>{s.email}</td>
                    <td>{s.source === "invite_code" ? "Invite code" : "Added by you"}</td>
                    <td>
                      <button className="btn btn-danger btn-sm" onClick={() => removeStudent(s.student_id, s.full_name)}>Remove</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card danger-zone">
        <h2>Delete class</h2>
        <p className="muted">Removes the class, its subjects and its student links.</p>
        <button className="btn btn-danger" onClick={deleteClass}>Delete this class</button>
      </section>
    </div>
  );
}
