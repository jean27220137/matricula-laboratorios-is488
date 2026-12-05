import { Hono } from 'hono';
import type { Env } from '../env';
import { authMiddleware } from '../middleware/auth';
import { requireRole } from '../middleware/role';
import { openWindow, closeWindow } from '../lib/kv-cache';

const app = new Hono<{ Bindings: Env }>();

app.use('*', authMiddleware);
app.use('*', requireRole('admin'));

// POST /api/admin/courses
app.post('/courses', async (c) => {
  const body = await c.req.json<{ code?: string; name?: string; semester?: string }>();
  const { code, name, semester } = body;

  if (!code || !name || !semester) {
    return c.json({ error: 'VALIDATION_ERROR', message: 'code, name y semester requeridos' }, 400);
  }

  const payload = c.get('jwtPayload');
  const result = await c.env.DB.prepare(
    'INSERT INTO courses (code, name, semester, teacher_id) VALUES (?, ?, ?, ?)'
  ).bind(code, name, semester, payload.sub).run();

  return c.json({ id: result.meta.last_row_id, code, name, semester }, 201);
});

// POST /api/admin/courses/:courseId/groups
app.post('/courses/:courseId/groups', async (c) => {
  const courseId = parseInt(c.req.param('courseId'), 10);
  const body = await c.req.json<{
    name?: string; maxSlots?: number;
    scheduleDay?: string; scheduleStart?: string; scheduleEnd?: string; room?: string;
  }>();

  const { name, maxSlots = 20, scheduleDay, scheduleStart, scheduleEnd, room = '' } = body;
  if (!name || !scheduleDay || !scheduleStart || !scheduleEnd) {
    return c.json({ error: 'VALIDATION_ERROR', message: 'name, scheduleDay, scheduleStart, scheduleEnd requeridos' }, 400);
  }

  const result = await c.env.DB.prepare(
    'INSERT INTO lab_groups (course_id, name, max_slots, schedule_day, schedule_start, schedule_end, room) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).bind(courseId, name, maxSlots, scheduleDay, scheduleStart, scheduleEnd, room).run();

  const groupId = result.meta.last_row_id as number;

  // Inicializar el DO con max_slots
  const doId = c.env.GROUP_SLOT.idFromName(`group-${groupId}`);
  const doStub = c.env.GROUP_SLOT.get(doId);
  await doStub.fetch('https://do/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ maxSlots }),
  });

  await c.env.DB.prepare(
    "INSERT INTO audit_log (actor_id, action, entity, entity_id, detail) VALUES (?, 'GROUP_CREATED', 'lab_group', ?, ?)"
  ).bind(c.get('jwtPayload').sub, groupId, JSON.stringify({ courseId, name, maxSlots })).run();

  return c.json({ id: groupId, courseId, name, maxSlots, scheduleDay, scheduleStart, scheduleEnd, room }, 201);
});

// PUT /api/admin/groups/:groupId/window
app.put('/groups/:groupId/window', async (c) => {
  const groupId = parseInt(c.req.param('groupId'), 10);
  const body = await c.req.json<{ openAt?: string; closeAt?: string }>();
  const { openAt, closeAt } = body;

  if (!openAt || !closeAt) {
    return c.json({ error: 'VALIDATION_ERROR', message: 'openAt y closeAt requeridos' }, 400);
  }

  await c.env.DB.prepare(
    'UPDATE lab_groups SET enrollment_open_at = ?, enrollment_close_at = ? WHERE id = ?'
  ).bind(openAt, closeAt, groupId).run();

  // Si la ventana ya debe estar abierta, actualizar KV ahora
  const now = new Date().toISOString();
  const group = await c.env.DB.prepare('SELECT course_id FROM lab_groups WHERE id = ?').bind(groupId).first<{ course_id: number }>();
  if (group && openAt <= now && closeAt > now) {
    await openWindow(c.env.KV, group.course_id);
  }

  await c.env.DB.prepare(
    "INSERT INTO audit_log (actor_id, action, entity, entity_id, detail) VALUES (?, 'WINDOW_OPEN', 'lab_group', ?, ?)"
  ).bind(c.get('jwtPayload').sub, groupId, JSON.stringify({ openAt, closeAt })).run();

  await c.env.KV.delete('catalog:courses');
  return c.json({ groupId, openAt, closeAt });
});

// PUT /api/admin/groups/:groupId/window/close — cierre manual inmediato
app.put('/groups/:groupId/window/close', async (c) => {
  const groupId = parseInt(c.req.param('groupId'), 10);
  const group = await c.env.DB.prepare('SELECT course_id FROM lab_groups WHERE id = ?').bind(groupId).first<{ course_id: number }>();
  if (!group) return c.json({ error: 'NOT_FOUND' }, 404);

  await closeWindow(c.env.KV, group.course_id);
  const closedAt = new Date().toISOString();
  await c.env.DB.prepare('UPDATE lab_groups SET enrollment_close_at = ? WHERE id = ?').bind(closedAt, groupId).run();

  await c.env.DB.prepare(
    "INSERT INTO audit_log (actor_id, action, entity, entity_id) VALUES (?, 'WINDOW_CLOSE', 'lab_group', ?)"
  ).bind(c.get('jwtPayload').sub, groupId).run();

  return c.json({ groupId, closed: true, closedAt });
});

// GET /api/admin/groups/:groupId/enrollments
app.get('/groups/:groupId/enrollments', async (c) => {
  const groupId = parseInt(c.req.param('groupId'), 10);

  const group = await c.env.DB.prepare('SELECT name, max_slots FROM lab_groups WHERE id = ?')
    .bind(groupId).first<{ name: string; max_slots: number }>();
  if (!group) return c.json({ error: 'NOT_FOUND' }, 404);

  const rows = await c.env.DB.prepare(`
    SELECT s.id as student_id, s.code, s.name, s.email, e.enrolled_at
    FROM enrollments e
    JOIN students s ON s.id = e.student_id
    WHERE e.group_id = ? AND e.status = 'active'
    ORDER BY e.enrolled_at ASC
  `).bind(groupId).all<{ student_id: number; code: string; name: string; email: string; enrolled_at: string }>();

  return c.json({
    groupId, groupName: group.name,
    maxSlots: group.max_slots,
    enrolled: rows.results.length,
    students: rows.results,
  });
});

// GET /api/admin/groups/:groupId/export — CSV
app.get('/groups/:groupId/export', async (c) => {
  const groupId = parseInt(c.req.param('groupId'), 10);

  const rows = await c.env.DB.prepare(`
    SELECT s.code, s.name, s.email, e.enrolled_at
    FROM enrollments e
    JOIN students s ON s.id = e.student_id
    WHERE e.group_id = ? AND e.status = 'active'
    ORDER BY e.enrolled_at ASC
  `).bind(groupId).all<{ code: string; name: string; email: string; enrolled_at: string }>();

  const lines = ['code,name,email,enrolled_at',
    ...rows.results.map(r => `${r.code},"${r.name}",${r.email},${r.enrolled_at}`)
  ];

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="grupo-${groupId}.csv"`,
    },
  });
});

// POST /api/admin/init-groups — inicializa los DOs de todos los grupos existentes
// Necesario para grupos creados via migración SQL (no via API)
app.post('/init-groups', async (c) => {
  const groups = await c.env.DB.prepare('SELECT id, max_slots FROM lab_groups').all<{ id: number; max_slots: number }>();

  const results = await Promise.allSettled(groups.results.map(async g => {
    const doId = c.env.GROUP_SLOT.idFromName(`group-${g.id}`);
    const doStub = c.env.GROUP_SLOT.get(doId);
    const res = await doStub.fetch('https://do/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maxSlots: g.max_slots }),
    });
    return { groupId: g.id, maxSlots: g.max_slots, ok: res.ok };
  }));

  const initialized = results.filter(r => r.status === 'fulfilled').length;
  return c.json({ initialized, total: groups.results.length });
});

export default app;
