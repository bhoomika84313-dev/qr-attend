import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth, Role } from "../auth";
import { fullPath, navFor } from "../nav";
import Logo from "./Logo";

export default function DashboardLayout({ role }: { role: Role }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const items = navFor(role);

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
