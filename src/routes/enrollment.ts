import { Hono } from 'hono';
import type { Env } from '../env';
import { authMiddleware } from '../middleware/auth';
import { verifyTurnstile } from '../lib/turnstile';
import { isWindowOpen } from '../lib/kv-cache';
import { generateAndStorePdf } from '../lib/pdf';
import type { DoEnrollResponse } from '../types';

const app = new Hono<{ Bindings: Env }>();

app.use('*', authMiddleware);

// POST /api/enrollment — flujo de matrícula en 7 pasos
app.post('/', async (c) => {
  const payload = c.get('jwtPayload');
  const body = await c.req.json<{ groupId?: number; turnstileToken?: string }>();
  const { groupId, turnstileToken } = body;

  if (!groupId || !turnstileToken) {
    return c.json({ error: 'VALIDATION_ERROR', message: 'groupId y turnstileToken requeridos' }, 400);
  }

  // 1. Verificar Turnstile (omitir en development para pruebas)
  const ip = c.req.header('CF-Connecting-IP');
  if (c.env.ENVIRONMENT !== 'development') {
    const turnstileOk = await verifyTurnstile(turnstileToken, c.env.TURNSTILE_SECRET_KEY, ip);
    if (!turnstileOk) {
      return c.json({ error: 'TURNSTILE_FAILED', message: 'Verificación de seguridad fallida' }, 403);
    }
  }

  // 2. Cargar datos del grupo
  const group = await c.env.DB.prepare(`
    SELECT g.id, g.course_id, g.name, g.max_slots, g.schedule_day, g.schedule_start, g.schedule_end, g.room,
           g.enrollment_open_at, g.enrollment_close_at,
           c.name as course_name, c.code as course_code
    FROM lab_groups g
    JOIN courses c ON c.id = g.course_id
    WHERE g.id = ?
  `).bind(groupId).first<{
    id: number; course_id: number; name: string; max_slots: number;
    schedule_day: string; schedule_start: string; schedule_end: string; room: string;
    enrollment_open_at: string | null; enrollment_close_at: string | null;
    course_name: string; course_code: string;
  }>();

  if (!group) {
    return c.json({ error: 'NOT_FOUND', message: 'Grupo no encontrado' }, 404);
  }

  // 3. Verificar ventana abierta (lee KV — O(1), no D1)
  const windowOpen = await isWindowOpen(c.env.KV, group.course_id);
  if (!windowOpen) {
    return c.json({ error: 'WINDOW_CLOSED', message: 'La ventana de matrícula no está abierta' }, 423);
  }

  // 4. Verificar que el estudiante no esté ya matriculado en este curso (misma regla: 1 grupo/curso)
  const sameCourse = await c.env.DB.prepare(`
    SELECT e.id FROM enrollments e
    JOIN lab_groups g ON g.id = e.group_id
    WHERE e.student_id = ? AND g.course_id = ? AND e.status = 'active'
  `).bind(payload.sub, group.course_id).first();

  if (sameCourse) {
    return c.json({ error: 'SAME_COURSE', message: 'Ya estás matriculado en este curso' }, 409);
  }

  // 5. Verificar cruce de horario
  const myGroups = await c.env.DB.prepare(`
    SELECT g.schedule_day, g.schedule_start, g.schedule_end
    FROM enrollments e
    JOIN lab_groups g ON g.id = e.group_id
    WHERE e.student_id = ? AND e.status = 'active'
  `).bind(payload.sub).all<{ schedule_day: string; schedule_start: string; schedule_end: string }>();

  for (const existing of myGroups.results) {
    if (existing.schedule_day === group.schedule_day) {
      const newStart = timeToMinutes(group.schedule_start);
      const newEnd   = timeToMinutes(group.schedule_end);
      const exStart  = timeToMinutes(existing.schedule_start);
      const exEnd    = timeToMinutes(existing.schedule_end);
      if (newStart < exEnd && newEnd > exStart) {
        return c.json({ error: 'SCHEDULE_CONFLICT', message: 'Cruce de horario con un grupo existente' }, 409);
      }
    }
  }

  // 6. Llamar al DO — reserva atómica de cupo (ADR-01)
  const doId = c.env.GROUP_SLOT.idFromName(`group-${groupId}`);
  const doStub = c.env.GROUP_SLOT.get(doId);
  const doRes = await doStub.fetch('https://do/enroll', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ studentId: payload.sub }),
  });
  const doData = await doRes.json<DoEnrollResponse>();

  if (!doData.enrolled) {
    return c.json({ error: 'NO_SLOTS', message: 'No hay cupos disponibles' }, 409);
  }

  // 7. Persistir en D1 (sistema de registro)
  let enrollmentId: number;
  try {
    const insert = await c.env.DB.prepare(
      'INSERT INTO enrollments (student_id, group_id, course_id) VALUES (?, ?, ?)'
    ).bind(payload.sub, groupId, group.course_id).run();
    enrollmentId = insert.meta.last_row_id as number;
  } catch {
    // D1 falló — revertir el DO
    await doStub.fetch('https://do/release', { method: 'POST', body: '{}' });
    return c.json({ error: 'INTERNAL_ERROR', message: 'Error al persistir la matrícula' }, 500);
  }

  // Invalidar caché KV del catálogo
  await c.env.KV.delete(`catalog:courses`);
  await c.env.KV.delete(`catalog:group:${groupId}`);

  // Registrar en audit_log
  await c.env.DB.prepare(
    "INSERT INTO audit_log (actor_id, action, entity, entity_id, detail) VALUES (?, 'ENROLL', 'enrollment', ?, ?)"
  ).bind(payload.sub, enrollmentId, JSON.stringify({ groupId, courseId: group.course_id })).run();

  // Generar PDF en background (no bloquea la response — ADR-06)
  const student = await c.env.DB.prepare('SELECT name, code FROM students WHERE id = ?')
    .bind(payload.sub).first<{ name: string; code: string }>();

  c.executionCtx.waitUntil(
    generateAndStorePdf(c.env.R2, {
      enrollmentId,
      studentName: student?.name ?? '',
      studentCode: student?.code ?? '',
      courseName: group.course_name,
      courseCode: group.course_code,
      groupName: group.name,
      scheduleDay: group.schedule_day,
      scheduleStart: group.schedule_start,
      scheduleEnd: group.schedule_end,
      room: group.room,
      enrolledAt: new Date().toISOString(),
    })
  );

  return c.json({
    enrollmentId,
    groupId,
    groupName: group.name,
    courseName: group.course_name,
    enrolledAt: new Date().toISOString(),
    certificateStatus: 'generating',
  }, 201);
});

// DELETE /api/enrollment/:id
app.delete('/:id', async (c) => {
  const payload = c.get('jwtPayload');
  const enrollmentId = parseInt(c.req.param('id'), 10);

  const enrollment = await c.env.DB.prepare(
    "SELECT e.id, e.group_id, g.course_id FROM enrollments e JOIN lab_groups g ON g.id = e.group_id WHERE e.id = ? AND e.student_id = ? AND e.status = 'active'"
  ).bind(enrollmentId, payload.sub).first<{ id: number; group_id: number; course_id: number }>();

  if (!enrollment) {
    return c.json({ error: 'NOT_FOUND', message: 'Matrícula no encontrada' }, 404);
  }

  const windowOpen = await isWindowOpen(c.env.KV, enrollment.course_id);
  if (!windowOpen) {
    return c.json({ error: 'WINDOW_CLOSED', message: 'La ventana de matrícula está cerrada' }, 423);
  }

  await c.env.DB.prepare("UPDATE enrollments SET status = 'withdrawn' WHERE id = ?").bind(enrollmentId).run();

  // Liberar cupo en DO
  const doId = c.env.GROUP_SLOT.idFromName(`group-${enrollment.group_id}`);
  const doStub = c.env.GROUP_SLOT.get(doId);
  await doStub.fetch('https://do/release', { method: 'POST', body: '{}' });

  await c.env.KV.delete('catalog:courses');
  await c.env.KV.delete(`catalog:group:${enrollment.group_id}`);

  await c.env.DB.prepare(
    "INSERT INTO audit_log (actor_id, action, entity, entity_id) VALUES (?, 'WITHDRAW', 'enrollment', ?)"
  ).bind(payload.sub, enrollmentId).run();

  return new Response(null, { status: 204 });
});

// GET /api/enrollment/mine
app.get('/mine', async (c) => {
  const payload = c.get('jwtPayload');

  const rows = await c.env.DB.prepare(`
    SELECT e.id as enrollment_id, e.enrolled_at, e.status,
           g.id as group_id, g.name as group_name,
           g.schedule_day, g.schedule_start, g.schedule_end, g.room,
           c.id as course_id, c.code as course_code, c.name as course_name
    FROM enrollments e
    JOIN lab_groups g ON g.id = e.group_id
    JOIN courses c ON c.id = g.course_id
    WHERE e.student_id = ? AND e.status = 'active'
    ORDER BY e.enrolled_at DESC
  `).bind(payload.sub).all<{
    enrollment_id: number; enrolled_at: string; status: string;
    group_id: number; group_name: string;
    schedule_day: string; schedule_start: string; schedule_end: string; room: string;
    course_id: number; course_code: string; course_name: string;
  }>();

  // Verificar si el PDF ya está en R2
  const results = await Promise.all(rows.results.map(async (row) => {
    const pdfObj = await c.env.R2.head(`certificates/${row.enrollment_id}.pdf`);
    return {
      enrollmentId: row.enrollment_id,
      group: {
        id: row.group_id, name: row.group_name,
        courseCode: row.course_code, courseName: row.course_name,
        scheduleDay: row.schedule_day, scheduleStart: row.schedule_start,
        scheduleEnd: row.schedule_end, room: row.room,
      },
      enrolledAt: row.enrolled_at,
      status: row.status,
      certificateReady: pdfObj !== null,
    };
  }));

  return c.json(results);
});

// WebSocket proxy al DO
app.get('/ws/group/:groupId', async (c) => {
  const groupId = c.req.param('groupId');
  const upgradeHeader = c.req.header('Upgrade');

  if (upgradeHeader !== 'websocket') {
    return c.json({ error: 'VALIDATION_ERROR', message: 'Se requiere upgrade a WebSocket' }, 426);
  }

  const doId = c.env.GROUP_SLOT.idFromName(`group-${groupId}`);
  const doStub = c.env.GROUP_SLOT.get(doId);

  return doStub.fetch(c.req.raw);
});

function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export default app;
