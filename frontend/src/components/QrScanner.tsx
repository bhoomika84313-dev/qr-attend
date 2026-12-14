import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";

export default function QrScanner({ onResult }: { onResult: (text: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handlerRef = useRef(onResult);
  const doneRef = useRef(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  handlerRef.current = onResult;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let cancelled = false;

    async function start() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError("Camera is not available here. Open the website over a secure (https) connection in your phone's browser.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      } catch {
        setError("Could not open the camera. Allow camera access for this site in your browser settings and try again.");
        return;
      }
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        // autoplay may be blocked until the first frame
      }
      setReady(true);

      timer = window.setInterval(() => {
        const canvas = canvasRef.current;
        if (!canvas || doneRef.current || video.videoWidth === 0) return;
        const scale = Math.min(1, 640 / video.videoWidth);
        const w = Math.round(video.videoWidth * scale);
        const h = Math.round(video.videoHeight * scale);
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, w, h);
        const image = ctx.getImageData(0, 0, w, h);
        const code = jsQR(image.data, w, h, { inversionAttempts: "dontInvert" });
        if (code && code.data) {
          doneRef.current = true;
          handlerRef.current(code.data);
        }
      }, 250);
    }

    start();
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (error) return <div className="notice notice-error">{error}</div>;

  return (
    <div className="scanner">
      <video ref={videoRef} playsInline muted />
      <canvas ref={canvasRef} hidden />
      <div className="scan-frame" />
      {!ready && <p className="muted center-text">Starting camera...</p>}
    </div>
  );
}
