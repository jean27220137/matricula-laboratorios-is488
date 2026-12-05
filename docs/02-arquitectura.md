# docs/02 — Arquitectura del Sistema

**FigJam (diagramas interactivos):** https://www.figma.com/board/EpL8S6qRQwm4c6WwLsbejb  
**Mockups UI (Figma Design):** https://www.figma.com/design/jLT4KACEpjmpjQR8vbDBBG

---

## 1. Visión General

El sistema adopta una arquitectura **serverless de borde (edge-first)** desplegada íntegramente en Cloudflare. No existe ningún servidor propio, ninguna VM, ni ninguna base de datos externa. Todo el cómputo ocurre en los 300+ PoPs (Points of Presence) de Cloudflare, garantizando latencia baja para estudiantes de la UNSCH en Ayacucho.

El problema central — evitar la sobreventa de cupos durante la apertura simultánea de matrícula — se resuelve con **Durable Objects**: instancias con estado single-threaded que actúan como árbitros atómicos, una por grupo de laboratorio.

---

## 2. Diagrama de Arquitectura de Alto Nivel

```mermaid
flowchart LR
    subgraph client ["Navegador"]
        webApp[React SPA]
    end
    subgraph gateway ["Cloudflare Edge"]
        honoCF[Workers + Hono]
        cfCron[CF Cron Scheduler]
    end
    subgraph service ["Servicios"]
        authSvc[Auth Service]
        enrollSvc[Enrollment Service]
        adminSvc[Admin Service]
        groupSlot[GroupSlot DO]
        cronTrigger[Cron Trigger]
        aiSvc[AI Assistant]
    end
    subgraph datastore ["Almacenamiento"]
        d1DB[D1 SQLite]
        kvStore[KV Namespace]
        r2Store[R2 Bucket]
    end
    subgraph external ["Externos"]
        turnstile[Turnstile]
        workersAI[Workers AI]
    end

    webApp <-->|"HTTPS + WebSocket"| honoCF
    cfCron -->|"Triggers"| cronTrigger
    honoCF -->|"Routes /auth"| authSvc
    honoCF -->|"Routes /enrollment"| enrollSvc
    honoCF -->|"Routes /admin"| adminSvc
    honoCF -->|"Routes /ai"| aiSvc
    honoCF -->|"WS proxy"| groupSlot
    authSvc -->|"Sessions"| kvStore
    authSvc -->|"Reads users"| d1DB
    authSvc -.->|"Turnstile: verify"| turnstile
    enrollSvc <-->|"Slot control"| groupSlot
    enrollSvc -->|"Writes enrollments"| d1DB
    enrollSvc -->|"Window flag"| kvStore
    enrollSvc -->|"Stores PDF"| r2Store
    adminSvc -->|"CRUD"| d1DB
    cronTrigger -->|"Opens window"| kvStore
    cronTrigger -->|"Reads schedules"| d1DB
    aiSvc -.->|"WorkersAI: FAQ"| workersAI
```

---

## 3. Justificación de Cada Servicio de Cloudflare

### 3.1 Cloudflare Workers + Hono (Backend y Frontend)

**Rol:** Punto de entrada único. Sirve la API REST (`/api/**`) y los assets estáticos del frontend React (todo lo demás).

**Justificación:**
- Workers arrancan en < 5 ms (sin cold starts significativos).
- Hono es un framework HTTP minimalista diseñado para edge runtimes; soporta TypeScript nativo.
- Workers Static Assets permite servir el SPA de React desde el mismo Worker, eliminando la necesidad de un CDN separado y evitando problemas de CORS.
- El plan gratuito permite 100 000 requests/día, suficiente para un entorno universitario.

**Alternativa rechazada:** Cloudflare Pages — requiere un proyecto separado, tiene un límite de 500 builds/mes y agrega complejidad de CORS. Ver ADR-03.

### 3.2 Durable Objects — GroupSlot DO

**Rol:** Árbitro atómico de cupos. Hay exactamente **una instancia DO por grupo de laboratorio**, nombrada `group-{groupId}`.

**Justificación (ADR-01 — la decisión más importante del sistema):**

El problema de concurrencia es el corazón de este proyecto. Durante la apertura de matrícula, cientos de estudiantes envían solicitudes simultáneas. Las opciones son:

| Opción | Problema |
|--------|----------|
| D1 `BEGIN IMMEDIATE` | D1 no provee transacciones serializables entre Workers en distintos PoPs. Dos Workers pueden leer `cupos=1` simultáneamente, decrementar ambos y producir sobreventa. |
| Bloqueo optimista (CAS en D1) | Requiere reintentos costosos bajo carga alta; en la práctica degrada a serialización con penalidad de latencia. |
| **Durable Objects** | El DO tiene un event loop single-threaded. El runtime de Cloudflare encola todas las requests concurrentes a la misma instancia. `ctx.blockConcurrencyWhile()` garantiza atomicidad de la sección crítica (check-and-decrement). **Zero-oversell garantizado.** |

El DO también gestiona las conexiones WebSocket (Hibernation API), permitiendo actualizaciones de cupos en tiempo real sin polling.

### 3.3 D1 (Base de Datos Relacional)

**Rol:** Sistema de registro oficial. Contiene estudiantes, cursos, grupos, matrículas y audit log.

**Justificación:**
- D1 es SQLite replicado globalmente por Cloudflare. Soporta SQL estándar, incluyendo índices parciales.
- El plan gratuito permite 100 000 lecturas y 100 000 escrituras por día, y 500 MB de almacenamiento — suficiente para una escuela de ~500 estudiantes.
- Se usa **sólo como sistema de registro** (source of truth), no para control de concurrencia (esa responsabilidad recae en los DO).

### 3.4 KV Namespace

**Rol:** Caché de catálogo de cursos y almacén de sesiones JWT.

**Justificación:**
- KV tiene latencia de lectura < 1 ms desde cualquier Worker. Permite verificar la ventana de matrícula (`enrollment:window:{courseId}:open`) en el hot path sin tocar D1.
- Las sesiones JWT se almacenan en KV (server-side) para permitir invalidación inmediata en logout, a diferencia de los JWTs puramente stateless.
- El plan gratuito permite 100 000 lecturas y 1 000 escrituras por día.

**Claves KV usadas:**

| Clave | Contenido | TTL |
|-------|-----------|-----|
| `session:{jti}` | JWT (copia server-side) | 4 horas |
| `catalog:courses` | Lista completa de cursos+grupos | 30 s |
| `catalog:group:{id}` | Detalle de un grupo | 60 s |
| `enrollment:window:{courseId}:open` | Flag `"1"` si la ventana está abierta | Hasta Cron la elimine |

### 3.5 R2 (Object Storage)

**Rol:** Almacén de constancias de matrícula en PDF.

**Justificación:**
- R2 no tiene cargos por egress (a diferencia de S3), lo que lo hace ideal para el plan gratuito.
- Los PDF se generan una sola vez (`waitUntil()` para no bloquear la respuesta) y se sirven con URLs presignadas de 5 minutos.
- Clave de objeto: `certificates/{enrollmentId}.pdf`.

### 3.6 Turnstile

**Rol:** Protección anti-bots en login y en el endpoint de matrícula.

**Justificación:**
- Turnstile es el CAPTCHA de Cloudflare, gratuito e invisible para el usuario en la mayoría de los casos.
- Se verifica server-side en el Worker (`POST https://challenges.cloudflare.com/turnstile/v0/siteverify`) antes de procesar cualquier login o matrícula.
- Para pruebas E2E, Cloudflare provee site keys de test que siempre pasan.

### 3.7 Workers AI

**Rol:** Asistente de preguntas frecuentes sobre matrícula.

**Justificación:**
- El modelo `@cf/meta/llama-3.1-8b-instruct` está incluido en el plan gratuito (10 000 tokens neuronales gratis por día).
- Se usa con un system prompt que contiene las reglas de matrícula de la UNSCH, permitiendo responder preguntas en lenguaje natural.
- **Alternativa rechazada:** OpenAI API — tiene costo y requiere clave de API secreta externa.

### 3.8 Cron Triggers

**Rol:** Apertura y cierre automático de la ventana de matrícula.

**Justificación:**
- El Cron se ejecuta cada minuto (`*/1 * * * *`). Consulta D1 para saber qué grupos deben abrir o cerrar, y actualiza el flag en KV.
- Esto evita que cada request al endpoint de matrícula lea D1 para verificar la ventana — sólo lee KV (< 1 ms).
- **Restricción:** La granularidad mínima del Cron es 1 minuto; la apertura puede tener una tolerancia de ± 60 segundos. Aceptable para el caso de uso académico.

---

## 4. Flujo de Datos — Matrícula con Carrera por el Último Cupo

```
Tiempo T0: GroupSlot-42 tiene slots_available = 1

T1: Estudiante A → POST /api/enrollment → Worker
    Worker → KV.get("window:open")       → "1" (ventana abierta)
    Worker → D1 (check horario/duplicado) → OK
    Worker → DO "group-42" POST /enroll   → blockConcurrencyWhile:
                                              get slots = 1
                                              put slots = 0
                                           → 200 {enrolled: true, slots: 0}
    Worker → D1 INSERT enrollments        → OK
    Worker → KV.delete("catalog:group:42") (invalidar caché)
    Worker → ctx.waitUntil(generatePDF()) (async)
    Worker → Response 201 {enrollmentId: 101}

T2: Estudiante B (request encolada en DO)
    DO → blockConcurrencyWhile:
           get slots = 0
         → 409 NO_SLOTS
    Worker → Response 409 {error: "NO_SLOTS"}
```

**Resultado:** exactamente 1 matrícula exitosa, 0 sobreventas, garantía matemática.

---

## 5. Estrategia de Despliegue

```
wrangler.toml (un único archivo de configuración)
    └── 1 Worker (API + Static Assets)
         ├── 1 D1 database
         ├── 1 KV namespace
         ├── 1 R2 bucket
         ├── N Durable Object instances (una por grupo, creadas bajo demanda)
         ├── 1 AI binding
         └── 1 Cron Trigger (*/1 * * * *)
```

Todo se despliega con un único `wrangler deploy`. Las migraciones D1 se aplican con `wrangler d1 migrations apply`. GitHub Actions automatiza el pipeline en cada push a `main`.

---

## 6. Restricciones del Plan Gratuito Consideradas

| Límite | Valor Free | Uso estimado | ¿Crítico? |
|--------|-----------|--------------|-----------|
| Workers requests | 100 000/día | ~5 000/día | No |
| D1 reads | 100 000/día | ~20 000/día | No |
| D1 writes | 100 000/día | ~2 000/día | No |
| KV reads | 100 000/día | ~50 000/día | No |
| R2 storage | 10 GB | < 1 MB/PDF × 500 | No |
| DO compute | 400 000 req/mes | ~10 000/mes | No |
| Workers AI tokens | 10 000/día | Variable | Monitorear |

Todos los límites son manejables para una escuela de ~500 estudiantes con ~50 grupos de laboratorio.
