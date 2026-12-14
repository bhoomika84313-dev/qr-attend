import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";

export default function ConfirmDevice() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const started = useRef(false);
  const [status, setStatus] = useState<"loading" | "ok" | "error">(token ? "loading" : "error");
  const [message, setMessage] = useState(token ? "" : "This confirmation link is missing its token.");

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    api<{ message: string }>("/api/device/confirm", { body: { token }, auth: false })
      .then((r) => {
        setStatus("ok");
        setMessage(r.message);
      })
      .catch((e) => {
        setStatus("error");
        setMessage(e.message);
      });
  }, [token]);

  return (
    <div className="auth-page">
      <div className="card auth-card center-text">
        <h1>Device change</h1>
        {status === "loading" && <p className="muted">Confirming...</p>}
        {status === "ok" && <div className="notice notice-ok">{message}</div>}
        {status === "error" && <div className="notice notice-error">{message}</div>}
        <Link className="btn btn-primary" to="/login">Go to login</Link>
      </div>
    </div>
  );
}
