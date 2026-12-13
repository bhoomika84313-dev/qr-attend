import { useState } from "react";
import { Link, Outlet, useNavigate } from "react-router-dom";
import { homePathFor, useAuth } from "../auth";
import Logo from "./Logo";

export default function PublicLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  async function handleLogout() {
    close();
    await logout();
    navigate("/");
  }

  return (
    <div className="public-shell">
      <header className="navbar">
        <div className="container navbar-inner">
          <Logo />
          <button className="menu-btn" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu" aria-expanded={open}>
            {open ? "Close" : "Menu"}
          </button>
          <nav className={open ? "nav-links open" : "nav-links"}>
            <Link to="/" onClick={close}>Home</Link>
            <Link to="/#about" onClick={close}>About</Link>
            <Link to="/#features" onClick={close}>Features</Link>
            <Link to="/#contact" onClick={close}>Contact</Link>
            {user ? (
              <>
                <Link className="btn btn-accent" to={homePathFor(user.role)} onClick={close}>Go to Dashboard</Link>
                <button className="btn btn-light" onClick={handleLogout}>Logout</button>
              </>
            ) : (
              <>
                <Link className="btn btn-light" to="/login" onClick={close}>Login</Link>
                <Link className="btn btn-accent" to="/register" onClick={close}>Get Started</Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="public-main">
        <Outlet />
      </main>

      <footer className="footer" id="contact">
        <div className="container footer-grid">
          <div>
            <h3>QR-Attend</h3>
            <p>Smart Attendance Management System. Software-only attendance for teachers and students.</p>
          </div>
          <div>
            <h4>Quick links</h4>
            <Link to="/">Home</Link>
            <Link to="/#features">Features</Link>
            <Link to="/login">Login</Link>
            <Link to="/register">Register</Link>
          </div>
          <div>
            <h4>Contact</h4>
            <a href="mailto:support@qr-attend.example">support@qr-attend.example</a>
            <span>Monday to Friday, 9 AM to 5 PM</span>
          </div>
        </div>
        <div className="container footer-bottom">QR-Attend. All rights reserved.</div>
      </footer>
    </div>
  );
}
