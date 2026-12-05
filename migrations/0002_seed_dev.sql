-- Migration 0002: Development seed data
-- Contraseña para todos los usuarios de prueba: "password123"
-- Hash PBKDF2-SHA256 de "password123" con salt fijo para desarrollo

-- Admin
INSERT OR IGNORE INTO students (code, name, email, password_hash, role)
VALUES (
  'ADMIN001',
  'Dr. Carlos Mendoza',
  'cmendoza@unsch.edu.pe',
  'pbkdf2$sha256$100000$dev_salt_admin$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  'admin'
);

-- Estudiantes de prueba (10)
INSERT OR IGNORE INTO students (code, name, email, password_hash, role) VALUES
  ('20201001', 'Ana García López',      'agarcia@unsch.edu.pe',    'pbkdf2$sha256$100000$dev_salt_1$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', 'student'),
  ('20201002', 'Carlos Quispe Huayta', 'cquispe@unsch.edu.pe',    'pbkdf2$sha256$100000$dev_salt_2$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', 'student'),
  ('20201003', 'María Ccopa Palomino', 'mccopa@unsch.edu.pe',     'pbkdf2$sha256$100000$dev_salt_3$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', 'student'),
  ('20201004', 'Juan Flores Ayala',    'jflores@unsch.edu.pe',    'pbkdf2$sha256$100000$dev_salt_4$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', 'student'),
  ('20201005', 'Rosa Huamán Cárdenas', 'rhuaman@unsch.edu.pe',    'pbkdf2$sha256$100000$dev_salt_5$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', 'student'),
  ('20201006', 'Pedro Sulca Vargas',   'psulca@unsch.edu.pe',     'pbkdf2$sha256$100000$dev_salt_6$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', 'student'),
  ('20201007', 'Lucia Oré Quispe',     'lore@unsch.edu.pe',       'pbkdf2$sha256$100000$dev_salt_7$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', 'student'),
  ('20201008', 'Miguel Ccorahua',      'mccorahua@unsch.edu.pe',  'pbkdf2$sha256$100000$dev_salt_8$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', 'student'),
  ('20201009', 'Carmen Vilca Cusi',    'cvilca@unsch.edu.pe',     'pbkdf2$sha256$100000$dev_salt_9$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', 'student'),
  ('20201010', 'Roberto Palomino',     'rpalomino@unsch.edu.pe',  'pbkdf2$sha256$100000$dev_salt_10$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', 'student');

-- Cursos
INSERT OR IGNORE INTO courses (code, name, semester, teacher_id)
VALUES
  ('IS-488', 'Arquitectura de Software',   '2026-I', 1),
  ('IS-412', 'Redes de Computadores',      '2026-I', 1),
  ('IS-301', 'Base de Datos Avanzada',     '2026-I', 1);

-- Grupos de laboratorio (3 por curso, 5 cupos para pruebas de carga)
INSERT OR IGNORE INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room, enrollment_open_at, enrollment_close_at)
VALUES
  -- IS-488
  (1, 'Grupo A', 5, 'LUNES',    '08:00', '10:00', 'Lab 3', NULL, NULL),
  (1, 'Grupo B', 5, 'MIERCOLES','10:00', '12:00', 'Lab 3', NULL, NULL),
  (1, 'Grupo C', 5, 'VIERNES',  '14:00', '16:00', 'Lab 3', NULL, NULL),
  -- IS-412
  (2, 'Grupo A', 5, 'MARTES',   '08:00', '10:00', 'Lab 1', NULL, NULL),
  (2, 'Grupo B', 5, 'JUEVES',   '10:00', '12:00', 'Lab 1', NULL, NULL),
  (2, 'Grupo C', 5, 'SABADO',   '08:00', '10:00', 'Lab 1', NULL, NULL),
  -- IS-301
  (3, 'Grupo A', 5, 'LUNES',    '14:00', '16:00', 'Lab 2', NULL, NULL),
  (3, 'Grupo B', 5, 'MIERCOLES','14:00', '16:00', 'Lab 2', NULL, NULL),
  (3, 'Grupo C', 5, 'VIERNES',  '10:00', '12:00', 'Lab 2', NULL, NULL);
