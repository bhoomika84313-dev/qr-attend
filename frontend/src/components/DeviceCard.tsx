import { useEffect, useState } from "react";
import { api } from "../api";

interface DeviceInfo {
  registered: boolean;
  label: string;
  registered_at: string | null;
}

export default function DeviceCard() {
  const [info, setInfo] = useState<DeviceInfo | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<DeviceInfo>("/api/student/device").then(setInfo).catch((e) => setError(e.message));
  }, []);

  async function requestChange() {
    setMessage("");
    setError("");
    setBusy(true);
    try {
      const r = await api<{ message: string }>("/api/student/device/change-request", { body: {} });
      setMessage(r.message);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <h2>My attendance device</h2>
      {info && !info.registered && (
        <p className="muted">No device registered yet. The phone you use the first time you mark attendance becomes your registered device.</p>
      )}
      {info && info.registered && (
        <p>
          <strong>{info.label}</strong>
          <span className="muted"> - registered {info.registered_at ? new Date(info.registered_at).toLocaleDateString() : ""}</span>
        </p>
      )}
      {info && info.registered && (
        <button className="btn btn-outline" onClick={requestChange} disabled={busy}>
          {busy ? "Sending..." : "Request device change"}
        </button>
      )}
      {message && <div className="notice notice-ok">{message}</div>}
      {error && <div className="notice notice-error">{error}</div>}
    </div>
  );
}
