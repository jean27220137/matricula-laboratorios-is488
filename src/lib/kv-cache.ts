import type { KVNamespace } from '@cloudflare/workers-types';

export async function kvGet<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const val = await kv.get(key, 'json');
  return val as T | null;
}

export async function kvSet<T>(kv: KVNamespace, key: string, value: T, ttlSeconds?: number): Promise<void> {
  const opts = ttlSeconds ? { expirationTtl: ttlSeconds } : undefined;
  await kv.put(key, JSON.stringify(value), opts);
}

export async function kvDel(kv: KVNamespace, key: string): Promise<void> {
  await kv.delete(key);
}

export async function isWindowOpen(kv: KVNamespace, courseId: number): Promise<boolean> {
  const val = await kv.get(`enrollment:window:${courseId}:open`);
  return val === '1';
}

export async function openWindow(kv: KVNamespace, courseId: number): Promise<void> {
  await kv.put(`enrollment:window:${courseId}:open`, '1');
}

export async function closeWindow(kv: KVNamespace, courseId: number): Promise<void> {
  await kv.delete(`enrollment:window:${courseId}:open`);
}
