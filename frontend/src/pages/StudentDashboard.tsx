import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";

interface StudentData {
  overall_percentage: number | null;
  total_classes: number;
  classes_attended: number;
  classes_missed: number;
  todays_status: string | null;
  subjects: unknown[];
  recent_activity: unknown[];
  warnings: unknown[];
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
            <p className="muted">Your subjects will appear here once a teacher enrols you in a class.</p>
          )}
        </section>
        <section className="card">
          <h2>Recent Attendance Activity</h2>
          {data && data.recent_activity.length === 0 && <p className="muted">No attendance recorded yet.</p>}
        </section>
      </div>

      <div className="two-col">
        <section className="card">
          <h2>Low Attendance Warnings</h2>
          {data && data.warnings.length === 0 && <p className="muted">No warnings.</p>}
        </section>
        <section className="card">
          <h2>Quick Actions</h2>
          <div className="action-row">
            <Link className="btn btn-primary" to="/student/mark-attendance">Mark Attendance</Link>
            <Link className="btn btn-outline" to="/student/calculator">Shortage Calculator</Link>
            <Link className="btn btn-outline" to="/student/profile">Profile</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
