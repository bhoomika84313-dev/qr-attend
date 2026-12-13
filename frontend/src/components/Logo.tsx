import { Link } from "react-router-dom";

export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#FFFFFF" />
      <rect x="12" y="12" width="16" height="16" rx="3" fill="none" stroke="#468FB5" strokeWidth="5" />
      <rect x="36" y="12" width="16" height="16" rx="3" fill="none" stroke="#468FB5" strokeWidth="5" />
      <rect x="12" y="36" width="16" height="16" rx="3" fill="none" stroke="#468FB5" strokeWidth="5" />
      <rect x="38" y="38" width="6" height="6" fill="#FFB84D" />
      <rect x="46" y="46" width="6" height="6" fill="#FFB84D" />
    </svg>
  );
}

export default function Logo({ to = "/" }: { to?: string }) {
  return (
    <Link to={to} className="logo" aria-label="QR-Attend home">
      <LogoMark />
      <span className="logo-text">
        <strong>QR-Attend</strong>
        <small>Smart Attendance Management System</small>
      </span>
    </Link>
  );
}
