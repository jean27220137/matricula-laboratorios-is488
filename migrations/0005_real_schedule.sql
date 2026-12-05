-- Migración 0005: Horario real IS-488 Arquitectura de Software 2026-II
-- Fuente: Horario_Laboratorio_2026-II V4.pdf — UNSCH Ayacucho
-- Reemplaza datos de prueba con grupos reales del semestre

-- 1. Limpiar enrollments y audit_log de test
DELETE FROM audit_log;
DELETE FROM enrollments;

-- 2. Limpiar grupos y cursos de seed
DELETE FROM lab_groups;
DELETE FROM courses;

-- 3. Reiniciar secuencias
DELETE FROM sqlite_sequence WHERE name IN ('courses','lab_groups','enrollments','audit_log');

-- 4. Insertar curso real IS-488
INSERT INTO courses (id, code, name, semester, teacher_id) VALUES
  (1, 'IS-488', 'Arquitectura de Software', '2026-II', 1);

-- 5. Insertar los 10 grupos reales extraídos del horario oficial
--    max_slots = 20 (capacidad estándar de laboratorio UNSCH)
--    teacher_id = 1 (ADMIN/Plaza docente)

-- Lab 02 — Aula H-213
INSERT INTO lab_groups (id, course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room) VALUES
  (1, 1, 'G1 — Lab02 Lunes',      20, 'Lunes',      '11:00', '13:00', 'Lab 02 H-213'),
  (2, 1, 'G2 — Lab02 Miércoles',  20, 'Miércoles',  '09:00', '11:00', 'Lab 02 H-213'),
  (3, 1, 'G3 — Lab02 Sábado',     20, 'Sábado',     '11:00', '13:00', 'Lab 02 H-213');

-- Lab 04 — Aula H-218 (Richard Zapata / Plaza 08)
INSERT INTO lab_groups (id, course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room) VALUES
  (4, 1, 'G4 — Lab04 Martes',     20, 'Martes',     '07:00', '09:00', 'Lab 04 H-218'),
  (5, 1, 'G5 — Lab04 Miércoles',  20, 'Miércoles',  '07:00', '09:00', 'Lab 04 H-218'),
  (6, 1, 'G6 — Lab04 Jueves',     20, 'Jueves',     '07:00', '09:00', 'Lab 04 H-218'),
  (7, 1, 'G7 — Lab04 Viernes',    20, 'Viernes',    '07:00', '09:00', 'Lab 04 H-218');

-- Lab 01 — Aula H-212 (Richard Zapata / Plaza 10)
INSERT INTO lab_groups (id, course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room) VALUES
  (8, 1, 'G8 — Lab01 Jueves',     20, 'Jueves',     '11:00', '13:00', 'Lab 01 H-212'),
  (9, 1, 'G9 — Lab01 Sábado',     20, 'Sábado',     '08:00', '10:00', 'Lab 01 H-212');

-- Lab 05 — Aula H-219 (Plaza 08)
INSERT INTO lab_groups (id, course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room) VALUES
  (10, 1, 'G10 — Lab05 Viernes',  20, 'Viernes',    '15:00', '17:00', 'Lab 05 H-219');

-- 6. Registrar en audit_log
INSERT INTO audit_log (actor_id, action, entity, entity_id, detail) VALUES
  (1, 'MIGRATION', 'course', 1, '{"desc":"Horario real IS-488 2026-II cargado desde PDF oficial UNSCH"}');
