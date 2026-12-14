import { FormEvent, useEffect, useRef, useState } from "react";
import { api } from "../api";
import QrScanner from "../components/QrScanner";
import { getDeviceId, getPosition } from "../lib/device";
import type { Position } from "../lib/device";
import type { MarkResult } from "../types";

type Tab = "qr" | "session_id";

export default function StudentMark() {
  const [tab, setTab] = useState<Tab>("qr");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [result, setResult] = useState<MarkResult | null>(null);
  const [error, setError] = useState("");
  const [scanKey, setScanKey] = useState(0);
  const prefetch = useRef<{ time: number; promise: Promise<Position | null> } | null>(null);

  useEffect(() => {
    if (tab === "qr") prefetch.current = { time: Date.now(), promise: getPosition() };
  }, [tab, scanKey]);

  async function submit(method: Tab, sessionCode: string, token: string | null) {
    setError("");
    setResult(null);
    setBusy(true);
    setStage("Getting your location...");
    const ready = method === "qr" && prefetch.current && Date.now() - prefetch.current.time < 60000;
    const position = await (ready && prefetch.current ? prefetch.current.promise : getPosition());
    setStage("Marking attendance...");
    try {
      const r = await api<MarkResult>("/api/student/attendance/mark", {
        body: {
          method,
          session_code: sessionCode,
          token,
          device_id: getDeviceId(),
          latitude: position ? position.latitude : null,
          longitude: position ? position.longitude : null,
          accuracy: position ? position.accuracy : null,
          gps_unavailable: position === null,
        },
      });
      setResult(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setStage("");
    }
  }

  function handleScan(text: string) {
    const parts = text.trim().split(":");
    if (parts.length !== 3 || parts[0] !== "QRA1") {
      setError("This is not a QR-Attend code. Scan the code shown by your teacher.");
      return;
    }
    submit("qr", parts[1], parts[2]);
  }

  function handleManual(e: FormEvent) {
    e.preventDefault();
    if (!code.trim()) {
      setError("Enter the Session ID shown by your teacher.");
      return;
    }
    submit("session_id", code, null);
  }

  function reset() {
    setResult(null);
    setError("");
    setScanKey((k) => k + 1);
  }

  function chooseTab(next: Tab) {
    setTab(next);
    setResult(null);
    setError("");
  }

  return (
    <div>
      <h1 className="page-title">Mark Attendance</h1>

      {!window.isSecureContext && (
        <div className="notice notice-warn">
          Camera and location only work on a secure (https) connection or on localhost. On a phone, use the deployed https address.
        </div>
      )}

      <div className="card narrow-card">
        <div className="segmented">
          <button type="button" className={tab === "qr" ? "seg active" : "seg"} onClick={() => chooseTab("qr")}>Scan QR code</button>
          <button type="button" className={tab === "session_id" ? "seg active" : "seg"} onClick={() => chooseTab("session_id")}>Enter Session ID</button>
        </div>

        {busy && <div className="notice notice-info">{stage}</div>}

        {result && (
          <div className={result.status === "present" ? "notice notice-ok" : "notice notice-warn"}>
            <p><strong>{result.status === "present" ? "Attendance marked" : "Sent for teacher review"}</strong></p>
            <p>{result.subject_name} - {result.class_name}</p>
            <p>{result.message}</p>
          </div>
        )}
        {error && <div className="notice notice-error">{error}</div>}

        {tab === "qr" && !busy && !result && !error && <QrScanner key={scanKey} onResult={handleScan} />}
        {tab === "qr" && (result || error) && (
          <button className="btn btn-primary btn-block" onClick={reset}>{result ? "Scan another code" : "Try again"}</button>
        )}

        {tab === "session_id" && (
          <form onSubmit={handleManual} noValidate>
            <div className="form-field">
              <label htmlFor="sid">Session ID</label>
              <input id="sid" className="input code-input" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off" disabled={busy} />
            </div>
            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>Mark attendance</button>
          </form>
        )}

        <p className="hint">Allow location access when asked. Use the same phone each time; it is registered to your account.</p>
      </div>
    </div>
  );
}
