import { useEffect, useState } from "react";
import { api } from "../api";
import { downloadCsv, downloadPdf } from "../lib/export";
import { fmtDate, pct } from "../lib/format";
import type { ClassDetailData, ClassSummary } from "../types";

interface Sheet {
  class_name: string;
  subject_name: string;
  sessions: { id: number; date: string; subject_name: string }[];
  students: { usn: string; name: string; marks: Record<string, string> }[];
}

interface Report {
  class_name: string;
  subject_name: string;
  date_from: string | null;
  date_to: string | null;
  generated_at: string;
  sessions: number;
  average: number | null;
  rows: { usn: string; name: string; present: number; late: number; od: number; absent: number; attended: number; total: number; percentage: number | null }[];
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

  async function sheet() {
    setError("");
    if (!classId) {
      setError("Select a class.");
      return;
    }
    const params = new URLSearchParams({ class_id: classId });
    if (subjectId) params.set("subject_id", subjectId);
    if (from) params.set("date_from", from);
    if (to) params.set("date_to", to);
    try {
      const data = await api<Sheet>(`/api/teacher/sheet?${params.toString()}`);
      if (data.sessions.length === 0) {
        setError("No finished sessions in this period. End a session first.");
        return;
      }
      const code: Record<string, string> = { present: "P", late: "L", absent: "A", od: "OD", leave: "LV", pending: "?" };
      const pad = (n: number) => String(n).padStart(2, "0");
      const heads = data.sessions.map((s) => {
        const d = new Date(s.date);
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())} ${s.subject_name}`;
      });
      const body = data.students.map((st) => {
        let p = 0, l = 0, od = 0, lv = 0, a = 0;
        const cells = data.sessions.map((s) => {
          const status = st.marks[String(s.id)];
          if (status === "present") p++;
          else if (status === "late") l++;
          else if (status === "od") od++;
          else if (status === "leave") lv++;
          else if (status === "absent") a++;
          return status ? code[status] : "";
        });
        const attended = p + l + od;
        const counted = attended + a;
        return [st.usn, st.name, ...cells, p, l, od, lv, a, counted ? Math.round((attended * 1000) / counted) / 10 : ""];
      });
      downloadCsv(`attendance-sheet-${data.class_name}-${data.subject_name}.csv`.replace(/[^A-Za-z0-9._-]+/g, "_"), [
        ["Attendance sheet", data.class_name, data.subject_name],
        ["P = present, L = late, A = absent, OD = on duty, LV = leave, ? = needs review"],
        [],
        ["USN", "Name", ...heads, "Present", "Late", "OD", "Leave", "Absent", "Percentage"],
        ...body,
      ]);
    } catch (e) {
      setError((e as Error).message);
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
      ["USN", "Name", "Present", "Late", "OD", "Absent", "Attended", "Total", "Percentage"],
      ...report.rows.map((r) => [r.usn, r.name, r.present, r.late, r.od, r.absent, r.attended, r.total, r.percentage === null ? "" : r.percentage]),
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
        <button className="btn btn-outline" onClick={sheet} disabled={!classId}>Attendance sheet (CSV)</button>
      </div>
      <p className="hint">The attendance sheet has one row per student and one column per finished session, with totals at the end.</p>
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
