import type { Context, Next } from 'hono';
import type { Env } from '../env';
import type { Role } from '../types';

export function requireRole(role: Role) {
  return async (c: Context<{ Bindings: Env }>, next: Next): Promise<Response | void> => {
    const payload = c.get('jwtPayload');
    if (!payload || payload.role !== role) {
      return c.json({ error: 'FORBIDDEN', message: 'Rol insuficiente' }, 403);
    }
    await next();
  };
}
