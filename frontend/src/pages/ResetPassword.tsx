import { FormEvent, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import PasswordInput from "../components/PasswordInput";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setError("Password must be at least 8 characters with a letter and a number.");
      return;
    }
    if (password !== confirm) {
      setError("Password and confirm password do not match.");
      return;
    }
    setBusy(true);
    try {
      await api("/api/auth/reset-password", {
        body: { token, password, confirm_password: confirm },
        auth: false,
      });
      setDone(true);
      setTimeout(() => navigate("/login"), 2500);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="auth-page">
        <div className="card auth-card center-text">
          <h1>Invalid link</h1>
          <p className="muted">This reset link is missing its token. Request a new one.</p>
          <Link className="btn btn-primary" to="/forgot-password">Request new link</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div className="card auth-card">
        <h1>Set a new password</h1>
        {done ? (
          <div className="notice notice-ok">Password changed. Taking you to the login page...</div>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <div className="form-field">
              <label htmlFor="password">New password</label>
              <PasswordInput id="password" value={password} onChange={setPassword} autoComplete="new-password" />
            </div>
            <div className="form-field">
              <label htmlFor="confirm">Confirm new password</label>
              <PasswordInput id="confirm" value={confirm} onChange={setConfirm} autoComplete="new-password" />
            </div>
            {error && <div className="notice notice-error">{error}</div>}
            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
              {busy ? "Saving..." : "Change password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
