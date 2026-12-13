import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Role } from "../auth";

export default function ForgotPassword() {
  const [role, setRole] = useState<Role>("student");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError("Enter the email address you registered with.");
      return;
    }
    setBusy(true);
    try {
      const result = await api<{ message: string }>("/api/auth/forgot-password", {
        body: { role, email: email.trim() },
        auth: false,
      });
      setMessage(result.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="card auth-card">
        <h1>Forgot password</h1>
        <p className="muted">Enter your registered email and we will send a reset link.</p>

        <div className="segmented">
          <button type="button" className={role === "student" ? "seg active" : "seg"} onClick={() => setRole("student")}>Student</button>
          <button type="button" className={role === "teacher" ? "seg active" : "seg"} onClick={() => setRole("teacher")}>Teacher</button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-field">
            <label htmlFor="email">Email address</label>
            <input id="email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
          {error && <div className="notice notice-error">{error}</div>}
          {message && <div className="notice notice-ok">{message}</div>}
          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? "Sending..." : "Send reset link"}
          </button>
        </form>
        <p className="center-text switch-text">
          <Link to="/login">Back to login</Link>
        </p>
      </div>
    </div>
  );
}
