# Sistema de Matrícula a Laboratorios — IS-488 UNSCH

Examen final del curso **IS-488 Arquitectura de Software**  
Universidad Nacional de San Cristóbal de Huamanga (UNSCH), Ayacucho, Perú.

Desplegado 100% en **Cloudflare free plan** sin costo operativo.

**URL de producción:** https://matricula-laboratorios.jean-ramos-27.workers.dev

---

## Resumen de arquitectura

El problema central es la alta concurrencia al abrir la ventana de matrícula: todos los estudiantes entran al mismo tiempo sobre pocos cupos. La solución usa **Durable Objects** como árbitro atómico — un event loop single-threaded por grupo que garantiza zero-oversell sin importar cuántos Workers simultáneos intenten matricular al mismo tiempo.

```
Browser → Cloudflare CDN
            └─► Worker (Hono API)
                    ├─► D1 (SQLite)         — datos relacionales
                    ├─► Durable Object      — control atómico de cupos (ADR-01)
                    ├─► KV                  — caché + sesiones JWT
                    ├─► R2                  — constancias PDF
                    ├─► Workers AI          — asistente FAQ
                    └─► Turnstile           — anti-bot
```

## Stack tecnológico

| Capa | Tecnología |
|------|-----------|
| Backend/API | Cloudflare Workers + Hono |
| Frontend | React 18 + Vite (Workers Static Assets) |
| Base de datos | Cloudflare D1 (SQLite) |
| Concurrencia | Durable Objects (`blockConcurrencyWhile`) |
| Real-time | WebSocket Hibernation API |
| Archivos | Cloudflare R2 |
| Caché/Sesiones | Cloudflare KV |
| Anti-bot | Cloudflare Turnstile |
| IA | Workers AI — Llama 3.1 8B |
| Cron | Cron Triggers (`*/1 * * * *`) |
| Tests | Vitest + Playwright + k6 |
| CI/CD | GitHub Actions |

## Decisiones arquitectónicas (ADRs)

| ID | Decisión | Razón |
|----|----------|-------|
| ADR-01 | DO para cupos, no D1 | D1 sin transacciones serializables multi-PoP → riesgo de sobreventa |
| ADR-02 | JWT allow-list en KV | Invalidación inmediata en logout |
| ADR-03 | Workers Static Assets | 1 deploy, sin CORS, sin límite de 500 builds |
| ADR-04 | Cron para ventana | Hot path sin D1 read; tolerancia ±60s |
| ADR-05 | Workers AI Llama 3.1 | $0 en free plan vs OpenAI API |
| ADR-06 | PDF via `waitUntil` | No bloquea la respuesta de matrícula |
| ADR-07 | Partial unique index | DB como última línea de defensa contra doble-matrícula |

## Resultados de pruebas

### Prueba de carga k6 — rush de matrícula (200 VUs simultáneos)
```
enrollments_oversold  ✓ count==0      ← GARANTÍA PRINCIPAL: zero oversells
enrollments_succeeded ✓ count<=200
http_req_failed       ✓ rate==0
```

### Integridad de cupos post-rush (slot-integrity.js)
```
29/29 checks ✓ — 9 grupos, ningún oversell detectado
  ✓ cupos no negativos      (todos los grupos)
  ✓ cupos no superan max    (todos los grupos)
  ✓ matriculados ≤ max_slots (todos los grupos)
```

### Tests unitarios Vitest
```
18/18 tests passing
  GroupSlot: zero-oversell con N requests encoladas
  enrollment: ventana cerrada → 423, conflicto horario → 409
  auth: login correcto/incorrecto, token expirado
```

## Inicio rápido

### Requisitos
- Node.js 18+
- Wrangler CLI (`npm install -g wrangler`)
- k6 (para pruebas de carga)

### Desarrollo local
```bash
npm install
npm run dev          # wrangler dev + miniflare
```

### Despliegue
```bash
# Primera vez: crear recursos Cloudflare
wrangler d1 create matricula-labs-db
wrangler kv:namespace create KV
wrangler r2 bucket create matricula-certs
wrangler secret put JWT_SECRET
wrangler secret put TURNSTILE_SECRET_KEY

# Migraciones D1
wrangler d1 migrations apply matricula-labs-db

# Build + deploy
npm run build
npm run deploy
```

### Pruebas
```bash
npm test                   # Vitest (unit)
npm run test:e2e            # Playwright (E2E)
k6 run --env BASE_URL=https://matricula-laboratorios.jean-ramos-27.workers.dev \
       test/k6/enrollment-rush.js
k6 run --env BASE_URL=https://matricula-laboratorios.jean-ramos-27.workers.dev \
       test/k6/slot-integrity.js
```

## Endpoints principales

```
POST /api/auth/login                      → 200 {token, role}
POST /api/auth/logout                     → 204
GET  /api/courses                         → 200 [{id, groups: [{slotsAvailable}]}]
POST /api/enrollment                      → 201 {enrollmentId}
DELETE /api/enrollment/:id               → 204
GET  /api/enrollment/mine                → 200 [...]
GET  /api/certificate/:id               → 302 (R2 presigned URL)
GET  /api/enrollment/ws/group/:id       → 101 WebSocket (real-time slots)
POST /api/admin/courses                  → 201
POST /api/admin/courses/:id/groups       → 201
PUT  /api/admin/groups/:id/window        → 200
GET  /api/admin/groups/:id/export        → 200 CSV
POST /api/ai/faq                         → 200 {answer}
```

## Estructura del proyecto

```
examen_final/
├── docs/           ← SDD completo (análisis, arquitectura, API, ADRs)
├── migrations/     ← 4 migraciones D1 numeradas
├── src/
│   ├── durable-objects/GroupSlot.ts   ← componente crítico (ADR-01)
│   ├── routes/                        ← auth, courses, enrollment, admin, pdf, ai
│   ├── middleware/                    ← JWT auth + role guard
│   └── lib/                          ← jwt, pdf, kv-cache, turnstile
├── frontend/       ← React 18 + Vite (SlotCounter WS, CountdownTimer)
├── test/
│   ├── unit/       ← Vitest (18 tests)
│   ├── e2e/        ← Playwright
│   └── k6/         ← enrollment-rush.js + slot-integrity.js
└── .github/workflows/deploy.yml
```

## Documentación

- [01 — Análisis y requisitos](docs/01-analisis.md)
- [02 — Arquitectura](docs/02-arquitectura.md)
- [03 — Modelo de datos](docs/03-modelo-datos.md)
- [04 — API REST](docs/04-api.md)
- [05 — Diagramas de secuencia](docs/05-secuencias.md)
- [06 — Interfaz de usuario](docs/06-interfaz.md)
- [07 — Decisiones arquitectónicas (ADRs)](docs/07-decisiones.md)
