import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { api } from "../api";

interface QrResponse {
  payload: string;
  seconds_left: number;
  refresh_seconds: number;
}

export default function QrDisplay({ sessionId, active }: { sessionId: number; active: boolean }) {
  const [src, setSrc] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [refresh, setRefresh] = useState(5);
  const [error, setError] = useState("");
  const lastPayload = useRef("");

  useEffect(() => {
    if (!active) return;
    let cancelled = false;

    async function fetchQr() {
      try {
        const r = await api<QrResponse>(`/api/teacher/sessions/${sessionId}/qr`);
        if (cancelled) return;
        setError("");
        setSecondsLeft(r.seconds_left);
        setRefresh(r.refresh_seconds);
        if (r.payload !== lastPayload.current) {
          lastPayload.current = r.payload;
          const url = await QRCode.toDataURL(r.payload, { width: 440, margin: 2, errorCorrectionLevel: "M" });
          if (!cancelled) setSrc(url);
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    }

    fetchQr();
    const poll = setInterval(fetchQr, 1000);
    const tick = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => {
      cancelled = true;
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [sessionId, active]);

  if (!active) {
    return <div className="qr-box qr-paused">QR code hidden while the session is not running.</div>;
  }

  return (
    <div className="qr-wrap">
      <div className="qr-box">{src ? <img src={src} alt="Attendance QR code" /> : <span className="muted">Creating QR code...</span>}</div>
      <div className="timer-track" aria-hidden="true">
        <span style={{ width: `${(secondsLeft / refresh) * 100}%` }} />
      </div>
      <p className="qr-timer">New code in {secondsLeft}s</p>
      {error && <div className="notice notice-error">{error}</div>}
    </div>
  );
}
