# docs/05 — Diagramas de Secuencia

**FigJam (diagramas interactivos):** https://www.figma.com/board/EpL8S6qRQwm4c6WwLsbejb

Los diagramas Mermaid de esta sección son la referencia local. Las versiones visuales completas están en FigJam.

---

## SEQ-01 — Login con Turnstile

Flujo de autenticación de un estudiante con verificación anti-bot Turnstile.

```mermaid
sequenceDiagram
    actor S as Estudiante
    participant UI as React SPA
    participant W as Worker (Hono)
    participant TS as Turnstile API
    participant D1
    participant KV

    S->>UI: Ingresa código + contraseña
    UI->>UI: Turnstile widget genera token
    UI->>W: POST /api/auth/login {code, password, turnstileToken}

    W->>TS: POST /turnstile/v0/siteverify {token, ip}
    TS-->>W: {success: true}

    W->>D1: SELECT * FROM students WHERE code = :code
    D1-->>W: {id, password_hash, role, name}

    W->>W: PBKDF2 verify(password, hash)
    Note over W: Web Crypto API — sin bcrypt

    W->>W: JWT sign(HMAC-SHA256) → {sub:id, role, jti:uuid, exp:+4h}
    W->>KV: PUT session:{jti} = JWT (TTL 4h)

    W-->>UI: 200 {token, role, name, studentId}
    UI->>UI: Almacena token en memoria / localStorage
    UI-->>S: Redirige a Dashboard
```

---

## SEQ-02 — Carrera por el Último Cupo (Race Condition)

Este es el diagrama más importante del sistema. Demuestra que el Durable Object garantiza zero-oversell incluso cuando dos estudiantes envían requests simultáneos sobre un cupo disponible.

```mermaid
sequenceDiagram
    actor A as Estudiante A
    actor B as Estudiante B
    participant W as Worker
    participant KV
    participant D1
    participant DO as GroupSlot DO<br/>(group-42)
    participant R2

    Note over DO: slots_available = 1

    par Requests simultáneos
        A->>W: POST /api/enrollment {groupId: 42}
    and
        B->>W: POST /api/enrollment {groupId: 42}
    end

    Note over W: Ambas requests llegan casi<br/>al mismo tiempo

    W->>KV: GET enrollment:window:1:open
    KV-->>W: "1" (ventana abierta)
    W->>D1: CHECK duplicado de curso + cruce horario
    D1-->>W: OK (ninguna restricción violada)

    Note over DO: Runtime CF encola ambas requests.<br/>Event loop single-threaded.

    W->>DO: POST /enroll (Estudiante A — primera en la cola)
    Note over DO: blockConcurrencyWhile() ⬇
    DO->>DO: get slots_available → 1
    DO->>DO: put slots_available → 0
    Note over DO: blockConcurrencyWhile() ⬆
    DO-->>W: {enrolled: true, slotsAvailable: 0}

    W->>D1: INSERT INTO enrollments (student_id=A, group_id=42)
    D1-->>W: OK (enrollmentId: 101)

    W->>KV: DELETE catalog:group:42
    W->>W: ctx.waitUntil(generatePDF(101))
    W-->>A: 201 {enrollmentId: 101}

    DO->>DO: broadcast WS → {type: "SLOT_UPDATE", slotsAvailable: 0}

    W->>DO: POST /enroll (Estudiante B — segunda en la cola)
    Note over DO: blockConcurrencyWhile() ⬇
    DO->>DO: get slots_available → 0
    Note over DO: blockConcurrencyWhile() ⬆
    DO-->>W: {enrolled: false, error: "NO_SLOTS"}

    W-->>B: 409 {error: "NO_SLOTS", message: "Sin cupos disponibles"}

    Note over DO: Resultado: 1 matrícula en D1.<br/>0 sobreventas. Garantía matemática.

    W->>R2: generatePDF(101) → PUT certificates/101.pdf
    R2-->>W: OK
```

---

## SEQ-03 — Retiro de Matrícula

Flujo de retiro de un estudiante de un grupo, con liberación atómica del cupo.

```mermaid
sequenceDiagram
    actor S as Estudiante
    participant W as Worker
    participant KV
    participant D1
    participant DO as GroupSlot DO

    S->>W: DELETE /api/enrollment/101
    W->>W: Verificar JWT → studentId = 42

    W->>KV: GET enrollment:window:{courseId}:open
    KV-->>W: "1" (ventana abierta)

    W->>D1: SELECT * FROM enrollments WHERE id=101 AND student_id=42
    D1-->>W: {groupId: 42, status: 'active'}

    W->>D1: UPDATE enrollments SET status='withdrawn' WHERE id=101
    D1-->>W: OK

    W->>DO: POST /release (group-42)
    Note over DO: blockConcurrencyWhile() ⬇
    DO->>DO: get slots_available → 0
    DO->>DO: put slots_available → 1
    Note over DO: blockConcurrencyWhile() ⬆
    DO-->>W: {slotsAvailable: 1}

    DO->>DO: broadcast WS → {type: "SLOT_UPDATE", slotsAvailable: 1}

    W->>KV: DELETE catalog:group:42
    W->>D1: INSERT INTO audit_log (actor_id=42, action='WITHDRAW', entity_id=101)
    W-->>S: 204 No Content
```

---

## SEQ-04 — Generación y Descarga de Constancia PDF

Flujo de generación asíncrona del PDF tras matrícula y descarga posterior via URL presignada.

```mermaid
sequenceDiagram
    actor S as Estudiante
    participant W as Worker
    participant D1
    participant R2

    Note over W,R2: La generación ocurre en background<br/>(ctx.waitUntil) tras confirmar matrícula

    W->>D1: SELECT enrollment + student + group + course
    D1-->>W: Datos completos para el PDF

    W->>W: Generar PDF en memoria<br/>(canvas/SVG → PDF bytes)
    W->>R2: PUT certificates/{enrollmentId}.pdf
    R2-->>W: OK

    Note over S,R2: Tiempo después, el estudiante descarga

    S->>W: GET /api/certificate/101
    W->>W: Verificar JWT → studentId = 42
    W->>D1: SELECT enrollment WHERE id=101 AND student_id=42
    D1-->>W: {groupId: 42, status: 'active'}

    W->>R2: HEAD certificates/101.pdf
    R2-->>W: 200 (existe)

    W->>R2: generatePresignedURL(certificates/101.pdf, TTL=300s)
    R2-->>W: Signed URL

    W-->>S: 302 Location: <presigned_url>
    S->>R2: GET <presigned_url>
    R2-->>S: PDF binary (Content-Type: application/pdf)
```

---

## SEQ-05 — Cron Trigger: Apertura Automática de Ventana

El Cron Trigger se ejecuta cada minuto y actualiza el estado de las ventanas de matrícula en KV.

```mermaid
sequenceDiagram
    participant CF as Cloudflare Scheduler
    participant W as Worker (scheduled)
    participant D1
    participant KV
    participant DO as GroupSlot DOs

    CF->>W: scheduled() — cada minuto (*/1 * * * *)

    W->>D1: SELECT id, course_id, enrollment_open_at, enrollment_close_at<br/>FROM lab_groups<br/>WHERE enrollment_open_at IS NOT NULL

    D1-->>W: Lista de grupos con ventana configurada

    loop Por cada grupo
        W->>W: Comparar enrollment_open_at / close_at con now()

        alt Debe abrir (open_at ≤ now < close_at y no estaba abierta)
            W->>KV: PUT enrollment:window:{courseId}:open = "1"
            W->>D1: INSERT audit_log (action='WINDOW_OPEN')
            W->>DO: POST /ping (pre-calentar DO antes del rush)
        else Debe cerrar (now ≥ close_at y estaba abierta)
            W->>KV: DELETE enrollment:window:{courseId}:open
            W->>D1: INSERT audit_log (action='WINDOW_CLOSE')
        end
    end

    Note over W,KV: Total: ~50 KV reads/writes por ejecución.<br/>Dentro del límite free (1000 writes/día).
```

---

## SEQ-06 — Consulta al Asistente IA

Flujo de pregunta al asistente FAQ con Workers AI.

```mermaid
sequenceDiagram
    actor S as Estudiante
    participant W as Worker
    participant KV
    participant AI as Workers AI

    S->>W: POST /api/ai/faq {question: "¿Cuántos grupos puedo tomar?"}
    W->>W: Verificar JWT

    W->>KV: GET ai:context:faq (system prompt con reglas UNSCH)
    KV-->>W: System prompt (o miss → usa default hardcodeado)

    W->>AI: env.AI.run('@cf/meta/llama-3.1-8b-instruct', {<br/>  messages: [<br/>    {role: 'system', content: systemPrompt},<br/>    {role: 'user', content: question}<br/>  ]<br/>})

    Note over AI: Inferencia en GPU de Cloudflare<br/>~2-5 segundos

    AI-->>W: {response: "Solo puedes matricularte en un grupo..."}

    W-->>S: 200 {answer: "...", model: "@cf/meta/llama-3.1-8b-instruct"}
```

---

## SEQ-07 — Conexión WebSocket y Actualización en Tiempo Real

Flujo de un cliente que se conecta al WebSocket del DO para recibir actualizaciones de cupos.

```mermaid
sequenceDiagram
    actor S as Estudiante
    participant UI as React SPA
    participant W as Worker
    participant DO as GroupSlot DO

    S->>UI: Navega al catálogo de cursos

    UI->>W: GET /api/ws/group/42?token=<jwt>
    Note over W: Upgrade HTTP → WebSocket
    W->>DO: Proxy WebSocket connection

    Note over DO: DO acepta la conexión<br/>(Hibernation API)
    DO-->>UI: {type: "SLOT_UPDATE", slotsAvailable: 7}

    Note over DO,UI: Conexión persistente (Hibernation)

    Note over DO: Otra matrícula confirmada → slots = 6
    DO->>UI: broadcast {type: "SLOT_UPDATE", slotsAvailable: 6}
    UI->>UI: Actualiza SlotCounter component

    Note over DO,UI: 30s sin actividad → Hibernación
    DO->>UI: Cierra WS (código 1001)
    UI->>UI: Detecta cierre → reconecta tras 2s
    UI->>W: GET /api/ws/group/42?token=<jwt>
    W->>DO: Nueva conexión WS
    DO-->>UI: {type: "SLOT_UPDATE", slotsAvailable: 6}
```

---

## Resumen de Secuencias

| ID | Nombre | Decisión de Arquitectura ilustrada |
|----|--------|----------------------------------|
| SEQ-01 | Login con Turnstile | ADR-02 (JWT + KV) |
| SEQ-02 | Carrera por el último cupo | **ADR-01 (DO como árbitro atómico)** |
| SEQ-03 | Retiro de matrícula | ADR-01 (DO increment) |
| SEQ-04 | Generación y descarga PDF | ADR-06 (async waitUntil + R2) |
| SEQ-05 | Cron apertura de ventana | ADR-04 (Cron + KV flag) |
| SEQ-06 | Asistente IA FAQ | ADR-05 (Workers AI Llama 3.1) |
| SEQ-07 | WebSocket tiempo real | ADR-01 (DO Hibernation WebSocket) |
