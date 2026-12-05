-- Migration 0001: Initial schema
-- Sistema de Matrícula a Laboratorios — IS-488 UNSCH

CREATE TABLE IF NOT EXISTS students (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  code          TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'student'
                CHECK(role IN ('student', 'admin')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS courses (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  code       TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  semester   TEXT NOT NULL,
  teacher_id INTEGER REFERENCES students(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lab_groups (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id            INTEGER NOT NULL REFERENCES courses(id),
  name                 TEXT NOT NULL,
  max_slots            INTEGER NOT NULL DEFAULT 20,
  schedule_day         TEXT NOT NULL,
  schedule_start       TEXT NOT NULL,
  schedule_end         TEXT NOT NULL,
  room                 TEXT NOT NULL DEFAULT '',
  enrollment_open_at   TEXT,
  enrollment_close_at  TEXT,
  created_at           TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS enrollments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id  INTEGER NOT NULL REFERENCES students(id),
  group_id    INTEGER NOT NULL REFERENCES lab_groups(id),
  course_id   INTEGER NOT NULL REFERENCES courses(id),
  enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
  status      TEXT NOT NULL DEFAULT 'active'
              CHECK(status IN ('active', 'withdrawn')),
  UNIQUE(student_id, group_id)
);

CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id   INTEGER REFERENCES students(id),
  action     TEXT NOT NULL,
  entity     TEXT NOT NULL,
  entity_id  INTEGER,
  detail     TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Índice crítico: una sola matrícula activa por curso por estudiante
-- course_id denormalizado en enrollments (D1 no soporta subqueries en índices)
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_group_per_course
  ON enrollments(student_id, course_id)
  WHERE status = 'active';

-- Índice de búsqueda de matrículas activas de un estudiante
CREATE INDEX IF NOT EXISTS idx_enrollments_student
  ON enrollments(student_id)
  WHERE status = 'active';

-- Índice de búsqueda de grupos por curso
CREATE INDEX IF NOT EXISTS idx_groups_course
  ON lab_groups(course_id);

-- Índice de audit_log por actor y timestamp
CREATE INDEX IF NOT EXISTS idx_audit_actor
  ON audit_log(actor_id, created_at);
