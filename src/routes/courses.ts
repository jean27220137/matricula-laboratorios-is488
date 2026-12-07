import { Hono } from 'hono';
import type { Env } from '../env';
import { authMiddleware } from '../middleware/auth';
import { kvGet, kvSet } from '../lib/kv-cache';

const app = new Hono<{ Bindings: Env }>();

app.use('*', authMiddleware);

// GET /api/courses — catálogo completo con cupos en tiempo real
app.get('/', async (c) => {
  // Intentar desde caché KV (30s TTL)
  const cached = await kvGet<unknown[]>(c.env.KV, 'catalog:courses');
  if (cached) {
    return c.json(cached);
  }

  const courses = await c.env.DB.prepare(`
    SELECT c.id, c.code, c.name, c.semester,
           g.id as group_id, g.name as group_name, g.max_slots,
           g.schedule_day, g.schedule_start, g.schedule_end, g.room,
           g.enrollment_open_at, g.enrollment_close_at
    FROM courses c
    JOIN lab_groups g ON g.course_id = c.id
    ORDER BY c.code, g.room,
      CASE g.schedule_day
        WHEN 'Lunes'     THEN 1
        WHEN 'Martes'    THEN 2
        WHEN 'Miércoles' THEN 3
        WHEN 'Jueves'    THEN 4
        WHEN 'Viernes'   THEN 5
        WHEN 'Sábado'    THEN 6
        WHEN 'Domingo'   THEN 7
        ELSE 8
      END,
      g.schedule_start
  `).all<{
    id: number; code: string; name: string; semester: string;
    group_id: number; group_name: string; max_slots: number;
    schedule_day: string; schedule_start: string; schedule_end: string;
    room: string; enrollment_open_at: string | null; enrollment_close_at: string | null;
  }>();

  // Fetch todos los DO y KV en paralelo (evita 85 awaits secuenciales)
  const enriched = await Promise.all(courses.results.map(async (row) => {
    const doId = c.env.GROUP_SLOT.idFromName(`group-${row.group_id}`);
    const doStub = c.env.GROUP_SLOT.get(doId);

    const [slotsData, windowValue] = await Promise.all([
      doStub.fetch('https://do/slots')
        .then(r => r.json<{ slotsAvailable: number }>())
        .catch(() => ({ slotsAvailable: row.max_slots })),
      c.env.KV.get(`enrollment:window:group:${row.group_id}:open`)
        .catch(() => null),
    ]);

    return { row, slotsAvailable: slotsData.slotsAvailable, windowOpen: !!windowValue };
  }));

  const courseMap = new Map<number, { id: number; code: string; name: string; semester: string; groups: unknown[] }>();
  for (const { row, slotsAvailable, windowOpen } of enriched) {
    if (!courseMap.has(row.id)) {
      courseMap.set(row.id, { id: row.id, code: row.code, name: row.name, semester: row.semester, groups: [] });
    }
    courseMap.get(row.id)!.groups.push({
      id: row.group_id,
      name: row.group_name,
      maxSlots: row.max_slots,
      slotsAvailable,
      scheduleDay: row.schedule_day,
      scheduleStart: row.schedule_start,
      scheduleEnd: row.schedule_end,
      room: row.room,
      enrollmentOpenAt: row.enrollment_open_at,
      enrollmentCloseAt: row.enrollment_close_at,
      windowOpen,
    });
  }

  const result = Array.from(courseMap.values());
  await kvSet(c.env.KV, 'catalog:courses', result, 60);

  return c.json(result);
});

// GET /api/courses/:courseId/groups/:groupId
app.get('/:courseId/groups/:groupId', async (c) => {
  const groupId = parseInt(c.req.param('groupId'), 10);

  const cached = await kvGet<unknown>(c.env.KV, `catalog:group:${groupId}`);
  if (cached) return c.json(cached);

  const row = await c.env.DB.prepare(`
    SELECT g.*, c.id as course_id_val, c.code as course_code
    FROM lab_groups g
    JOIN courses c ON c.id = g.course_id
    WHERE g.id = ?
  `).bind(groupId).first<{
    id: number; course_id: number; name: string; max_slots: number;
    schedule_day: string; schedule_start: string; schedule_end: string;
    room: string; enrollment_open_at: string | null; enrollment_close_at: string | null;
    course_id_val: number; course_code: string;
  }>();

  if (!row) return c.json({ error: 'NOT_FOUND', message: 'Grupo no encontrado' }, 404);

  const doId = c.env.GROUP_SLOT.idFromName(`group-${groupId}`);
  const doStub = c.env.GROUP_SLOT.get(doId);
  let slotsAvailable = row.max_slots;
  try {
    const doRes = await doStub.fetch('https://do/slots');
    const doData = await doRes.json<{ slotsAvailable: number }>();
    slotsAvailable = doData.slotsAvailable;
  } catch { /* fallback */ }

  const windowOpen = !!(await c.env.KV.get(`enrollment:window:${row.course_id}:open`));

  const enrolled = await c.env.DB.prepare(
    "SELECT COUNT(*) as n FROM enrollments WHERE group_id = ? AND status = 'active'"
  ).bind(groupId).first<{ n: number }>();

  const result = {
    id: row.id, courseId: row.course_id, name: row.name,
    maxSlots: row.max_slots, slotsAvailable,
    scheduleDay: row.schedule_day, scheduleStart: row.schedule_start, scheduleEnd: row.schedule_end,
    room: row.room, enrollmentOpenAt: row.enrollment_open_at, enrollmentCloseAt: row.enrollment_close_at,
    windowOpen, enrolledStudents: enrolled?.n ?? 0,
  };

  await kvSet(c.env.KV, `catalog:group:${groupId}`, result, 60);
  return c.json(result);
});

export default app;
