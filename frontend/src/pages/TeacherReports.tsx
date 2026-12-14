import { useEffect, useState } from "react";
import { api } from "../api";
import { downloadCsv, downloadPdf } from "../lib/export";
import { fmtDate, pct } from "../lib/format";
import type { ClassDetailData, ClassSummary } from "../types";

interface Report {
  class_name: string;
  subject_name: string;
  date_from: string | null;
  date_to: string | null;
  generated_at: string;
  sessions: number;
  average: number | null;
  rows: { usn: string; name: string; present: number; late: number; absent: number; attended: number; total: number; percentage: number | null }[];
}

export default function TeacherReports() {
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [detail, setDetail] = useState<ClassDetailData | null>(null);
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<ClassSummary[]>("/api/teacher/classes").then(setClasses).catch(() => setClasses([]));
  }, []);

  useEffect(() => {
    setSubjectId("");
    setDetail(null);
    setReport(null);
    if (!classId) return;
    api<ClassDetailData>(`/api/teacher/classes/${classId}`).then(setDetail).catch(() => setDetail(null));
  }, [classId]);

  async function load() {
    setError("");
    if (!classId) {
      setError("Select a class.");
      return;
    }
    setBusy(true);
    const params = new URLSearchParams({ class_id: classId });
    if (subjectId) params.set("subject_id", subjectId);
    if (from) params.set("date_from", from);
    if (to) params.set("date_to", to);
    try {
      setReport(await api<Report>(`/api/teacher/report?${params.toString()}`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function period(r: Report): string {
    if (!r.date_from && !r.date_to) return "All dates";
    return `${r.date_from ?? "start"} to ${r.date_to ?? "today"}`;
  }

  function fileName(r: Report, ext: string): string {
    return `attendance-${r.class_name}-${r.subject_name}.${ext}`.replace(/[^A-Za-z0-9._-]+/g, "_");
  }

  function csv() {
    if (!report) return;
    downloadCsv(fileName(report, "csv"), [
      ["Attendance report", report.class_name, report.subject_name],
      ["Period", period(report), "Sessions", report.sessions],
      [],
      ["USN", "Name", "Present", "Late", "Absent", "Attended", "Total", "Percentage"],
      ...report.rows.map((r) => [r.usn, r.name, r.present, r.late, r.absent, r.attended, r.total, r.percentage === null ? "" : r.percentage]),
    ]);
  }

  function pdf() {
    if (!report) return;
    downloadPdf(
      fileName(report, "pdf"),
      "Class Attendance Report",
      [
        `${report.class_name} - ${report.subject_name}`,
        `Period: ${period(report)}. Sessions held: ${report.sessions}`,
        `Class average: ${pct(report.average)}`,
      ],
      [
        {
          head: ["USN", "Name", "Present", "Late", "Absent", "Total", "%"],
          body: report.rows.map((r) => [r.usn, r.name, r.present, r.late, r.absent, r.total, r.percentage === null ? "-" : r.percentage]),
        },
      ]
    );
  }

  return (
    <div>
      <h1 className="page-title">Attendance Reports</h1>
      <div className="toolbar">
        <select className="input" value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Class">
          <option value="">Select class</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select className="input" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} disabled={!detail} aria-label="Subject">
          <option value="">{detail ? "All subjects" : "Pick a class first"}</option>
          {detail?.subjects.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
        <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
        <button className="btn btn-primary" onClick={load} disabled={busy}>{busy ? "Loading..." : "Create report"}</button>
      </div>
      {error && <div className="notice notice-error">{error}</div>}
      {report && (
        <div className="card">
          <div className="page-head">
            <h2>{report.class_name} - {report.subject_name}</h2>
            <div className="action-row">
              <button className="btn btn-outline btn-sm" onClick={csv}>Download CSV</button>
              <button className="btn btn-primary btn-sm" onClick={pdf}>Download PDF</button>
            </div>
          </div>
          <p className="muted">{period(report)}. {report.sessions} sessions. Class average {pct(report.average)}. Created {fmtDate(report.generated_at)}.</p>
          {report.rows.length === 0 ? (
            <p className="muted">No students are enrolled in this class.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>USN</th>
                    <th>Name</th>
                    <th>Present</th>
                    <th>Late</th>
                    <th>Absent</th>
                    <th>Total</th>
                    <th>%</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((r) => (
                    <tr key={r.usn}>
                      <td>{r.usn}</td>
                      <td>{r.name}</td>
                      <td>{r.present}</td>
                      <td>{r.late}</td>
                      <td>{r.absent}</td>
                      <td>{r.total}</td>
                      <td className={r.percentage !== null && r.percentage < 75 ? "low-pct" : ""}>{pct(r.percentage)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
