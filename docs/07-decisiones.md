# docs/07 — Decisiones de Arquitectura (ADR)

**Formato:** Lightweight ADR (Architecture Decision Record)  
**Estándar de referencia:** Michael Nygard's ADR format

---

## ADR-01 — Durable Objects como árbitro atómico de cupos (no D1 transactions)

**Estado:** Aceptado  
**Fecha:** 2026-12-04  
**Decisores:** Equipo IS-488

### Contexto

La matrícula abre en un horario fijo y todos los estudiantes entran simultáneamente. La pregunta central es: ¿cómo garantizar que el número de matrículas confirmadas nunca supere `max_slots` de un grupo?

D1 es una base de datos SQLite replicada globalmente. Workers de Cloudflare ejecutan en múltiples PoPs (Points of Presence) alrededor del mundo. Dos Workers en distintos PoPs pueden leer `slots_available = 1` concurrentemente, decrementar ambos a 0, e insertar dos registros — resultando en sobreventa.

### Opciones consideradas

| Opción | Descripción | Problema |
|--------|-------------|---------|
| A | D1 `SELECT ... FOR UPDATE` / `BEGIN IMMEDIATE` | SQLite en D1 no expone row-level locks entre Workers distribuidos. `BEGIN IMMEDIATE` funciona dentro de una sola conexión, pero cada request de Worker abre su propia conexión. |
| B | CAS optimista en D1 (UPDATE WHERE slots = :expected) | Requiere reintentos en caso de colisión. Bajo carga alta (500 req simultáneos), la mayoría fallan y reintentan, degradando latencia y aumentando lecturas D1. |
| C | Redis / Upstash | Coste adicional, dependencia externa, complejidad operacional. Incompatible con restricción de plan gratuito. |
| **D** | **Durable Objects (elegida)** | El DO tiene un event loop single-threaded. El runtime encola concurrentemente todas las requests a la misma instancia. `ctx.blockConcurrencyWhile()` crea una sección crítica atómica. |

### Decisión

Un `GroupSlot` Durable Object por grupo de laboratorio. El DO:
1. Mantiene `slots_available` en su SQLite interno.
2. Recibe todas las solicitudes de matrícula para ese grupo (encoladas por el runtime).
3. Usa `blockConcurrencyWhile()` para garantizar que el check-decrement sea atómico.
4. Gestiona las conexiones WebSocket (Hibernation API) para transmitir cambios de cupo en tiempo real.

### Consecuencias

- **Positivo:** Zero-oversell garantizado matemáticamente. No requiere reintentos ni bloqueos de fila.
- **Positivo:** WebSocket real-time incluido en el mismo componente.
- **Negativo:** Añade un hop de red interno dentro de la infraestructura de Cloudflare (< 5 ms).
- **Negativo:** Si el DO está en hibernación cuando llega la primera request, hay un arranque de ~10 ms.
- **Mitigación:** El DO se pre-calienta con una request de "ping" al abrir la ventana de matrícula.

---

## ADR-02 — JWT con almacenamiento server-side en KV (no JWT puramente stateless)

**Estado:** Aceptado

### Contexto

El sistema requiere autenticación con sesiones que puedan invalidarse inmediatamente (logout, retiro de matrícula, bloqueo de cuenta).

### Opciones consideradas

| Opción | Problema |
|--------|---------|
| JWT stateless (sin servidor) | No permite invalidación. Un token robado es válido hasta su expiración. |
| Cookies HttpOnly | Workers Static Assets y el Worker principal comparten el mismo dominio, pero la gestión de cookies entre ellos es compleja en edge environments. |
| **JWT firmado + copia en KV (elegida)** | El JWT es firmado con HMAC-SHA256. En cada request autenticado, el middleware verifica la firma AND la existencia en KV. KV sirve como allow-list; eliminar la entrada = sesión inválida. |

### Decisión

- En login: generar JWT con `crypto.subtle.sign(HMAC-SHA256)`, almacenar en KV con TTL de 4 horas.
- En cada request: verificar firma → verificar existencia en KV → extraer claims.
- En logout: `KV.delete(session:{jti})`.

### Consecuencias

- **Positivo:** Invalidación inmediata y confiable.
- **Positivo:** KV reads son gratuitos y < 1 ms de latencia.
- **Negativo:** 1 KV read adicional por cada request autenticado.
- **Negativo:** Si KV tiene problemas, todas las sesiones fallan (single point of failure mitigado por el SLA de Cloudflare KV).

---

## ADR-03 — React + Vite servido con Workers Static Assets (no Cloudflare Pages)

**Estado:** Aceptado

### Contexto

El frontend React necesita ser servido desde algún lugar. Las opciones principales en Cloudflare son Workers Static Assets y Cloudflare Pages.

### Opciones consideradas

| Opción | Ventajas | Desventajas |
|--------|----------|-------------|
| Cloudflare Pages | Pipeline de build integrado, Proyecto separado | Límite de 500 builds/mes (en desarrollo activo se agota), CORS entre Pages y Workers, complejidad de dos proyectos |
| **Workers Static Assets (elegida)** | Un único deploy (`wrangler deploy`), sin CORS, sin límite de builds | Requiere `vite build` antes del deploy |

### Decisión

El `wrangler.toml` declara `[assets] directory = "./frontend/dist"`. El Worker sirve `/api/**` con Hono y todo lo demás desde los assets estáticos. Un solo `wrangler deploy` publica todo.

### Consecuencias

- **Positivo:** Un único proyecto, un único pipeline de CI/CD.
- **Positivo:** Sin CORS entre frontend y backend.
- **Negativo:** El build de producción requiere ejecutar `vite build` antes de `wrangler deploy`. El script `npm run deploy` encadena ambos.

---

## ADR-04 — Cron Trigger para control de ventana de matrícula (no check en cada request)

**Estado:** Aceptado

### Contexto

La ventana de matrícula tiene fecha/hora de apertura y cierre. El sistema debe abrirla y cerrarla automáticamente.

### Opciones consideradas

| Opción | Problema |
|--------|---------|
| Check de datetime en cada request al endpoint `/enrollment` | Requiere leer D1 en el hot path, añadiendo latencia y consumiendo cuota de lecturas. |
| **Cron Trigger + KV flag (elegida)** | El Cron verifica cada minuto y actualiza un flag en KV. El endpoint lee KV (< 1 ms) en lugar de D1. |

### Decisión

Cron Trigger con expresión `*/1 * * * *`. Consulta D1 para todos los grupos con `enrollment_open_at` y `enrollment_close_at` definidos, y actualiza las claves KV `enrollment:window:{courseId}:open` según corresponda.

### Consecuencias

- **Positivo:** Hot path del enrollment no toca D1 para verificar ventana.
- **Positivo:** El Cron también puede enviar notificaciones y limpiar caché.
- **Negativo:** Tolerancia de ± 60 segundos en la apertura/cierre (granularidad mínima del Cron).
- **Mitigación:** Para el contexto universitario, 60 segundos es aceptable. Si se necesita precisión mayor, el Worker puede hacer un check adicional de D1 en la primera request tras el horario programado.

---

## ADR-05 — Workers AI (Llama 3.1 8B) para el asistente de FAQ (no OpenAI)

**Estado:** Aceptado

### Contexto

El sistema requiere un asistente que responda preguntas frecuentes sobre el proceso de matrícula en lenguaje natural.

### Opciones consideradas

| Opción | Problema |
|--------|---------|
| OpenAI API (GPT-4) | Costo por token; requiere clave de API secreta externa; incompatible con restricción de plan gratuito |
| Búsqueda semántica con Cloudflare Vectorize | Gratuita pero requiere embeddings, lógica de retrieval, y mayor complejidad |
| **Workers AI — Llama 3.1 8B (elegida)** | Incluido en el plan gratuito (10 000 tokens neuronales/día); se integra con una sola línea de código |

### Decisión

`env.AI.run('@cf/meta/llama-3.1-8b-instruct', { messages })` con un system prompt que contiene las reglas de matrícula de la UNSCH. El contexto se almacena en KV con TTL de 24 horas para actualización sin redeploy.

### Consecuencias

- **Positivo:** Costo $0. Integración trivial con 1 binding.
- **Negativo:** Respuestas de 2-5 segundos (inferencia en GPU de Cloudflare).
- **Negativo:** Menor precisión que GPT-4 para preguntas complejas.
- **Mitigación:** Para un asistente de FAQ universitario con contexto acotado, Llama 3.1 8B es suficiente.

---

## ADR-06 — PDF generado de forma asíncrona con `waitUntil()` y almacenado en R2

**Estado:** Aceptado

### Contexto

Cada matrícula exitosa debe generar una constancia en PDF. La generación de PDF puede tardar 200-500 ms.

### Opciones consideradas

| Opción | Problema |
|--------|---------|
| PDF síncrono (bloquea la response) | Añade 200-500 ms a la latencia del endpoint de matrícula |
| PDF en un Worker separado vía cola | Requiere Cloudflare Queues (disponible en plan gratuito con límites, pero añade complejidad) |
| **PDF asíncrono con `waitUntil()` + R2 (elegida)** | La response de matrícula se envía inmediatamente; el PDF se genera en background |

### Decisión

Después de confirmar la matrícula, el Worker llama `ctx.waitUntil(generateAndStorePDF(...))`. Cloudflare garantiza que el Worker complete el `waitUntil` incluso después de enviar la response al cliente. El PDF se almacena en R2 con clave `certificates/{enrollmentId}.pdf`. El cliente lo descarga vía URL presignada (5 minutos de validez).

### Consecuencias

- **Positivo:** La matrícula responde en < 300 ms bajo carga normal.
- **Positivo:** R2 no tiene cargos de egress.
- **Negativo:** El PDF puede no estar disponible inmediatamente (delay de 1-3 segundos tras confirmar matrícula).
- **Mitigación:** La UI muestra "Generando constancia..." con polling cada 2 segundos hasta que el PDF esté disponible en R2.

---

## ADR-07 — Índice único parcial en D1 para prevenir doble matrícula en el mismo curso

**Estado:** Aceptado

### Contexto

La regla de negocio RN-01 dice que un estudiante no puede matricularse en dos grupos del mismo curso. La validación ocurre en la capa de aplicación, pero los bugs pueden existir.

### Decisión

```sql
-- course_id se almacena denormalizado en enrollments
-- (D1 no permite subqueries en expresiones de índice — limitación del runtime SQLite)
CREATE UNIQUE INDEX idx_one_group_per_course
  ON enrollments(student_id, course_id)
  WHERE status = 'active';
```

Este índice parcial (sólo para matrículas `'active'`) en SQLite/D1 es la última línea de defensa. Incluso si la capa de aplicación falla, D1 rechazará el INSERT con `SQLITE_CONSTRAINT_UNIQUE`.

**Nota de implementación:** La versión de SQLite en D1 no soporta subqueries en expresiones de índice (`subqueries prohibited in index expressions`). La solución es denormalizar `course_id` en la tabla `enrollments` — esto también mejora el rendimiento del índice al eliminar el join implícito.

### Consecuencias

- **Positivo:** Defensa en profundidad. La base de datos nunca puede tener dos matrículas activas en el mismo curso para el mismo estudiante.
- **Positivo:** SQLite y D1 soportan índices parciales con expresiones escalares.
- **Negativo:** La expresión con subquery en el índice añade un pequeño overhead en cada INSERT de enrollment (aceptable dado el bajo volumen de escrituras).

---

## Resumen de ADRs

| ID | Decisión | Alternativa | Estado |
|----|----------|-------------|--------|
| ADR-01 | Durable Objects para cupos | D1 transactions | ✅ Aceptado |
| ADR-02 | JWT en KV | Stateless JWT | ✅ Aceptado |
| ADR-03 | Workers Static Assets | Cloudflare Pages | ✅ Aceptado |
| ADR-04 | Cron Trigger + KV flag | Check D1 en cada request | ✅ Aceptado |
| ADR-05 | Workers AI Llama 3.1 | OpenAI API | ✅ Aceptado |
| ADR-06 | PDF async via waitUntil + R2 | PDF síncrono | ✅ Aceptado |
| ADR-07 | Partial unique index D1 | Solo validación en app | ✅ Aceptado |
