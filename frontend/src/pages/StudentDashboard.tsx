import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";

interface StudentData {
  overall_percentage: number | null;
  enrolled_classes: number;
  total_classes: number;
  classes_attended: number;
  classes_missed: number;
  todays_status: string | null;
  subjects: {
    id: number;
    name: string;
    code: string;
    class_name: string;
    attended: number;
    total: number;
    percentage: number | null;
  }[];
  recent_activity: { subject_name: string; status: string; method: string; marked_at: string }[];
  warnings: { subject_name: string; percentage: number }[];
}

export default function StudentDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<StudentData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<StudentData>("/api/student/dashboard")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  const stats: [string, string][] = data
    ? [
        ["Overall Attendance", data.overall_percentage === null ? "No data yet" : `${data.overall_percentage}%`],
        ["Enrolled Classes", String(data.enrolled_classes)],
        ["Total Classes", String(data.total_classes)],
        ["Classes Attended", String(data.classes_attended)],
        ["Classes Missed", String(data.classes_missed)],
        ["Today's Status", data.todays_status ?? "No class marked"],
      ]
    : [];

  return (
    <div>
      <h1 className="page-title">Welcome, {user?.full_name}</h1>
      {user && !user.is_verified && (
        <div className="notice notice-warn">Your email address is not verified yet. Check your inbox for the verification link.</div>
      )}
      {error && <div className="notice notice-error">{error}</div>}

      <div className="stat-grid">
        {stats.map(([label, value]) => (
          <div className="stat" key={label}>
            <span className="stat-label">{label}</span>
            <strong className="stat-value">{value}</strong>
          </div>
        ))}
      </div>

      <div className="two-col">
        <section className="card">
          <h2>Subject-Wise Attendance</h2>
          {data && data.subjects.length === 0 && (
            <p className="muted">Your subjects will appear here once you join a class.</p>
          )}
          {data && data.subjects.length > 0 && (
            <ul className="plain-list">
              {data.subjects.map((s) => (
                <li key={s.id}>
                  <span><strong>{s.name}</strong> <span className="muted">({s.code}, {s.class_name})</span></span>
                  <span className={s.percentage !== null && s.percentage < 75 ? "low-pct" : ""}>
                    {s.percentage === null ? <span className="muted">No attendance yet</span> : `${s.percentage}% (${s.attended}/${s.total})`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h2>Recent Attendance Activity</h2>
          {data && data.recent_activity.length === 0 && <p className="muted">No attendance recorded yet.</p>}
          {data && data.recent_activity.length > 0 && (
            <ul className="plain-list">
              {data.recent_activity.map((a, i) => (
                <li key={i}>
                  <span><strong>{a.subject_name}</strong> <span className="muted">{new Date(a.marked_at).toLocaleString()}</span></span>
                  <span className={`badge ${a.status === "present" ? "badge-ok" : a.status === "late" ? "badge-warn" : a.status === "pending" ? "badge-review" : "badge-bad"}`}>
                    {a.status === "pending" ? "needs review" : a.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="two-col">
        <section className="card">
          <h2>Low Attendance Warnings</h2>
          {data && data.warnings.length === 0 && <p className="muted">No warnings.</p>}
          {data && data.warnings.length > 0 && (
            <ul className="plain-list">
              {data.warnings.map((w) => (
                <li key={w.subject_name}>
                  <span>{w.subject_name}</span>
                  <span className="low-pct">{w.percentage}%</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h2>Quick Actions</h2>
          <div className="action-row">
            <Link className="btn btn-primary" to="/student/classes">My Classes</Link>
            <Link className="btn btn-primary" to="/student/mark-attendance">Mark Attendance</Link>
            <Link className="btn btn-outline" to="/student/calculator">Shortage Calculator</Link>
            <Link className="btn btn-outline" to="/student/profile">Profile</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
