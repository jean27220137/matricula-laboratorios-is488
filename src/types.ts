export type Role = 'student' | 'admin';

export type EnrollmentStatus = 'active' | 'withdrawn';

export interface Student {
  id: number;
  code: string;
  name: string;
  email: string;
  role: Role;
  created_at: string;
}

export interface Course {
  id: number;
  code: string;
  name: string;
  semester: string;
  teacher_id: number | null;
  created_at: string;
}

export interface LabGroup {
  id: number;
  course_id: number;
  name: string;
  max_slots: number;
  schedule_day: string;
  schedule_start: string;
  schedule_end: string;
  room: string;
  enrollment_open_at: string | null;
  enrollment_close_at: string | null;
  created_at: string;
}

export interface Enrollment {
  id: number;
  student_id: number;
  group_id: number;
  enrolled_at: string;
  status: EnrollmentStatus;
}

export interface AuditLog {
  id: number;
  actor_id: number | null;
  action: string;
  entity: string;
  entity_id: number | null;
  detail: string | null;
  created_at: string;
}

export interface JwtPayload {
  sub: number;
  role: Role;
  jti: string;
  exp: number;
  iat: number;
}

// Messages sent from GroupSlot DO to WebSocket clients
export type WsMessage =
  | { type: 'SLOT_UPDATE'; groupId: number; slotsAvailable: number }
  | { type: 'WINDOW_OPEN'; groupId: number; opensAt: string }
  | { type: 'WINDOW_CLOSE'; groupId: number }
  | { type: 'PING' };

// Internal DO API types
export interface DoEnrollRequest {
  studentId: number;
}

export interface DoEnrollResponse {
  enrolled: boolean;
  slotsAvailable: number;
  error?: 'NO_SLOTS';
}
