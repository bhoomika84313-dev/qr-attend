import { FormEvent, useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { DAYS } from "../lib/format";
import type { ClassDetailData, ClassSummary, TimetableItem } from "../types";

export default function TeacherTimetable() {
  const [items, setItems] = useState<TimetableItem[] | null>(null);
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [detail, setDetail] = useState<ClassDetailData | null>(null);
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [day, setDay] = useState("0");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("10:00");
  const [room, setRoom] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      setItems(await api<TimetableItem[]>("/api/teacher/timetable"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
    api<ClassSummary[]>("/api/teacher/classes").then(setClasses).catch(() => setClasses([]));
  }, [load]);

  useEffect(() => {
    setSubjectId("");
    setDetail(null);
    if (!classId) return;
    api<ClassDetailData>(`/api/teacher/classes/${classId}`).then(setDetail).catch(() => setDetail(null));
  }, [classId]);

  async function add(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!classId || !subjectId) {
      setError("Select a class and a subject.");
      return;
    }
    if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(start) || !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(end)) {
      setError("Enter times like 09:30.");
      return;
    }
    try {
      await api("/api/teacher/timetable", {
        body: { class_id: Number(classId), subject_id: Number(subjectId), day_of_week: Number(day), start_time: start, end_time: end, room },
      });
      setMessage("Added to the timetable.");
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function remove(id: number) {
    if (!window.confirm("Remove this timetable entry?")) return;
    try {
      await api(`/api/teacher/timetable/${id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div>
      <h1 className="page-title">Timetable</h1>
      <form className="card" onSubmit={add} noValidate>
        <h2>Add a class slot</h2>
        <div className="form-grid">
          <div className="form-field">
            <label htmlFor="tt-class">Class</label>
            <select id="tt-class" className="input" value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">Select class</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="tt-subject">Subject</label>
            <select id="tt-subject" className="input" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} disabled={!detail}>
              <option value="">{detail ? "Select subject" : "Pick a class first"}</option>
              {detail?.subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="tt-day">Day</label>
            <select id="tt-day" className="input" value={day} onChange={(e) => setDay(e.target.value)}>
              {DAYS.map((d, i) => (
                <option key={d} value={i}>{d}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="tt-room">Room (optional)</label>
            <input id="tt-room" className="input" value={room} onChange={(e) => setRoom(e.target.value)} />
          </div>
          <div className="form-field">
            <label htmlFor="tt-start">Start time</label>
            <input id="tt-start" className="input" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div className="form-field">
            <label htmlFor="tt-end">End time</label>
            <input id="tt-end" className="input" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>
        {message && <div className="notice notice-ok">{message}</div>}
        {error && <div className="notice notice-error">{error}</div>}
        <button className="btn btn-primary" type="submit">Add to timetable</button>
      </form>

      {items !== null && items.length === 0 && (
        <div className="card center-text empty"><p className="muted">No timetable entries yet.</p></div>
      )}
      {items !== null && DAYS.map((d, index) => {
        const entries = items.filter((i) => i.day_of_week === index);
        if (entries.length === 0) return null;
        return (
          <section className="card" key={d}>
            <h2>{d}</h2>
            <ul className="plain-list">
              {entries.map((e) => (
                <li key={e.id}>
                  <span><strong>{e.start_time} - {e.end_time}</strong> {e.subject_name} <span className="muted">({e.class_name}{e.room ? `, ${e.room}` : ""})</span></span>
                  <button className="btn btn-danger btn-sm" onClick={() => remove(e.id)}>Remove</button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
