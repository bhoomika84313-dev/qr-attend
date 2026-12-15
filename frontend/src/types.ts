export interface ClassSummary {
  id: number;
  name: string;
  department: string;
  semester: number;
  section: string;
  invite_code: string;
  invites_open: boolean;
  latitude: number | null;
  longitude: number | null;
  radius_m: number;
  student_count: number;
  subject_count: number;
  created_at: string;
}

export interface SubjectItem {
  id: number;
  class_id: number;
  name: string;
  code: string;
}

export interface StudentRow {
  student_id: number;
  full_name: string;
  usn: string;
  email: string;
  phone: string;
  department: string;
  semester: number;
  section: string;
  source: string;
  enrolled_at: string;
}

export interface ClassDetailData extends ClassSummary {
  subjects: SubjectItem[];
  students: StudentRow[];
}

export interface ClassPayload {
  name: string;
  department: string;
  semester: number;
  section: string;
  radius_m: number;
  latitude: number | null;
  longitude: number | null;
}

export interface StudentClass {
  id: number;
  name: string;
  department: string;
  semester: number;
  section: string;
  teacher_name: string;
  enrolled_at: string;
  subjects: SubjectItem[];
}

export interface SessionInfo {
  id: number;
  class_id: number;
  class_name: string;
  subject_id: number;
  subject_name: string;
  subject_code: string;
  method: "qr" | "session_id" | "manual";
  session_code: string;
  status: "active" | "paused" | "ended";
  require_gps: boolean;
  started_at: string | null;
  expires_at: string | null;
  ended_at: string | null;
  seconds_remaining: number | null;
  enrolled: number;
  present: number;
  late: number;
  absent: number;
  pending: number;
  od: number;
  leave: number;
  not_marked: number;
}

export interface SessionStudent {
  student_id: number;
  full_name: string;
  usn: string;
  status: "present" | "late" | "absent" | "pending" | "od" | "leave" | null;
  method: string | null;
  marked_by: string | null;
  marked_at: string | null;
  gps_status: string | null;
  distance_m: number | null;
  gps_accuracy: number | null;
  flag_reason: string;
}

export interface SessionDetail extends SessionInfo {
  students: SessionStudent[];
}

export interface MarkResult {
  status: "present" | "pending";
  gps_status: string;
  message: string;
  subject_name: string;
  class_name: string;
}

export interface HistoryRow {
  session_id: number;
  date: string;
  subject_name: string;
  class_name: string;
  status: string;
  method: string;
  marked_at: string;
  flag_reason: string;
  correction_status: string | null;
  can_request: boolean;
}

export interface SubjectStat {
  subject_id: number;
  name: string;
  code: string;
  class_name: string;
  present: number;
  late: number;
  absent: number;
  attended: number;
  total: number;
  percentage: number | null;
  classes_to_attend: number;
  can_miss: number;
}

export interface TimetableItem {
  id: number;
  class_id: number;
  class_name: string;
  subject_id: number;
  subject_name: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  room: string;
  teacher_name: string;
}
