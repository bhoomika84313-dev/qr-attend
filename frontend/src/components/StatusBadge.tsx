export default function StatusBadge({ status }: { status: string | null }) {
  if (!status) return <span className="badge badge-muted">Not marked</span>;
  if (status === "present") return <span className="badge badge-ok">Present</span>;
  if (status === "late") return <span className="badge badge-warn">Late</span>;
  if (status === "pending") return <span className="badge badge-review">Needs review</span>;
  if (status === "od") return <span className="badge badge-od">On duty</span>;
  if (status === "leave") return <span className="badge badge-muted">Leave</span>;
  if (status === "cancelled") return <span className="badge badge-muted">Cancelled</span>;
  if (status === "approved") return <span className="badge badge-ok">Approved</span>;
  if (status === "rejected") return <span className="badge badge-bad">Not approved</span>;
  return <span className="badge badge-bad">Absent</span>;
}
