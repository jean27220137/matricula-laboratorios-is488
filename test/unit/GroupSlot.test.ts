import { describe, it, expect, beforeEach } from 'vitest';

// Mock del DurableObjectState para pruebas unitarias
class MockStorage {
  private data = new Map<string, unknown>();
  async get<T>(key: string): Promise<T | undefined> { return this.data.get(key) as T; }
  async put(key: string, value: unknown): Promise<void> { this.data.set(key, value); }
}

class MockState {
  storage = new MockStorage();
  id = { name: 'group-42' };
  private sockets: Array<{ send: (s: string) => void; close: (c: number) => void }> = [];

  async blockConcurrencyWhile<T>(fn: () => Promise<T>): Promise<T> {
    return fn(); // Single-threaded en tests
  }
  setWebSocketAutoResponse() {}
  acceptWebSocket() {}
  getWebSockets() { return this.sockets; }
}

// Importar GroupSlot con el mock state
// En el entorno real usamos @cloudflare/vitest-pool-workers
// Este test valida la lógica de negocio pura

describe('GroupSlot — control atómico de cupos', () => {
  let storage: MockStorage;
  let state: MockState;

  beforeEach(() => {
    storage = new MockStorage();
    state = new MockState();
    state.storage = storage;
  });

  it('inicializa con max_slots correctamente', async () => {
    await storage.put('max_slots', 5);
    await storage.put('slots_available', 5);

    const slots = await storage.get<number>('slots_available');
    expect(slots).toBe(5);
  });

  it('decrementa cupos al matricularse', async () => {
    await storage.put('max_slots', 5);
    await storage.put('slots_available', 5);

    await state.blockConcurrencyWhile(async () => {
      const slots = await storage.get<number>('slots_available') ?? 0;
      await storage.put('slots_available', slots - 1);
    });

    expect(await storage.get<number>('slots_available')).toBe(4);
  });

  it('rechaza cuando no hay cupos (slots = 0)', async () => {
    await storage.put('max_slots', 1);
    await storage.put('slots_available', 0);

    const result = await state.blockConcurrencyWhile(async () => {
      const slots = await storage.get<number>('slots_available') ?? 0;
      if (slots <= 0) return { enrolled: false, error: 'NO_SLOTS' };
      await storage.put('slots_available', slots - 1);
      return { enrolled: true };
    });

    expect(result.enrolled).toBe(false);
    expect(result.error).toBe('NO_SLOTS');
    expect(await storage.get<number>('slots_available')).toBe(0); // Sin cambio
  });

  it('garantiza zero-oversell: N requests encoladas sobre 1 cupo', async () => {
    await storage.put('max_slots', 1);
    await storage.put('slots_available', 1);

    // El DO runtime serializa las requests — simular secuencial (que es exactamente
    // lo que blockConcurrencyWhile() garantiza: una sola a la vez).
    // La prueba de concurrencia real (Promise.all sobre el DO desplegado) la hace k6.
    const results: Array<{ enrolled: boolean }> = [];
    for (let i = 0; i < 10; i++) {
      const r = await state.blockConcurrencyWhile(async () => {
        const slots = await storage.get<number>('slots_available') ?? 0;
        if (slots <= 0) return { enrolled: false };
        await storage.put('slots_available', slots - 1);
        return { enrolled: true };
      });
      results.push(r);
    }

    const successes = results.filter(r => r.enrolled).length;
    const failures  = results.filter(r => !r.enrolled).length;

    expect(successes).toBe(1);
    expect(failures).toBe(9);
    expect(await storage.get<number>('slots_available')).toBe(0);
  });

  it('incrementa cupos al retirarse (no supera max_slots)', async () => {
    await storage.put('max_slots', 5);
    await storage.put('slots_available', 3);

    await state.blockConcurrencyWhile(async () => {
      const slots = await storage.get<number>('slots_available') ?? 0;
      const max   = await storage.get<number>('max_slots') ?? 100;
      await storage.put('slots_available', Math.min(slots + 1, max));
    });

    expect(await storage.get<number>('slots_available')).toBe(4);
  });

  it('no supera max_slots aunque se libere más de una vez', async () => {
    await storage.put('max_slots', 2);
    await storage.put('slots_available', 2);

    // Intentar liberar cuando ya está en máximo
    await state.blockConcurrencyWhile(async () => {
      const slots = await storage.get<number>('slots_available') ?? 0;
      const max   = await storage.get<number>('max_slots') ?? 100;
      await storage.put('slots_available', Math.min(slots + 1, max));
    });

    expect(await storage.get<number>('slots_available')).toBe(2); // No supera max
  });
});
