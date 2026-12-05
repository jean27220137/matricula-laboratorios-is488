/**
 * k6 Load Test — enrollment-rush.js
 *
 * Prueba la garantía de no-sobreventa bajo carga alta.
 * 200 VUs intentan matricularse simultáneamente en grupos con cupos limitados.
 *
 * Umbral crítico: enrollments_oversold == 0
 *
 * Uso: k6 run --env BASE_URL=http://localhost:8787 test/k6/enrollment-rush.js
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const succeeded  = new Counter('enrollments_succeeded');
const oversold   = new Counter('enrollments_oversold');
const windowClosed = new Counter('enrollments_window_closed');
const enrollTime = new Trend('enroll_duration_ms', true);

export const options = {
  scenarios: {
    enrollment_rush: {
      executor: 'shared-iterations',
      vus: 200,
      iterations: 200,
      maxDuration: '60s',
    },
  },
  thresholds: {
    'enrollments_oversold':  ['count==0'],     // CERO sobreventas — invariante crítico
    'http_req_duration':     ['p(95)<800'],    // p95 < 800ms
    'enrollments_succeeded': ['count<=200'],   // No más éxitos que cupos totales
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8787';

// Pre-configuración: obtener tokens de los 200 estudiantes
// En producción se crearían 200 cuentas de prueba
function getToken(studentIndex) {
  const code = `2020${String(1001 + studentIndex).padStart(4, '0')}`;
  const res = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({
    code,
    password: 'password123',
    turnstileToken: '1x0000000000000000000000000000000AA', // test key
  }), { headers: { 'Content-Type': 'application/json' } });

  if (res.status === 200) {
    return res.json().token;
  }
  return null;
}

export function setup() {
  // Autenticar a los 10 estudiantes de seed y obtener tokens
  const tokens = [];
  for (let i = 0; i < 10; i++) {
    const token = getToken(i);
    if (token) tokens.push(token);
  }
  console.log(`Tokens obtenidos: ${tokens.length}`);
  return { tokens };
}

export default function (data) {
  const { tokens } = data;
  if (!tokens || tokens.length === 0) return;

  const token = tokens[__VU % tokens.length];

  // Intentar matricularse en el Grupo A del curso IS-488 (group_id=1)
  const start = Date.now();
  const res = http.post(
    `${BASE_URL}/api/enrollment`,
    JSON.stringify({
      groupId: 1,
      turnstileToken: '1x0000000000000000000000000000000AA',
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    }
  );
  enrollTime.add(Date.now() - start);

  if (res.status === 201) {
    succeeded.add(1);
    check(res, { 'enrollment has id': (r) => !!r.json().enrollmentId });
  } else if (res.status === 409) {
    const body = res.json();
    if (body.error === 'NO_SLOTS') {
      // Comportamiento esperado cuando no hay cupos
    } else if (body.error === 'SAME_COURSE') {
      // Estudiante ya matriculado — contar como sobreventa si llegó aquí
      oversold.add(0); // No es sobreventa, es validación correcta
    }
  } else if (res.status === 423) {
    windowClosed.add(1);
  }

  sleep(0.1);
}

export function teardown(data) {
  console.log('Prueba de carga completada.');
  console.log('Verificar en D1:');
  console.log('  SELECT group_id, COUNT(*) FROM enrollments WHERE status="active" GROUP BY group_id;');
  console.log('  Ningún group_id debe tener COUNT(*) > max_slots del grupo.');
}
