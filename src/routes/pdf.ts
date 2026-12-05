import { Hono } from 'hono';
import type { Env } from '../env';
import { authMiddleware } from '../middleware/auth';

const app = new Hono<{ Bindings: Env }>();

app.use('*', authMiddleware);

// GET /api/certificate/:enrollmentId
app.get('/:enrollmentId', async (c) => {
  const enrollmentId = parseInt(c.req.param('enrollmentId'), 10);
  const payload = c.get('jwtPayload');

  // Verificar que el enrollment pertenece al estudiante
  const enrollment = await c.env.DB.prepare(
    "SELECT id FROM enrollments WHERE id = ? AND student_id = ? AND status = 'active'"
  ).bind(enrollmentId, payload.sub).first();

  if (!enrollment) {
    return c.json({ error: 'NOT_FOUND', message: 'Matrícula no encontrada' }, 404);
  }

  // Verificar si el PDF existe en R2
  const obj = await c.env.R2.head(`certificates/${enrollmentId}.pdf`);
  if (!obj) {
    return c.json({ status: 'generating', retryAfter: 2 }, 202);
  }

  // Redirigir a ruta de descarga directa
  return c.redirect(`/api/certificate/${enrollmentId}/download`, 302);
});

// GET /api/certificate/:enrollmentId/download — descarga directa desde R2
app.get('/:enrollmentId/download', async (c) => {
  const enrollmentId = parseInt(c.req.param('enrollmentId'), 10);
  const payload = c.get('jwtPayload');

  const enrollment = await c.env.DB.prepare(
    "SELECT id FROM enrollments WHERE id = ? AND student_id = ? AND status = 'active'"
  ).bind(enrollmentId, payload.sub).first();

  if (!enrollment) {
    return c.json({ error: 'NOT_FOUND' }, 404);
  }

  const obj = await c.env.R2.get(`certificates/${enrollmentId}.pdf`);
  if (!obj) {
    return c.json({ status: 'generating', retryAfter: 2 }, 202);
  }

  const headers = new Headers();
  headers.set('Content-Type', 'application/pdf');
  headers.set('Content-Disposition', `attachment; filename="constancia-${enrollmentId}.pdf"`);
  headers.set('Cache-Control', 'private, max-age=300');

  return new Response(obj.body, { headers });
});

export default app;
