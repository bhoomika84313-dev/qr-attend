import { Link, useParams } from "react-router-dom";
import { Role } from "../auth";
import { navFor } from "../nav";

export default function ComingSoon({ role }: { role: Role }) {
  const { section } = useParams();
  const item = navFor(role).find((n) => n.path === section);
  const base = role === "teacher" ? "/teacher" : "/student";

  if (!item) {
    return (
      <div className="card center-text">
        <h2>Page not found</h2>
        <Link className="btn btn-primary" to={base}>Back to dashboard</Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">{item.label}</h1>
      <div className="card center-text empty">
        <h2>Not built yet</h2>
        <p className="muted">
          This feature is planned for {item.part ?? "a later part"} of the build. Your account, login and dashboard
          already work.
        </p>
        <Link className="btn btn-primary" to={base}>Back to dashboard</Link>
      </div>
    </div>
  );
}
