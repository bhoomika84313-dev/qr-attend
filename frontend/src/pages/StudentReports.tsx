import { useState } from "react";
import { api } from "../api";
import { downloadCsv, downloadPdf } from "../lib/export";
import { fmtDate, fmtDateTime, methodLabel, pct } from "../lib/format";

interface Report {
  student: { name: string; usn: string; department: string; semester: number; section: string };
  generated_at: string;
  date_from: string | null;
  date_to: string | null;
  subjects: { name: string; code: string; class_name: string; attended: number; late: number; od: number; absent: number; total: number; percentage: number | null }[];
  overall: { attended: number; total: number; percentage: number | null };
  records: { date: string; subject_name: string; status: string; method: string }[];
}

export default function StudentReports() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    setError("");
    setBusy(true);
    const params = new URLSearchParams();
    if (from) params.set("date_from", from);
    if (to) params.set("date_to", to);
    try {
      setReport(await api<Report>(`/api/student/report?${params.toString()}`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function range(r: Report): string {
    if (!r.date_from && !r.date_to) return "All dates";
    return `${r.date_from ?? "start"} to ${r.date_to ?? "today"}`;
  }

  function csv() {
    if (!report) return;
    downloadCsv(`attendance-${report.student.usn}.csv`, [
      ["Attendance report", report.student.name, report.student.usn],
      ["Period", range(report)],
      [],
      ["Subject", "Code", "Class", "Attended", "Late", "OD", "Absent", "Total", "Percentage"],
      ...report.subjects.map((s) => [s.name, s.code, s.class_name, s.attended, s.late, s.od, s.absent, s.total, s.percentage === null ? "" : s.percentage]),
      ["Overall", "", "", report.overall.attended, "", "", "", report.overall.total, report.overall.percentage === null ? "" : report.overall.percentage],
      [],
      ["Date", "Subject", "Status", "Method"],
      ...report.records.map((r) => [fmtDateTime(r.date), r.subject_name, r.status, methodLabel(r.method)]),
    ]);
  }

  function pdf() {
    if (!report) return;
    downloadPdf(
      `attendance-${report.student.usn}.pdf`,
      "Attendance Report",
      [
        `${report.student.name} (${report.student.usn})`,
        `${report.student.department}, Semester ${report.student.semester}, Section ${report.student.section}`,
        `Period: ${range(report)}`,
        `Overall: ${pct(report.overall.percentage)} (${report.overall.attended} of ${report.overall.total})`,
      ],
      [
        {
          heading: "Subject-wise summary",
          head: ["Subject", "Class", "Attended", "Absent", "Total", "%"],
          body: report.subjects.map((s) => [s.name, s.class_name, s.attended, s.absent, s.total, s.percentage === null ? "-" : s.percentage]),
        },
        {
          heading: "Attendance log",
          head: ["Date", "Subject", "Status", "Method"],
          body: report.records.map((r) => [fmtDateTime(r.date), r.subject_name, r.status, methodLabel(r.method)]),
        },
      ]
    );
  }

  return (
    <div>
      <h1 className="page-title">Attendance Reports</h1>
      <div className="toolbar">
        <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
        <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
        <button className="btn btn-primary" onClick={load} disabled={busy}>{busy ? "Loading..." : "Create report"}</button>
      </div>
      {error && <div className="notice notice-error">{error}</div>}
      {report && (
        <div className="card">
          <div className="page-head">
            <h2>Overall: {pct(report.overall.percentage)}</h2>
            <div className="action-row">
              <button className="btn btn-outline btn-sm" onClick={csv}>Download CSV</button>
              <button className="btn btn-primary btn-sm" onClick={pdf}>Download PDF</button>
            </div>
          </div>
          <p className="muted">{range(report)}. Created {fmtDate(report.generated_at)}.</p>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Class</th>
                  <th>Attended</th>
                  <th>Absent</th>
                  <th>Total</th>
                  <th>%</th>
                </tr>
              </thead>
              <tbody>
                {report.subjects.map((s) => (
                  <tr key={`${s.code}-${s.class_name}`}>
                    <td>{s.name}</td>
                    <td>{s.class_name}</td>
                    <td>{s.attended}</td>
                    <td>{s.absent}</td>
                    <td>{s.total}</td>
                    <td>{pct(s.percentage)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">The downloads also contain a log of {report.records.length} attendance records.</p>
        </div>
      )}
    </div>
  );
}
