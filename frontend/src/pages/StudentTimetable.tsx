import { useEffect, useState } from "react";
import { api } from "../api";
import { DAYS } from "../lib/format";
import type { TimetableItem } from "../types";

export default function StudentTimetable() {
  const [items, setItems] = useState<TimetableItem[] | null>(null);
  const [error, setError] = useState("");
  const todayIndex = (new Date().getDay() + 6) % 7;

  useEffect(() => {
    api<TimetableItem[]>("/api/student/timetable").then(setItems).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <h1 className="page-title">Timetable</h1>
      {error && <div className="notice notice-error">{error}</div>}
      {items !== null && items.length === 0 && (
        <div className="card center-text empty"><p className="muted">Your teachers have not added a timetable yet.</p></div>
      )}
      {items !== null && items.length > 0 && DAYS.map((day, index) => {
        const entries = items.filter((i) => i.day_of_week === index);
        if (entries.length === 0) return null;
        return (
          <section className={index === todayIndex ? "card today-card" : "card"} key={day}>
            <h2>{day}{index === todayIndex ? " (today)" : ""}</h2>
            <ul className="plain-list">
              {entries.map((e) => (
                <li key={e.id}>
                  <span><strong>{e.start_time} - {e.end_time}</strong> {e.subject_name} <span className="muted">({e.class_name}, {e.teacher_name})</span></span>
                  <span className="muted">{e.room}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
