export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function fmtDate(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleDateString() : "";
}

export function fmtDateTime(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleString() : "";
}

export function methodLabel(method: string): string {
  if (method === "qr") return "QR";
  if (method === "session_id") return "Session ID";
  return "Manual";
}

export function pct(value: number | null | undefined): string {
  return value === null || value === undefined ? "-" : `${value}%`;
}
