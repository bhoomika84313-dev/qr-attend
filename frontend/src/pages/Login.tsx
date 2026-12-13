import { FormEvent, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { homePathFor, Role, useAuth } from "../auth";
import PasswordInput from "../components/PasswordInput";

export default function Login() {
  const { login, notice, clearNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? {}) as { registered?: boolean; verification?: boolean; role?: Role };

  const [role, setRole] = useState<Role>(state.role ?? "student");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    clearNotice();
    if (!identifier.trim() || !password) {
      setError("Enter your ID or email and your password.");
      return;
    }
    setBusy(true);
    try {
      const user = await login(role, identifier, password, remember);
      navigate(homePathFor(user.role), { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const idLabel = role === "teacher" ? "Email or Teacher ID" : "Email or USN";

  return (
    <div className="auth-page">
      <div className="card auth-card">
        <h1>Login</h1>
        <p className="muted">Log in with the account you registered.</p>

        {state.registered && (
          <div className="notice notice-ok">
            Registration successful. Please log in.
            {state.verification && " Verify your email first using the link we sent you."}
          </div>
        )}
        {notice && <div className="notice notice-warn">{notice}</div>}

        <div className="segmented" role="tablist" aria-label="Account type">
          <button type="button" className={role === "student" ? "seg active" : "seg"} onClick={() => setRole("student")}>Student</button>
          <button type="button" className={role === "teacher" ? "seg active" : "seg"} onClick={() => setRole("teacher")}>Teacher</button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-field">
            <label htmlFor="identifier">{idLabel}</label>
            <input
              id="identifier"
              className="input"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoComplete="username"
            />
          </div>
          <div className="form-field">
            <label htmlFor="password">Password</label>
            <PasswordInput id="password" value={password} onChange={setPassword} autoComplete="current-password" />
          </div>
          <div className="row-between">
            <label className="check">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              Remember me
            </label>
            <Link to="/forgot-password">Forgot password?</Link>
          </div>
          {error && <div className="notice notice-error">{error}</div>}
          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? "Logging in..." : "Login"}
          </button>
        </form>

        <p className="center-text switch-text">
          New to QR-Attend? <Link to="/register">Register now</Link>
        </p>
      </div>
    </div>
  );
}
