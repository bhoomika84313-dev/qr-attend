import type { Role } from "./auth";

export interface NavItem {
  path: string;
  label: string;
  part?: string;
}

export const teacherNav: NavItem[] = [
  { path: "", label: "Dashboard" },
  { path: "classes", label: "My Classes" },
  { path: "subjects", label: "My Subjects" },
  { path: "records", label: "Student Records" },
  { path: "qr-attendance", label: "QR Attendance" },
  { path: "manual-attendance", label: "Manual Attendance" },
  { path: "live-monitoring", label: "Live Attendance Monitoring" },
  { path: "history", label: "Attendance History" },
  { path: "reports", label: "Attendance Reports" },
  { path: "alerts", label: "Low Attendance Alerts" },
  { path: "corrections", label: "Correction Requests" },
  { path: "leave", label: "Leave Requests" },
  { path: "timetable", label: "Timetable" },
  { path: "notifications", label: "Notifications" },
  { path: "profile", label: "Profile" },
];

export const studentNav: NavItem[] = [
  { path: "", label: "Dashboard" },
  { path: "classes", label: "My Classes" },
  { path: "mark-attendance", label: "Mark Attendance" },
  { path: "history", label: "Attendance History" },
  { path: "subject-wise", label: "Subject-Wise Attendance" },
  { path: "calendar", label: "Attendance Calendar" },
  { path: "calculator", label: "Attendance Shortage Calculator" },
  { path: "timetable", label: "Timetable" },
  { path: "reports", label: "Attendance Reports" },
  { path: "corrections", label: "Correction Requests" },
  { path: "leave", label: "Leave Requests" },
  { path: "notifications", label: "Notifications" },
  { path: "profile", label: "Profile" },
];

export function navFor(role: Role): NavItem[] {
  return role === "teacher" ? teacherNav : studentNav;
}

export function fullPath(role: Role, item: NavItem): string {
  const base = role === "teacher" ? "/teacher" : "/student";
  return item.path ? `${base}/${item.path}` : base;
}
