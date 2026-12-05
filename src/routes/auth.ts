import { Hono } from 'hono';
import type { Env } from '../env';
import { signJwt, verifyJwt, generateJti } from '../lib/jwt';
import { verifyTurnstile } from '../lib/turnstile';
import { authMiddleware } from '../middleware/auth';

const app = new Hono<{ Bindings: Env }>();

const PBKDF2_ITERATIONS = 100_000;

async function hashPassword(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  // Formato: "pbkdf2$sha256$100000$<salt>$<hash>"
  const parts = storedHash.split('$');
  if (parts.length !== 5) return false;
  const salt = parts[3] ?? '';
  const expected = parts[4] ?? '';
  const computed = await hashPassword(password, salt);
  return computed === expected;
}

// POST /api/auth/login
app.post('/login', async (c) => {
  const body = await c.req.json<{ code?: string; password?: string; turnstileToken?: string }>();
  const { code, password, turnstileToken } = body;

  if (!code || !password || !turnstileToken) {
    return c.json({ error: 'VALIDATION_ERROR', message: 'code, password y turnstileToken requeridos' }, 400);
  }

  // Verificar Turnstile (omitir en development para pruebas)
  const ip = c.req.header('CF-Connecting-IP');
  if (c.env.ENVIRONMENT !== 'development') {
    const turnstileOk = await verifyTurnstile(turnstileToken, c.env.TURNSTILE_SECRET_KEY, ip);
    if (!turnstileOk) {
      return c.json({ error: 'TURNSTILE_FAILED', message: 'Verificación de seguridad fallida' }, 403);
    }
  }

  // Buscar estudiante por código
  const student = await c.env.DB.prepare(
    'SELECT id, code, name, email, password_hash, role FROM students WHERE code = ?'
  ).bind(code).first<{ id: number; code: string; name: string; email: string; password_hash: string; role: string }>();

  if (!student) {
    return c.json({ error: 'UNAUTHORIZED', message: 'Código o contraseña incorrectos' }, 401);
  }

  const valid = await verifyPassword(password, student.password_hash);
  if (!valid) {
    return c.json({ error: 'UNAUTHORIZED', message: 'Código o contraseña incorrectos' }, 401);
  }

  // Emitir JWT + guardar en KV
  const jti = generateJti();
  const exp = Math.floor(Date.now() / 1000) + 4 * 3600;
  const token = await signJwt({ sub: student.id, role: student.role as 'student' | 'admin', jti, exp }, c.env.JWT_SECRET);
  await c.env.KV.put(`session:${jti}`, token, { expirationTtl: 4 * 3600 });

  // Registrar en audit_log
  await c.env.DB.prepare(
    "INSERT INTO audit_log (actor_id, action, entity, entity_id, detail) VALUES (?, 'LOGIN', 'student', ?, ?)"
  ).bind(student.id, student.id, JSON.stringify({ ip })).run();

  return c.json({ token, role: student.role, name: student.name, studentId: student.id }, 200);
});

// POST /api/auth/logout
app.post('/logout', authMiddleware, async (c) => {
  const payload = c.get('jwtPayload');
  await c.env.KV.delete(`session:${payload.jti}`);

  await c.env.DB.prepare(
    "INSERT INTO audit_log (actor_id, action, entity, entity_id) VALUES (?, 'LOGOUT', 'student', ?)"
  ).bind(payload.sub, payload.sub).run();

  return new Response(null, { status: 204 });
});

export default app;
