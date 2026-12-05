# docs/01 — Análisis del Sistema

**Proyecto:** Sistema de Matrícula a Laboratorios  
**Institución:** Escuela de Ingeniería de Sistemas, UNSCH — Ayacucho, Perú  
**Curso:** IS-488 Arquitectura de Software  
**Metodología:** SDD (Software Design Description) — IEEE 1016

---

## 1. Descripción del Problema

La Escuela de Ingeniería de Sistemas dicta cursos con sesiones de laboratorio práctico. Cada curso tiene varios **grupos de laboratorio** con **cupos limitados** (típicamente 20 estudiantes por grupo). El proceso actual de matrícula es manual o con sistemas sin control de concurrencia, lo que genera:

- **Sobreventa de cupos**: múltiples estudiantes quedan "matriculados" en un grupo ya lleno.
- **Cruces de horario no detectados**: el sistema no valida conflictos entre grupos.
- **Falta de transparencia**: los estudiantes no ven los cupos disponibles en tiempo real.
- **Proceso lento**: constancias en papel, listas exportadas manualmente.

La matrícula abre en un **horario fijo** y todos los estudiantes entran simultáneamente, generando alta concurrencia sobre pocos recursos (cupos).

---

## 2. Actores del Sistema

| Actor | Descripción | Tipo |
|-------|-------------|------|
| **Estudiante** | Alumno matriculado en la UNSCH con código universitario | Primario |
| **Docente / Administrador** | Personal que gestiona cursos, grupos y ventanas de matrícula | Primario |
| **Asistente IA** | Bot que responde preguntas frecuentes sobre matrícula | Secundario |
| **Cloudflare Cron** | Trigger automático que abre/cierra la ventana de matrícula | Automatizado |
| **Cloudflare Workers** | Runtime serverless que procesa todas las solicitudes | Sistema |

---

## 3. Casos de Uso

### 3.1 Estudiante

| ID | Caso de Uso | Descripción | Prioridad |
|----|-------------|-------------|-----------|
| CU-01 | Iniciar sesión | El estudiante ingresa su código universitario y contraseña; el sistema verifica Turnstile (anti-bot), autentica y emite un JWT. | Alta |
| CU-02 | Ver catálogo de cursos | El estudiante ve los cursos disponibles con sus grupos, horarios y cupos en **tiempo real** (via WebSocket). | Alta |
| CU-03 | Matricularse en un grupo | Dentro de la ventana de matrícula, el estudiante selecciona un grupo. El sistema verifica cupo atómico (DO), conflicto de horario y duplicado de curso antes de confirmar. | Alta |
| CU-04 | Retirarse de un grupo | El estudiante cancela su matrícula en un grupo; el cupo se libera atómicamente. | Alta |
| CU-05 | Ver mis matrículas | Lista de grupos en los que el estudiante está matriculado con estado y horario. | Media |
| CU-06 | Descargar constancia PDF | El estudiante descarga su constancia de matrícula en PDF almacenada en R2. | Media |
| CU-07 | Consultar asistente IA | El estudiante hace preguntas al asistente sobre el proceso de matrícula. | Baja |

### 3.2 Docente / Administrador

| ID | Caso de Uso | Descripción | Prioridad |
|----|-------------|-------------|-----------|
| CU-08 | Gestionar cursos | Crear, editar y eliminar cursos (código, nombre, semestre). | Alta |
| CU-09 | Gestionar grupos | Crear grupos de lab con cupos, horario (día, hora inicio/fin, aula). | Alta |
| CU-10 | Definir ventana de matrícula | Establecer fecha y hora de apertura y cierre para cada grupo. | Alta |
| CU-11 | Ver lista de matriculados | Ver en tiempo real quién está matriculado en cada grupo. | Alta |
| CU-12 | Exportar lista (CSV) | Descargar la lista de matriculados en formato CSV. | Media |

---

## 4. Requisitos Funcionales

### RF-01 — Autenticación
- El sistema autentica con código universitario + contraseña.
- Integra Cloudflare Turnstile para prevenir bots.
- Emite JWT firmado con HMAC-SHA256; lo almacena en KV con TTL de 4 horas.
- El logout invalida el JWT en KV inmediatamente.

### RF-02 — Control de Cupos Atómico
- Cada grupo tiene un contador de cupos en un Durable Object dedicado.
- La matrícula es **atómica**: imposible sobrepasar el límite de cupos, incluso con 500 usuarios simultáneos.
- Al matricularse: decrementa el cupo en el DO, inserta en D1, genera PDF en background.
- Al retirarse: incrementa el cupo en el DO, actualiza estado en D1.

### RF-03 — Validaciones de Matrícula
- Un estudiante no puede matricularse en dos grupos del **mismo curso**.
- Un estudiante no puede matricularse en grupos con **cruce de horario**.
- La matrícula solo es posible dentro de la **ventana horaria** definida por el admin.

### RF-04 — Tiempo Real
- Los cupos de cada grupo se actualizan en tiempo real via **WebSocket** (Durable Object con Hibernation API).
- El frontend muestra un countdown sincronizado con el servidor para la apertura de matrícula.

### RF-05 — Constancias PDF
- Cada matrícula exitosa genera una constancia PDF almacenada en R2.
- La generación es **asíncrona** (no bloquea la respuesta de matrícula).
- El PDF se descarga via URL presignada de R2 con expiración de 5 minutos.

### RF-06 — Asistente IA
- El endpoint `POST /api/ai/faq` recibe una pregunta y responde usando Workers AI (Llama 3.1 8B).
- El contexto del sistema incluye las reglas de matrícula de la UNSCH.

### RF-07 — Ventana de Matrícula Automática
- Un Cron Trigger revisa cada minuto si alguna ventana de matrícula debe abrirse o cerrarse.
- El estado de la ventana se guarda en KV para acceso en O(1) desde cualquier Worker.

---

## 5. Requisitos No Funcionales

### RNF-01 — Concurrencia
- **Meta**: soportar 500 solicitudes de matrícula simultáneas sin sobreventa.
- **Mecanismo**: Durable Objects con event loop single-threaded + `ctx.blockConcurrencyWhile()`.
- **Verificación**: prueba k6 con 200 VUs simultáneos sobre grupos con cupos limitados.

### RNF-02 — Latencia
- **Meta**: p95 < 800 ms para el flujo completo de matrícula bajo carga.
- **Mecanismo**: KV para verificar ventana (< 1 ms), DO para cupo atómico (sub-10 ms dentro de la red CF), D1 para persistencia.

### RNF-03 — Disponibilidad
- **Meta**: 99.9% uptime mensual.
- **Mecanismo**: Cloudflare Workers SLA. Sin servidor propio; sin SPOF.

### RNF-04 — Seguridad
- Cloudflare Turnstile en login y en matrícula (previene automatización maliciosa).
- JWT con firma HMAC-SHA256; invalidación server-side en KV.
- HTTPS forzado (workers.dev provee TLS automático).
- Validación de entrada en cada endpoint (tipos, rangos, permisos).
- Índice único parcial en D1 como última línea de defensa contra doble matrícula.
- Audit log de todas las acciones críticas.

### RNF-05 — Escalabilidad
- El sistema escala automáticamente con Cloudflare Workers (edge computing global).
- Los Durable Objects se instancian por grupo → el sistema escala linealmente con el número de grupos.
- Sin cold starts significativos (Workers tienen arranque < 5 ms).

### RNF-06 — Mantenibilidad
- Código TypeScript tipado estrictamente.
- Migraciones D1 numeradas y versionadas.
- Tests unitarios, E2E y de carga automatizados en CI/CD.

### RNF-07 — Costo
- **Restricción dura**: plan gratuito de Cloudflare únicamente.
- Límites free: 100k Workers requests/día, 5 GB R2, 5M KV reads/día, 100k D1 reads/día, 1 GB D1 storage.
- Mitigación: KV caché de catálogo de cursos (reduce lecturas D1), PDF cacheado en R2.

---

## 6. Restricciones del Sistema

| Restricción | Descripción |
|-------------|-------------|
| **Plataforma** | Exclusivamente Cloudflare free plan. Sin servidores propios, sin VMs, sin RDS. |
| **Dominio** | Subdominio `workers.dev` gratuito. No se puede usar dominio personalizado sin activar el plan de pago. |
| **Cron granularidad** | Mínimo 1 minuto. La apertura de matrícula puede tener una tolerancia de hasta 60 segundos. |
| **D1 consistencia** | D1 usa SQLite replicado; las lecturas pueden ser eventuales. El DO es el árbitro de consistencia fuerte para cupos. |
| **Workers AI** | Llama 3.1 8B incluido en free tier; respuestas de 2-5 s. No incluye modelos más potentes. |
| **R2 egress** | 10 GB/mes de egress gratuito. Los PDFs deben ser livianos (< 100 KB cada uno). |
| **Sin WebSockets persistentes en D1** | D1 no tiene capacidad de push; los WebSockets se implementan en Durable Objects. |

---

## 7. Reglas de Negocio

| ID | Regla |
|----|-------|
| RN-01 | Un estudiante puede estar matriculado en **máximo 1 grupo** por curso. |
| RN-02 | No se permiten cruces de horario entre grupos del mismo estudiante. |
| RN-03 | La matrícula solo es posible durante la **ventana horaria** definida por el administrador. |
| RN-04 | Los cupos no pueden ser negativos. Un grupo lleno rechaza nuevas matrículas. |
| RN-05 | El retiro es posible en cualquier momento mientras la ventana esté abierta. |
| RN-06 | Un administrador puede cerrar la ventana de matrícula manualmente antes de la hora programada. |
| RN-07 | Toda acción de matrícula o retiro queda registrada en el `audit_log` con timestamp UTC. |

---

## 8. Diagrama de Casos de Uso (texto)

```
Sistema de Matrícula a Laboratorios
├── Estudiante
│   ├── CU-01 Iniciar sesión
│   ├── CU-02 Ver catálogo (incluye cupos en tiempo real)
│   ├── CU-03 Matricularse en grupo
│   │   ├── <<include>> Verificar ventana abierta
│   │   ├── <<include>> Verificar cupo disponible (DO)
│   │   ├── <<include>> Verificar sin cruce de horario
│   │   └── <<include>> Verificar sin duplicado de curso
│   ├── CU-04 Retirarse de grupo
│   ├── CU-05 Ver mis matrículas
│   ├── CU-06 Descargar constancia PDF
│   └── CU-07 Consultar asistente IA
│
└── Docente/Admin
    ├── CU-08 Gestionar cursos
    ├── CU-09 Gestionar grupos de laboratorio
    ├── CU-10 Definir ventana de matrícula
    ├── CU-11 Ver lista de matriculados (tiempo real)
    └── CU-12 Exportar lista CSV
```
