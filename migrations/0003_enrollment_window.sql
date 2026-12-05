-- Migration 0003: Enrollment window columns (idempotent)
-- Las columnas enrollment_open_at y enrollment_close_at ya están en 0001.
-- Esta migración agrega una ventana de prueba a los grupos existentes.

-- Abrir ventana para todos los grupos de IS-488 (Grupo A, B, C)
-- Ventana: inmediata (ya abierta en entorno dev)
UPDATE lab_groups
SET
  enrollment_open_at  = datetime('now', '-1 hour'),
  enrollment_close_at = datetime('now', '+23 hours')
WHERE course_id = (SELECT id FROM courses WHERE code = 'IS-488');
