export type UserRole = "student" | "teacher" | "admin";
export type Shift = "matutino" | "vespertino" | "nocturno" | "mixto";
export type ScheduleVisibility = "private" | "friends";

export const SHIFTS: { value: Shift; label: string }[] = [
  { value: "matutino", label: "Matutino" },
  { value: "vespertino", label: "Vespertino" },
  { value: "nocturno", label: "Nocturno" },
  { value: "mixto", label: "Mixto" },
];

export interface Profile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  school_id: string | null;
  campus_id: string | null;
  semester_id: string | null;
  group_id: string | null;
  shift: Shift | null;
  birthday: string | null;
  show_birthday: boolean;
  schedule_visibility: ScheduleVisibility;
  discoverable: boolean;
  role: UserRole;
  active_schedule_id: string | null;
  onboarding_completed_at: string | null;
  notify_classes: boolean;
  notify_minutes_before: number;
  notify_friends: boolean;
  notify_messages: boolean;
}

export interface School { id: string; name: string; short_name: string | null }
export interface Campus { id: string; school_id: string; name: string; city: string | null; state: string | null }
export interface Semester { id: string; campus_id: string; number: number; name: string }
export interface Group { id: string; semester_id: string; name: string; shift: Shift }
export interface Subject { id: string; campus_id: string | null; owner_id: string | null; name: string; code: string | null; color: string }
export interface Teacher { id: string; campus_id: string | null; owner_id: string | null; full_name: string }

export interface ScheduleRow {
  id: string;
  group_id: string | null;
  owner_id: string | null;
  name: string;
}

export interface ScheduleDayRow {
  id: string;
  schedule_id: string;
  weekday: number | null;
  specific_date: string | null;
  start_time: string;
  end_time: string;
  kind: "class" | "break";
  subject_id: string | null;
  teacher_id: string | null;
  room: string | null;
  label: string | null;
  subject: { name: string; color: string } | null;
  teacher: { full_name: string } | null;
}

export interface ScheduleExceptionRow {
  id: string;
  schedule_id: string | null;
  campus_id: string | null;
  date: string;
  kind: "no_classes" | "special";
  note: string | null;
}

export type ActionState = { ok?: boolean; error?: string; message?: string; fieldErrors?: Record<string, string> };
