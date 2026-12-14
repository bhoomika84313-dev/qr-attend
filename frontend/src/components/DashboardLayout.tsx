import { useEffect, useState } from "react";
import { api } from "../api";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth, Role } from "../auth";
import { fullPath, navFor } from "../nav";
import Logo from "./Logo";

export default function DashboardLayout({ role }: { role: Role }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const items = navFor(role);

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      try {
        const r = await api<{ unread: number }>("/api/notifications/summary");
        if (!cancelled) setUnread(r.unread);
      } catch {
        // the badge is optional
      }
    }
    refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener("qrattend-notifications-changed", refresh);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("qrattend-notifications-changed", refresh);
    };
  }, []);

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  return (
    <div className="dash">
      <aside className={open ? "sidebar open" : "sidebar"}>
        <div className="sidebar-head">
          <Logo to="/" />
        </div>
        <div className="sidebar-role">{role === "teacher" ? "Teacher Portal" : "Student Portal"}</div>
        <nav className="sidebar-nav">
          {items.map((item) => (
            <NavLink
              key={item.label}
              to={fullPath(role, item)}
              end={item.path === ""}
              onClick={() => setOpen(false)}
              className={({ isActive }) => (isActive ? "side-link active" : "side-link")}
            >
              {item.label}
              {item.path === "notifications" && unread > 0 && <span className="nav-badge">{unread}</span>}
            </NavLink>
          ))}
          <button className="side-link logout-link" onClick={handleLogout}>Logout</button>
        </nav>
      </aside>
      {open && <div className="overlay" onClick={() => setOpen(false)} />}

      <div className="dash-main">
        <header className="topbar">
          <button className="menu-btn dark" onClick={() => setOpen(true)} aria-label="Open menu">Menu</button>
          <div className="topbar-user">
            <span className="avatar">{user?.full_name?.charAt(0).toUpperCase()}</span>
            <span className="topbar-name">{user?.full_name}</span>
          </div>
        </header>
        <div className="dash-content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
