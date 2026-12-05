import type { Context, Next } from 'hono';
import { verifyJwt } from '../lib/jwt';
import type { Env } from '../env';
import type { JwtPayload } from '../types';

declare module 'hono' {
  interface ContextVariableMap {
    jwtPayload: JwtPayload;
  }
}

export async function authMiddleware(c: Context<{ Bindings: Env }>, next: Next): Promise<Response | void> {
  const authHeader = c.req.header('Authorization');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return c.json({ error: 'UNAUTHORIZED', message: 'Token requerido' }, 401);
  }

  const payload = await verifyJwt(token, c.env.JWT_SECRET);
  if (!payload) {
    return c.json({ error: 'UNAUTHORIZED', message: 'Token inválido o expirado' }, 401);
  }

  // Verificar que la sesión siga activa en KV (allow-list server-side)
  const sessionKey = `session:${payload.jti}`;
  const sessionExists = await c.env.KV.get(sessionKey);
  if (!sessionExists) {
    return c.json({ error: 'UNAUTHORIZED', message: 'Sesión expirada o cerrada' }, 401);
  }

  c.set('jwtPayload', payload);
  await next();
}
