# Sistema de Matrícula a Laboratorios — IS-488 UNSCH

Examen final del curso IS-488 Arquitectura de Software.  
Universidad Nacional de San Cristóbal de Huamanga (UNSCH), Ayacucho, Perú.

## Stack

| Capa | Tecnología |
|------|-----------|
| Backend/API | Cloudflare Workers + Hono |
| Frontend | React 18 + Vite (servido con Workers Static Assets) |
| Base de datos | Cloudflare D1 (SQLite) |
| Concurrencia/Real-time | Durable Objects (SQLite + WebSocket Hibernation) |
| Almacenamiento de archivos | Cloudflare R2 |
| Caché / Sesiones | Cloudflare KV |
| Anti-bots | Cloudflare Turnstile |
| Asistente IA | Workers AI (Llama 3.1 8B Instruct) |
| Tareas programadas | Cron Triggers |
| Despliegue | workers.dev (plan gratuito, sin costo) |

## Bindings de Cloudflare (wrangler.toml)

| Binding | Tipo | Propósito |
|---------|------|-----------|
| `DB` | D1 | Base de datos relacional principal |
| `GROUP_SLOT` | Durable Object | Control atómico de cupos por grupo |
| `KV` | KV Namespace | Caché de catálogo + sesiones JWT |
| `R2` | R2 Bucket | Constancias de matrícula en PDF |
| `AI` | Workers AI | Asistente de preguntas frecuentes |

## Estructura del proyecto

```
examen_final/
├── CLAUDE.md                    ← este archivo
├── wrangler.toml                ← config Cloudflare (un solo Worker)
├── package.json
├── tsconfig.json
├── docs/                        ← documentación SDD completa
├── migrations/                  ← migraciones D1 numeradas
├── src/
│   ├── index.ts                 ← entry point (Hono app + DO exports + Cron)
│   ├── types.ts                 ← tipos compartidos
│   ├── env.ts                   ← declaración de Env bindings
│   ├── durable-objects/
│   │   └── GroupSlot.ts         ← árbitro atómico de cupos + WebSocket
│   ├── routes/                  ← rutas Hono
│   ├── middleware/              ← auth JWT + role guard
│   └── lib/                    ← utilidades (jwt, pdf, kv-cache, turnstile)
├── frontend/                   ← React + Vite SPA
└── test/                       ← unit (Vitest), e2e (Playwright), load (k6)
```

## Comandos útiles

```bash
# Desarrollo local
npm run dev                            # wrangler dev (con miniflare)

# Base de datos
wrangler d1 create matricula-labs-db
wrangler d1 migrations apply matricula-labs-db --local
wrangler d1 migrations apply matricula-labs-db          # producción

# Secretos
wrangler secret put JWT_SECRET
wrangler secret put TURNSTILE_SECRET_KEY

# Build y deploy
npm run build                          # vite build → frontend/dist/
npm run deploy                         # build + wrangler deploy

# Pruebas
npm test                               # vitest
npm run test:e2e                       # playwright
npm run test:load                      # k6 (requiere k6 instalado)
```

## Convenciones

- Rutas API: `/api/**` — manejadas por Hono.
- Assets estáticos: todo lo demás — servido por Workers Static Assets desde `frontend/dist/`.
- Tokens JWT: firmados con HMAC-SHA256 (Web Crypto API), almacenados en KV con TTL de 4 horas.
- Nombres de DO: `group-{groupId}` (ej. `group-42`).
- Claves KV: `session:{jti}`, `catalog:courses`, `catalog:group:{id}`, `enrollment:window:{courseId}:open`.
- Claves R2: `certificates/{enrollmentId}.pdf`.
- Todos los timestamps en ISO-8601 UTC.

## Variables de entorno requeridas

```
JWT_SECRET=<string aleatorio 32 bytes>
TURNSTILE_SECRET_KEY=<clave del dashboard de Cloudflare>
ENVIRONMENT=development|production
```

Para pruebas E2E, usar Turnstile test keys:
- Site key: `1x00000000000000000000AA` (siempre pasa)
- Secret key: `1x0000000000000000000000000000000AA`
