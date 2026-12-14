import { useAuth } from "../auth";
import DeviceCard from "../components/DeviceCard";

export default function Profile() {
  const { user } = useAuth();
  if (!user) return null;

  const rows: [string, string][] = [
    ["Full name", user.full_name],
    [user.role === "teacher" ? "Teacher ID" : "USN / Student ID", (user.role === "teacher" ? user.teacher_id : user.usn) ?? ""],
    ["Email", user.email],
    ["Phone", user.phone],
    ["Department", user.department],
  ];
  if (user.role === "student") {
    rows.push(["Semester", String(user.semester ?? "")], ["Section", user.section ?? ""]);
  }
  rows.push(["Member since", new Date(user.created_at).toLocaleDateString()]);

  return (
    <div>
      <h1 className="page-title">Profile</h1>
      <div className="card">
        <dl className="profile-list">
          {rows.map(([label, value]) => (
            <div key={label} className="profile-row">
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
          <div className="profile-row">
            <dt>Email status</dt>
            <dd>
              <span className={user.is_verified ? "badge badge-ok" : "badge badge-warn"}>
                {user.is_verified ? "Verified" : "Not verified"}
              </span>
            </dd>
          </div>
        </dl>
      </div>
      {user.role === "student" && <DeviceCard />}
    </div>
  );
}
