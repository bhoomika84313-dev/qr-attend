import { useEffect, useState } from "react";
import { api } from "../api";
import { pct } from "../lib/format";
import type { SubjectStat } from "../types";

export default function StudentSubjectWise() {
  const [subjects, setSubjects] = useState<SubjectStat[] | null>(null);
  const [threshold, setThreshold] = useState("75");
  const [error, setError] = useState("");

  useEffect(() => {
    const value = Number(threshold);
    if (!Number.isInteger(value) || value < 1 || value > 99) {
      setError("Required attendance must be a whole number between 1 and 99.");
      return;
    }
    let cancelled = false;
    api<{ subjects: SubjectStat[] }>(`/api/student/subject-wise?threshold=${value}`)
      .then((r) => {
        if (!cancelled) {
          setSubjects(r.subjects);
          setError("");
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [threshold]);

  return (
    <div>
      <h1 className="page-title">Subject-Wise Attendance</h1>
      <div className="toolbar">
        <label className="inline-label" htmlFor="threshold">Required attendance (%)</label>
        <input id="threshold" className="input narrow-input" inputMode="numeric" value={threshold} onChange={(e) => setThreshold(e.target.value)} />
      </div>
      {error && <div className="notice notice-error">{error}</div>}
      {subjects !== null && subjects.length === 0 && (
        <div className="card center-text empty"><p className="muted">Join a class to see your subjects here.</p></div>
      )}
      <div className="class-grid">
        {subjects?.map((s) => {
          const low = s.percentage !== null && s.percentage < Number(threshold);
          return (
            <article className="card class-card" key={s.subject_id}>
              <h2>{s.name}</h2>
              <p className="muted">{s.class_name} ({s.code})</p>
              <div className={low ? "big-pct low-pct" : "big-pct"}>{pct(s.percentage)}</div>
              <div className="bar-track" aria-hidden="true">
                <span className={low ? "bar-fill bar-low" : "bar-fill"} style={{ width: `${s.percentage ?? 0}%` }} />
              </div>
              <p>{s.attended} attended of {s.total} classes ({s.late} late, {s.absent} absent)</p>
              {s.total === 0 && <p className="muted">No classes held yet.</p>}
              {s.total > 0 && low && <p className="low-pct">Attend the next {s.classes_to_attend} class{s.classes_to_attend === 1 ? "" : "es"} in a row to reach {threshold}%.</p>}
              {s.total > 0 && !low && <p>You can miss {s.can_miss} more class{s.can_miss === 1 ? "" : "es"} and stay at {threshold}% or above.</p>}
            </article>
          );
        })}
      </div>
    </div>
  );
}
