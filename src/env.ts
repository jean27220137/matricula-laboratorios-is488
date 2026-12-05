import type { GroupSlot } from './durable-objects/GroupSlot';

export interface Env {
  // D1 — base de datos relacional principal
  DB: D1Database;

  // Durable Objects — árbitro atómico de cupos
  GROUP_SLOT: DurableObjectNamespace<GroupSlot>;

  // KV — sesiones JWT + caché de catálogo
  KV: KVNamespace;

  // R2 — constancias de matrícula en PDF
  R2: R2Bucket;

  // Workers AI — asistente FAQ
  AI: Ai;

  // Secrets (inyectados via wrangler secret)
  JWT_SECRET: string;
  TURNSTILE_SECRET_KEY: string;

  // Vars
  ENVIRONMENT: string;
}
