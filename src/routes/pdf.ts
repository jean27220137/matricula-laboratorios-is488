import { Hono } from 'hono';
import type { Env } from '../env';
import { authMiddleware } from '../middleware/auth';
import { buildCombinedPdfBytes } from '../lib/pdf';
import type { PdfData } from '../lib/pdf';

const app = new Hono<{ Bindings: Env }>();

app.use('*', authMiddleware);

// GET /api/certificate/combined — PDF con todas las matrículas activas del estudiante
app.get('/combined', async (c) => {
  const payload = c.get('jwtPayload');

  const rows = await c.env.DB.prepare(`
    SELECT e.id as enrollmentId, s.name as studentName, s.code as studentCode,
           c.name as courseName, c.code as courseCode, g.name as groupName,
           g.schedule_day as scheduleDay, g.schedule_start as scheduleStart,
           g.schedule_end as scheduleEnd, g.room, e.enrolled_at as enrolledAt
    FROM enrollments e
    JOIN lab_groups g ON g.id = e.group_id
    JOIN courses c ON c.id = g.course_id
    JOIN students s ON s.id = e.student_id
    WHERE e.student_id = ? AND e.status = 'active'
    ORDER BY e.enrolled_at ASC
  `).bind(payload.sub).all<PdfData>();

  if (!rows.results.length) {
    return c.json({ error: 'NO_ENROLLMENTS', message: 'No tienes matrículas activas' }, 404);
  }

  const pdfBytes = buildCombinedPdfBytes(rows.results);
  const studentCode = rows.results[0].studentCode;

  return new Response(pdfBytes, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="matriculas-${studentCode}.pdf"`,
      'Cache-Control': 'private, no-cache',
    },
  });
});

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
