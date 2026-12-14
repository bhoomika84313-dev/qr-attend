import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";

interface TeacherData {
  total_classes: number;
  total_students: number;
  total_subjects: number;
  sessions_conducted: number;
  todays_attendance: number;
  average_attendance: number | null;
  recent_sessions: {
    id: number;
    class_name: string;
    subject_name: string;
    method: string;
    status: string;
    started_at: string;
    present: number;
    enrolled: number;
  }[];
  low_attendance_alerts: { student_id: number; name: string; usn: string; subject_name: string; percentage: number }[];
}

export default function TeacherDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<TeacherData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<TeacherData>("/api/teacher/dashboard")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  const stats: [string, string][] = data
    ? [
        ["Total Classes", String(data.total_classes)],
        ["Total Students", String(data.total_students)],
        ["Total Subjects", String(data.total_subjects)],
        ["Sessions Conducted", String(data.sessions_conducted)],
        ["Today's Attendance", String(data.todays_attendance)],
        ["Average Attendance", data.average_attendance === null ? "No data yet" : `${data.average_attendance}%`],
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
          <h2>Recent Attendance Sessions</h2>
          {data && data.recent_sessions.length === 0 && (
            <p className="muted">No sessions yet. They will appear here after you take attendance.</p>
          )}
          {data && data.recent_sessions.length > 0 && (
            <ul className="plain-list">
              {data.recent_sessions.map((s) => (
                <li key={s.id}>
                  <span>
                    <Link to={`/teacher/sessions/${s.id}`}><strong>{s.class_name}</strong></Link>{" "}
                    <span className="muted">{s.subject_name}, {new Date(s.started_at).toLocaleString()}</span>
                  </span>
                  <span>{s.present} / {s.enrolled}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h2>Low Attendance Alerts</h2>
          {data && data.low_attendance_alerts.length === 0 && (
            <p className="muted">No alerts. Students below the attendance limit will be listed here.</p>
          )}
          {data && data.low_attendance_alerts.length > 0 && (
            <>
              <ul className="plain-list">
                {data.low_attendance_alerts.map((a) => (
                  <li key={`${a.student_id}-${a.subject_name}`}>
                    <span><strong>{a.name}</strong> <span className="muted">{a.usn}, {a.subject_name}</span></span>
                    <span className="low-pct">{a.percentage}%</span>
                  </li>
                ))}
              </ul>
              <Link to="/teacher/alerts">See all alerts</Link>
            </>
          )}
        </section>
      </div>

      <section className="card">
        <h2>Quick Actions</h2>
        <div className="action-row">
          <Link className="btn btn-primary" to="/teacher/classes">My Classes</Link>
          <Link className="btn btn-primary" to="/teacher/qr-attendance">Create Attendance Session</Link>
          <Link className="btn btn-outline" to="/teacher/records">Student Records</Link>
          <Link className="btn btn-outline" to="/teacher/profile">Profile</Link>
        </div>
      </section>
    </div>
  );
}
