import { describe, it, expect } from 'vitest';
import { signJwt, verifyJwt, generateJti } from '../../src/lib/jwt';

const SECRET = 'test_secret_32_bytes_long_string!!';

describe('JWT — firma y verificación', () => {
  it('genera y verifica un JWT válido', async () => {
    const jti = generateJti();
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = await signJwt({ sub: 42, role: 'student', jti, exp }, SECRET);

    expect(token).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);

    const payload = await verifyJwt(token, SECRET);
    expect(payload).not.toBeNull();
    expect(payload?.sub).toBe(42);
    expect(payload?.role).toBe('student');
    expect(payload?.jti).toBe(jti);
  });

  it('rechaza token con firma incorrecta', async () => {
    const jti = generateJti();
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = await signJwt({ sub: 1, role: 'student', jti, exp }, SECRET);

    const payload = await verifyJwt(token, 'wrong_secret_different_key_here!!');
    expect(payload).toBeNull();
  });

  it('rechaza token expirado', async () => {
    const jti = generateJti();
    const exp = Math.floor(Date.now() / 1000) - 1; // expirado hace 1 segundo
    const token = await signJwt({ sub: 1, role: 'student', jti, exp }, SECRET);

    const payload = await verifyJwt(token, SECRET);
    expect(payload).toBeNull();
  });

  it('rechaza token malformado', async () => {
    expect(await verifyJwt('not.a.jwt', SECRET)).toBeNull();
    expect(await verifyJwt('', SECRET)).toBeNull();
    expect(await verifyJwt('only_one_part', SECRET)).toBeNull();
  });

  it('genera JTIs únicos', () => {
    const jtis = new Set(Array.from({ length: 100 }, generateJti));
    expect(jtis.size).toBe(100);
  });
});
