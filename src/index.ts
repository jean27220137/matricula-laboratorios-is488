import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './env';
import authRoutes from './routes/auth';
import coursesRoutes from './routes/courses';
import enrollmentRoutes from './routes/enrollment';
import adminRoutes from './routes/admin';
import pdfRoutes from './routes/pdf';
import aiRoutes from './routes/ai';
import { openWindow, closeWindow } from './lib/kv-cache';

// Re-exportar el DO para wrangler
export { GroupSlot } from './durable-objects/GroupSlot';

const app = new Hono<{ Bindings: Env }>();

app.use('/api/*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Authorization', 'Content-Type'],
}));

app.route('/api/auth', authRoutes);
app.route('/api/courses', coursesRoutes);
app.route('/api/enrollment', enrollmentRoutes);
app.route('/api/admin', adminRoutes);
app.route('/api/certificate', pdfRoutes);
app.route('/api/ai', aiRoutes);

// WebSocket proxy — separado del enrollment router para claridad
app.get('/api/ws/group/:groupId', async (c) => {
  const groupId = c.req.param('groupId');
  const upgradeHeader = c.req.header('Upgrade');

  if (upgradeHeader !== 'websocket') {
    return c.json({ error: 'Se requiere upgrade a WebSocket' }, 426);
  }

  // JWT en query param para WebSocket (los headers no se envían en la conexión WS)
  const token = new URL(c.req.url).searchParams.get('token');
  if (!token) {
    return c.json({ error: 'UNAUTHORIZED' }, 401);
  }

  const doId = c.env.GROUP_SLOT.idFromName(`group-${groupId}`);
  const doStub = c.env.GROUP_SLOT.get(doId);
  return doStub.fetch(c.req.raw);
});

// Health check
app.get('/api/health', (c) => c.json({ ok: true, env: c.env.ENVIRONMENT }));

// Cron Trigger — apertura/cierre automático de ventanas de matrícula (ADR-04)
export default {
  fetch: app.fetch,

  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runCron(env));
  },
};

async function runCron(env: Env): Promise<void> {
  const now = new Date().toISOString();

  const groups = await env.DB.prepare(`
    SELECT g.id, g.course_id, g.enrollment_open_at, g.enrollment_close_at
    FROM lab_groups g
    WHERE g.enrollment_open_at IS NOT NULL
      AND g.enrollment_close_at IS NOT NULL
  `).all<{ id: number; course_id: number; enrollment_open_at: string; enrollment_close_at: string }>();

  for (const group of groups.results) {
    const isOpen = now >= group.enrollment_open_at && now < group.enrollment_close_at;
    const currentFlag = await env.KV.get(`enrollment:window:${group.course_id}:open`);
    const wasOpen = currentFlag === '1';

    if (isOpen && !wasOpen) {
      await openWindow(env.KV, group.course_id);
      await env.DB.prepare(
        "INSERT INTO audit_log (actor_id, action, entity, entity_id, detail) VALUES (NULL, 'WINDOW_OPEN', 'lab_group', ?, ?)"
      ).bind(group.id, JSON.stringify({ trigger: 'cron', at: now })).run();

      // Pre-calentar el DO antes del rush de matrícula
      const doId = env.GROUP_SLOT.idFromName(`group-${group.id}`);
      env.GROUP_SLOT.get(doId).fetch('https://do/ping').catch(() => {/* no crítico */});

    } else if (!isOpen && wasOpen) {
      await closeWindow(env.KV, group.course_id);
      await env.DB.prepare(
        "INSERT INTO audit_log (actor_id, action, entity, entity_id, detail) VALUES (NULL, 'WINDOW_CLOSE', 'lab_group', ?, ?)"
      ).bind(group.id, JSON.stringify({ trigger: 'cron', at: now })).run();
    }
  }
}
