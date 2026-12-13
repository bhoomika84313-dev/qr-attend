import type { Role } from "./auth";

export interface NavItem {
  path: string;
  label: string;
  part?: string;
}

export const teacherNav: NavItem[] = [
  { path: "", label: "Dashboard" },
  { path: "classes", label: "My Classes", part: "Part 2" },
  { path: "subjects", label: "My Subjects", part: "Part 2" },
  { path: "records", label: "Student Records", part: "Part 2" },
  { path: "qr-attendance", label: "QR Attendance", part: "Part 3" },
  { path: "manual-attendance", label: "Manual Attendance", part: "Part 3" },
  { path: "live-monitoring", label: "Live Attendance Monitoring", part: "Part 3" },
  { path: "history", label: "Attendance History", part: "Part 4" },
  { path: "reports", label: "Attendance Reports", part: "Part 4" },
  { path: "alerts", label: "Low Attendance Alerts", part: "Part 4" },
  { path: "corrections", label: "Correction Requests", part: "Part 4" },
  { path: "timetable", label: "Timetable", part: "Part 4" },
  { path: "notifications", label: "Notifications", part: "Part 4" },
  { path: "profile", label: "Profile" },
];

export const studentNav: NavItem[] = [
  { path: "", label: "Dashboard" },
  { path: "mark-attendance", label: "Mark Attendance", part: "Part 3" },
  { path: "history", label: "Attendance History", part: "Part 4" },
  { path: "subject-wise", label: "Subject-Wise Attendance", part: "Part 4" },
  { path: "calendar", label: "Attendance Calendar", part: "Part 4" },
  { path: "calculator", label: "Attendance Shortage Calculator" },
  { path: "timetable", label: "Timetable", part: "Part 4" },
  { path: "reports", label: "Attendance Reports", part: "Part 4" },
  { path: "corrections", label: "Correction Requests", part: "Part 4" },
  { path: "notifications", label: "Notifications", part: "Part 4" },
  { path: "profile", label: "Profile" },
];

export function navFor(role: Role): NavItem[] {
  return role === "teacher" ? teacherNav : studentNav;
}

export function fullPath(role: Role, item: NavItem): string {
  const base = role === "teacher" ? "/teacher" : "/student";
  return item.path ? `${base}/${item.path}` : base;
}
