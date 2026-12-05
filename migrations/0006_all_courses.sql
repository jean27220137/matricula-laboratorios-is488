-- Migración 0006: Todos los cursos del Horario Laboratorio 2026-II
-- Fuente: Horario_Laboratorio_2026-II V4.pdf — UNSCH Ayacucho
-- Cualquier estudiante (de cualquier ciclo) puede ver y matricularse
-- en el laboratorio del curso que necesita llevar o repetir.

-- ─────────────────────────────────────────────
-- CURSOS  (IS-488 ya existe con id=1)
-- ─────────────────────────────────────────────
INSERT INTO courses (code, name, semester, teacher_id) VALUES
  ('IS-182', 'Algoritmos y Solución de Problemas',                   '2026-II', 1),
  ('IS-282', 'Programación Orientada a Objetos',                     '2026-II', 1),
  ('IS-286', 'Modelado y Análisis de Software',                      '2026-II', 1),
  ('IS-380', 'Sistemas Operativos',                                   '2026-II', 1),
  ('IS-382', 'Gestión de Entornos de BD',                            '2026-II', 1),
  ('IS-384', 'Sistemas Digitales y Arquitectura de Computadoras',    '2026-II', 1),
  ('IS-386', 'Innovación Tecnológica, Creatividad y Emprendimiento', '2026-II', 1),
  ('IS-388', 'Construcción y Evolución de Software',                 '2026-II', 1),
  ('IS-482', 'Seminario de Tesis I',                                  '2026-II', 1),
  ('IS-484', 'Inteligencia Artificial I',                             '2026-II', 1),
  ('IS-486', 'Telecomunicaciones',                                    '2026-II', 1),
  ('IS-542', 'Trabajo de Investigación',                              '2026-II', 1),
  ('IS-544', 'Taller de Ingeniería de Sistemas',                     '2026-II', 1),
  ('IS-552', 'Soporte para la Toma de Decisiones',                   '2026-II', 1),
  ('IS-882', 'Desarrollo Web',                                        '2026-II', 1),
  ('IS-884', 'Informática Forense',                                   '2026-II', 1);

-- ─────────────────────────────────────────────
-- GRUPOS — IS-182 Algoritmos y Solución de Problemas
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab01 Viernes',  25, 'Viernes',    '14:00', '16:00', 'Lab 01 H-212' FROM courses WHERE code='IS-182';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G2 — Lab02 Martes',   25, 'Martes',     '10:00', '12:00', 'Lab 02 H-213' FROM courses WHERE code='IS-182';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G3 — Lab03 Miércoles',25, 'Miércoles',  '11:00', '13:00', 'Lab 03 H-214' FROM courses WHERE code='IS-182';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G4 — Lab03 Jueves',   25, 'Jueves',     '09:00', '11:00', 'Lab 03 H-214' FROM courses WHERE code='IS-182';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G5 — Lab04 Martes',   25, 'Martes',     '11:00', '13:00', 'Lab 04 H-218' FROM courses WHERE code='IS-182';

-- ─────────────────────────────────────────────
-- GRUPOS — IS-282 Programación Orientada a Objetos
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab01 Miércoles', 25, 'Miércoles', '07:00', '09:00', 'Lab 01 H-212' FROM courses WHERE code='IS-282';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G2 — Lab01 Jueves',    25, 'Jueves',    '14:00', '16:00', 'Lab 01 H-212' FROM courses WHERE code='IS-282';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G3 — Lab02 Lunes',     25, 'Lunes',     '07:00', '09:00', 'Lab 02 H-213' FROM courses WHERE code='IS-282';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G4 — Lab03 Lunes',     25, 'Lunes',     '07:00', '09:00', 'Lab 03 H-214' FROM courses WHERE code='IS-282';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G5 — Lab03 Martes',    25, 'Martes',    '07:00', '09:00', 'Lab 03 H-214' FROM courses WHERE code='IS-282';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G6 — Lab03 Sábado',    25, 'Sábado',    '07:00', '09:00', 'Lab 03 H-214' FROM courses WHERE code='IS-282';

-- ─────────────────────────────────────────────
-- GRUPOS — IS-286 Modelado y Análisis de Software
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab02 Lunes 16h', 25, 'Lunes',     '16:00', '18:00', 'Lab 02 H-213' FROM courses WHERE code='IS-286';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G2 — Lab02 Lunes 18h', 25, 'Lunes',     '18:00', '20:00', 'Lab 02 H-213' FROM courses WHERE code='IS-286';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G3 — Lab02 Martes',    25, 'Martes',    '16:00', '18:00', 'Lab 02 H-213' FROM courses WHERE code='IS-286';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G4 — Lab02 Miércoles', 25, 'Miércoles', '16:00', '18:00', 'Lab 02 H-213' FROM courses WHERE code='IS-286';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G5 — Lab02 Martes 18h',25, 'Martes',    '18:00', '20:00', 'Lab 02 H-213' FROM courses WHERE code='IS-286';

-- ─────────────────────────────────────────────
-- GRUPOS — IS-380 Sistemas Operativos
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab02 Lunes',     25, 'Lunes',     '09:00', '11:00', 'Lab 02 H-213' FROM courses WHERE code='IS-380';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G2 — Lab03 Lunes',     25, 'Lunes',     '07:00', '09:00', 'Lab 03 H-214' FROM courses WHERE code='IS-380';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G3 — Lab03 Jueves',    25, 'Jueves',    '07:00', '09:00', 'Lab 03 H-214' FROM courses WHERE code='IS-380';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G4 — Lab04 Miércoles', 25, 'Miércoles', '07:00', '09:00', 'Lab 04 H-218' FROM courses WHERE code='IS-380';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G5 — Lab02 Jueves',    25, 'Jueves',    '18:00', '20:00', 'Lab 02 H-213' FROM courses WHERE code='IS-380';

-- ─────────────────────────────────────────────
-- GRUPOS — IS-382 Gestión de Entornos de BD
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab04 Lunes',     25, 'Lunes',     '16:00', '18:00', 'Lab 04 H-218' FROM courses WHERE code='IS-382';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G2 — Lab04 Lunes 18h', 25, 'Lunes',     '18:00', '20:00', 'Lab 04 H-218' FROM courses WHERE code='IS-382';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G3 — Lab03 Martes',    25, 'Martes',    '09:00', '11:00', 'Lab 03 H-214' FROM courses WHERE code='IS-382';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G4 — Lab03 Martes 11h',25, 'Martes',    '11:00', '13:00', 'Lab 03 H-214' FROM courses WHERE code='IS-382';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G5 — Lab03 Lunes',     25, 'Lunes',     '09:00', '11:00', 'Lab 03 H-214' FROM courses WHERE code='IS-382';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G6 — Lab03 Lunes 11h', 25, 'Lunes',     '11:00', '13:00', 'Lab 03 H-214' FROM courses WHERE code='IS-382';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G7 — Lab01 Jueves',    25, 'Jueves',    '16:00', '18:00', 'Lab 01 H-212' FROM courses WHERE code='IS-382';

-- ─────────────────────────────────────────────
-- GRUPOS — IS-384 Sistemas Digitales y Arq. de Computadoras
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab04 Martes',    25, 'Martes',    '09:00', '11:00', 'Lab 04 H-218' FROM courses WHERE code='IS-384';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G2 — Lab04 Jueves',    25, 'Jueves',    '11:00', '13:00', 'Lab 04 H-218' FROM courses WHERE code='IS-384';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G3 — Lab04 Viernes',   25, 'Viernes',   '09:00', '11:00', 'Lab 04 H-218' FROM courses WHERE code='IS-384';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G4 — Lab04 Viernes 11',25, 'Viernes',   '11:00', '13:00', 'Lab 04 H-218' FROM courses WHERE code='IS-384';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G5 — Lab04 Sábado',    25, 'Sábado',    '09:00', '11:00', 'Lab 04 H-218' FROM courses WHERE code='IS-384';

-- ─────────────────────────────────────────────
-- GRUPOS — IS-386 Innovación Tecnológica
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab01 Martes',    25, 'Martes',    '07:00', '09:00', 'Lab 01 H-212' FROM courses WHERE code='IS-386';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G2 — Lab01 Lunes',     25, 'Lunes',     '11:00', '13:00', 'Lab 01 H-212' FROM courses WHERE code='IS-386';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G3 — Lab01 Jueves',    25, 'Jueves',    '16:00', '18:00', 'Lab 01 H-212' FROM courses WHERE code='IS-386';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G4 — Lab01 Viernes',   25, 'Viernes',   '16:00', '18:00', 'Lab 01 H-212' FROM courses WHERE code='IS-386';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G5 — Lab04 Lunes',     25, 'Lunes',     '09:00', '11:00', 'Lab 04 H-218' FROM courses WHERE code='IS-386';

-- ─────────────────────────────────────────────
-- GRUPOS — IS-388 Construcción y Evolución de Software
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab04 Lunes',     25, 'Lunes',     '11:00', '13:00', 'Lab 04 H-218' FROM courses WHERE code='IS-388';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G2 — Lab02 Miércoles', 25, 'Miércoles', '07:00', '09:00', 'Lab 02 H-213' FROM courses WHERE code='IS-388';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G3 — Lab02 Jueves',    25, 'Jueves',    '07:00', '09:00', 'Lab 02 H-213' FROM courses WHERE code='IS-388';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G4 — Lab04 Martes',    25, 'Martes',    '16:00', '18:00', 'Lab 04 H-218' FROM courses WHERE code='IS-388';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G5 — Lab04 Viernes',   25, 'Viernes',   '14:00', '16:00', 'Lab 04 H-218' FROM courses WHERE code='IS-388';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G6 — Lab01 Jueves',    25, 'Jueves',    '07:00', '09:00', 'Lab 01 H-212' FROM courses WHERE code='IS-388';

-- ─────────────────────────────────────────────
-- GRUPOS — IS-482 Seminario de Tesis I
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab02 Martes',    30, 'Martes',    '14:00', '16:00', 'Lab 02 H-213' FROM courses WHERE code='IS-482';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G2 — Lab02 Miércoles', 30, 'Miércoles', '14:00', '16:00', 'Lab 02 H-213' FROM courses WHERE code='IS-482';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G3 — Lab01 Jueves',    30, 'Jueves',    '09:00', '11:00', 'Lab 01 H-212' FROM courses WHERE code='IS-482';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G4 — Lab01 Miércoles', 30, 'Miércoles', '09:00', '11:00', 'Lab 01 H-212' FROM courses WHERE code='IS-482';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G5 — Lab01 Martes',    30, 'Martes',    '14:00', '16:00', 'Lab 01 H-212' FROM courses WHERE code='IS-482';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G6 — Lab04 Martes',    30, 'Martes',    '14:00', '16:00', 'Lab 04 H-218' FROM courses WHERE code='IS-482';

-- ─────────────────────────────────────────────
-- GRUPOS — IS-484 Inteligencia Artificial I
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab01 Martes',    25, 'Martes',    '09:00', '11:00', 'Lab 01 H-212' FROM courses WHERE code='IS-484';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G2 — Lab01 Jueves',    25, 'Jueves',    '07:00', '09:00', 'Lab 01 H-212' FROM courses WHERE code='IS-484';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G3 — Lab01 Viernes',   25, 'Viernes',   '07:00', '09:00', 'Lab 01 H-212' FROM courses WHERE code='IS-484';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G4 — Lab02 Martes',    25, 'Martes',    '14:00', '16:00', 'Lab 02 H-213' FROM courses WHERE code='IS-484';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G5 — Lab02 Jueves',    25, 'Jueves',    '09:00', '11:00', 'Lab 02 H-213' FROM courses WHERE code='IS-484';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G6 — Lab04 Lunes',     25, 'Lunes',     '07:00', '09:00', 'Lab 04 H-218' FROM courses WHERE code='IS-484';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G7 — Lab04 Jueves',    25, 'Jueves',    '16:00', '18:00', 'Lab 04 H-218' FROM courses WHERE code='IS-484';

-- ─────────────────────────────────────────────
-- GRUPOS — IS-486 Telecomunicaciones
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab02 Lunes',     25, 'Lunes',     '09:00', '11:00', 'Lab 02 H-213' FROM courses WHERE code='IS-486';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G2 — Lab02 Jueves',    25, 'Jueves',    '14:00', '16:00', 'Lab 02 H-213' FROM courses WHERE code='IS-486';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G3 — Lab04 Martes',    25, 'Martes',    '09:00', '11:00', 'Lab 04 H-218' FROM courses WHERE code='IS-486';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G4 — Lab04 Miércoles', 25, 'Miércoles', '18:00', '20:00', 'Lab 04 H-218' FROM courses WHERE code='IS-486';

-- ─────────────────────────────────────────────
-- GRUPOS — IS-542 Trabajo de Investigación
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab01 Martes',    30, 'Martes',    '07:00', '09:00', 'Lab 01 H-212' FROM courses WHERE code='IS-542';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G2 — Lab02 Miércoles', 30, 'Miércoles', '16:00', '18:00', 'Lab 02 H-213' FROM courses WHERE code='IS-542';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G3 — Lab04 Miércoles', 30, 'Miércoles', '16:00', '18:00', 'Lab 04 H-218' FROM courses WHERE code='IS-542';

-- ─────────────────────────────────────────────
-- GRUPOS — IS-544 Taller de Ingeniería de Sistemas
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab01 Lunes',     25, 'Lunes',     '09:00', '11:00', 'Lab 01 H-212' FROM courses WHERE code='IS-544';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G2 — Lab05 Miércoles', 25, 'Miércoles', '09:00', '11:00', 'Lab 05 H-219' FROM courses WHERE code='IS-544';

-- ─────────────────────────────────────────────
-- GRUPOS — IS-552 Soporte para la Toma de Decisiones
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab01 Jueves',    25, 'Jueves',    '18:00', '20:00', 'Lab 01 H-212' FROM courses WHERE code='IS-552';

-- ─────────────────────────────────────────────
-- GRUPOS — IS-882 Desarrollo Web
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab03 Viernes',   25, 'Viernes',   '11:00', '13:00', 'Lab 03 H-214' FROM courses WHERE code='IS-882';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G2 — Lab04 Martes',    25, 'Martes',    '14:00', '16:00', 'Lab 04 H-218' FROM courses WHERE code='IS-882';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G3 — Lab04 Jueves',    25, 'Jueves',    '14:00', '16:00', 'Lab 04 H-218' FROM courses WHERE code='IS-882';

-- ─────────────────────────────────────────────
-- GRUPOS — IS-884 Informática Forense
-- ─────────────────────────────────────────────
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G1 — Lab01 Viernes',   25, 'Viernes',   '10:00', '12:00', 'Lab 01 H-212' FROM courses WHERE code='IS-884';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G2 — Lab01 Sábado',    25, 'Sábado',    '10:00', '12:00', 'Lab 01 H-212' FROM courses WHERE code='IS-884';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G3 — Lab02 Lunes',     25, 'Lunes',     '14:00', '16:00', 'Lab 02 H-213' FROM courses WHERE code='IS-884';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G4 — Lab02 Jueves',    25, 'Jueves',    '16:00', '18:00', 'Lab 02 H-213' FROM courses WHERE code='IS-884';
INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room)
SELECT id, 'G5 — Lab03 Viernes',   25, 'Viernes',   '16:00', '18:00', 'Lab 03 H-214' FROM courses WHERE code='IS-884';
