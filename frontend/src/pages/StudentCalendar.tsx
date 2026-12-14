import { useEffect, useState } from "react";
import { api } from "../api";

interface DayEntry {
  subject_name: string;
  status: string;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export default function StudentCalendar() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [days, setDays] = useState<Record<string, DayEntry[]>>({});
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api<{ days: Record<string, DayEntry[]> }>(`/api/student/calendar?year=${year}&month=${month}`)
      .then((r) => {
        if (!cancelled) {
          setDays(r.days);
          setError("");
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [year, month]);

  function shift(delta: number) {
    let m = month + delta;
    let y = year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setMonth(m);
    setYear(y);
    setSelected("");
  }

  const offset = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const count = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  const todayKey = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const detail = selected ? days[selected] ?? [] : [];

  return (
    <div>
      <h1 className="page-title">Attendance Calendar</h1>
      {error && <div className="notice notice-error">{error}</div>}
      <div className="card">
        <div className="cal-head">
          <button className="btn btn-outline btn-sm" onClick={() => shift(-1)}>Previous</button>
          <h2>{MONTHS[month - 1]} {year}</h2>
          <button className="btn btn-outline btn-sm" onClick={() => shift(1)}>Next</button>
        </div>
        <div className="cal-grid">
          {WEEK.map((w) => (
            <div className="cal-dow" key={w}>{w}</div>
          ))}
          {cells.map((d, i) => {
            if (d === null) return <div key={`e${i}`} className="cal-cell cal-empty" />;
            const key = `${year}-${pad(month)}-${pad(d)}`;
            const entries = days[key] ?? [];
            return (
              <button
                type="button"
                key={key}
                className={`cal-cell${key === todayKey ? " cal-today" : ""}${key === selected ? " cal-selected" : ""}`}
                onClick={() => setSelected(key)}
                aria-label={`${d} ${MONTHS[month - 1]}, ${entries.length} records`}
              >
                <span className="cal-num">{d}</span>
                <span className="cal-dots">
                  {entries.map((e, j) => (
                    <span key={j} className={`dot dot-${e.status}`} title={`${e.subject_name}: ${e.status}`} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <div className="legend">
          <span><span className="dot dot-present" /> Present</span>
          <span><span className="dot dot-late" /> Late</span>
          <span><span className="dot dot-absent" /> Absent</span>
          <span><span className="dot dot-pending" /> Needs review</span>
        </div>
      </div>
      {selected && (
        <div className="card">
          <h2>{selected}</h2>
          {detail.length === 0 ? (
            <p className="muted">No classes recorded on this day.</p>
          ) : (
            <ul className="plain-list">
              {detail.map((e, i) => (
                <li key={i}>
                  <span>{e.subject_name}</span>
                  <span className={`badge ${e.status === "present" ? "badge-ok" : e.status === "late" ? "badge-warn" : e.status === "pending" ? "badge-review" : "badge-bad"}`}>
                    {e.status === "pending" ? "needs review" : e.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
