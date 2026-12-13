import { useState } from "react";

export default function ShortageCalculator() {
  const [attended, setAttended] = useState("");
  const [total, setTotal] = useState("");
  const [target, setTarget] = useState("75");
  const [result, setResult] = useState<string[] | null>(null);
  const [error, setError] = useState("");

  function calculate() {
    setError("");
    setResult(null);
    const a = Number(attended);
    const t = Number(total);
    const p = Number(target);
    if (attended === "" || total === "" || target === "") return setError("Fill in all three fields.");
    if (![a, t, p].every(Number.isFinite) || a < 0 || t <= 0) return setError("Enter valid numbers.");
    if (a > t) return setError("Classes attended cannot be more than total classes.");
    if (p <= 0 || p >= 100) return setError("Target must be between 1 and 99.");

    const current = (a / t) * 100;
    const lines = [`Current attendance: ${current.toFixed(2)}%`];
    if (current >= p) {
      const canMiss = Math.floor((a * 100) / p - t);
      lines.push(`You are above ${p}%. You can miss up to ${canMiss} more class${canMiss === 1 ? "" : "es"} and stay at or above ${p}%.`);
    } else {
      const need = Math.ceil((p * t - 100 * a) / (100 - p));
      lines.push(`You are below ${p}%. Attend the next ${need} class${need === 1 ? "" : "es"} in a row to reach ${p}%.`);
    }
    setResult(lines);
  }

  return (
    <div>
      <h1 className="page-title">Attendance Shortage Calculator</h1>
      <div className="card calc-card">
        <div className="form-field">
          <label htmlFor="attended">Classes attended</label>
          <input id="attended" className="input" type="number" min="0" value={attended} onChange={(e) => setAttended(e.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="total">Total classes held so far</label>
          <input id="total" className="input" type="number" min="1" value={total} onChange={(e) => setTotal(e.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="target">Required attendance (%)</label>
          <input id="target" className="input" type="number" min="1" max="99" value={target} onChange={(e) => setTarget(e.target.value)} />
        </div>
        {error && <div className="notice notice-error">{error}</div>}
        <button className="btn btn-primary" onClick={calculate}>Calculate</button>
        {result && (
          <div className="notice notice-ok calc-result">
            {result.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
