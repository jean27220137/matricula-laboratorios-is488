# docs/04 — Especificación de API

**Estilo:** REST sobre HTTPS  
**Base URL (producción):** `https://matricula-laboratorios.<account>.workers.dev/api`  
**Autenticación:** Bearer token JWT en header `Authorization: Bearer <token>`  
**Content-Type:** `application/json` en todas las requests y responses con cuerpo

---

## 1. Convenciones

### 1.1 Códigos de Error

| HTTP | Código interno | Significado |
|------|---------------|-------------|
| 400 | `VALIDATION_ERROR` | Campos faltantes o formato inválido |
| 401 | `UNAUTHORIZED` | Token ausente, inválido o expirado |
| 403 | `FORBIDDEN` | Token válido pero rol insuficiente |
| 404 | `NOT_FOUND` | Recurso no existe |
| 409 | `DUPLICATE_ENROLLMENT` | Ya matriculado en ese grupo |
| 409 | `SCHEDULE_CONFLICT` | Cruce de horario con otro grupo |
| 409 | `SAME_COURSE` | Ya matriculado en otro grupo del mismo curso |
| 409 | `NO_SLOTS` | Grupo sin cupos disponibles |
| 423 | `WINDOW_CLOSED` | Ventana de matrícula cerrada |
| 429 | `RATE_LIMITED` | Demasiadas requests |
| 500 | `INTERNAL_ERROR` | Error no esperado en el servidor |

### 1.2 Formato de Error

```json
{
  "error": "NO_SLOTS",
  "message": "El grupo no tiene cupos disponibles"
}
```

### 1.3 Paginación

Los endpoints de lista admin usan cursor-based pagination:

```
GET /api/admin/enrollments?limit=50&cursor=<opaque_string>
```

```json
{
  "data": [...],
  "nextCursor": "eyJpZCI6MTAwfQ==",
  "hasMore": true
}
```

---

## 2. Autenticación

### POST /api/auth/login

Autentica un usuario con código universitario, contraseña y token Turnstile.

**Request:**

```json
{
  "code": "20201234",
  "password": "secreto123",
  "turnstileToken": "0.xxxxxxxx"
}
```

**Response 200 — Éxito:**

```json
{
  "token": "eyJhbGciOiJIUzI1NiJ9...",
  "role": "student",
  "name": "Juan Pérez",
  "studentId": 42
}
```

**Errores:** 400 `VALIDATION_ERROR` | 401 `UNAUTHORIZED` (credenciales incorrectas) | 403 `TURNSTILE_FAILED` (bot detectado)

**Notas:**
- El token JWT se almacena en KV con TTL de 4 horas (`session:{jti}`).
- El Cron de apertura de matrícula no usa este endpoint.

---

### POST /api/auth/logout

Invalida la sesión del usuario actual eliminando su JWT de KV.

**Headers:** `Authorization: Bearer <token>` (requerido)

**Response 204 — Sin cuerpo**

**Errores:** 401 `UNAUTHORIZED`

---

## 3. Cursos y Grupos

### GET /api/courses

Devuelve el catálogo de cursos con sus grupos y cupos en tiempo real. Respuesta cacheada en KV por 30 segundos.

**Headers:** `Authorization: Bearer <token>`

**Response 200:**

```json
[
  {
    "id": 1,
    "code": "IS-488",
    "name": "Arquitectura de Software",
    "semester": "2026-I",
    "groups": [
      {
        "id": 10,
        "name": "Grupo A",
        "maxSlots": 20,
        "slotsAvailable": 7,
        "scheduleDay": "LUNES",
        "scheduleStart": "08:00",
        "scheduleEnd": "10:00",
        "room": "Lab 3",
        "enrollmentOpenAt": "2026-12-05T08:00:00Z",
        "enrollmentCloseAt": "2026-12-05T23:59:59Z",
        "windowOpen": true
      }
    ]
  }
]
```

**Notas:**
- `slotsAvailable` se obtiene del Durable Object (`group-{id}`), no de D1.
- `windowOpen` se obtiene de KV (`enrollment:window:{courseId}:open`).

---

### GET /api/courses/:courseId/groups/:groupId

Devuelve el detalle de un grupo específico. Cacheado en KV por 60 segundos.

**Response 200:**

```json
{
  "id": 10,
  "courseId": 1,
  "name": "Grupo A",
  "maxSlots": 20,
  "slotsAvailable": 7,
  "scheduleDay": "LUNES",
  "scheduleStart": "08:00",
  "scheduleEnd": "10:00",
  "room": "Lab 3",
  "enrollmentOpenAt": "2026-12-05T08:00:00Z",
  "enrollmentCloseAt": "2026-12-05T23:59:59Z",
  "windowOpen": true,
  "enrolledStudents": 13
}
```

---

## 4. Matrícula

### POST /api/enrollment

Matricula al estudiante autenticado en un grupo de laboratorio. Este es el endpoint más crítico del sistema.

**Headers:** `Authorization: Bearer <token>`

**Request:**

```json
{
  "groupId": 10,
  "turnstileToken": "0.xxxxxxxx"
}
```

**Response 201 — Matrícula exitosa:**

```json
{
  "enrollmentId": 101,
  "groupId": 10,
  "groupName": "Grupo A",
  "courseName": "Arquitectura de Software",
  "enrolledAt": "2026-12-05T08:00:03Z",
  "certificateStatus": "generating"
}
```

**Errores:**
| Código | Condición |
|--------|-----------|
| 423 `WINDOW_CLOSED` | La ventana de matrícula no está abierta |
| 409 `NO_SLOTS` | El DO reportó 0 cupos disponibles |
| 409 `SAME_COURSE` | Ya matriculado en otro grupo del mismo curso |
| 409 `SCHEDULE_CONFLICT` | El horario se cruza con otro grupo del estudiante |
| 409 `DUPLICATE_ENROLLMENT` | Intento exacto de duplicado (mismo grupo) |
| 403 `TURNSTILE_FAILED` | Verificación anti-bot fallida |

**Flujo interno (7 pasos):**
1. Verificar Turnstile server-side
2. Verificar ventana abierta → `KV.get("enrollment:window:{courseId}:open")`
3. Verificar sin duplicado de curso → D1 query
4. Verificar sin cruce de horario → D1 query con horarios del estudiante
5. Llamar al DO `group-{groupId}` → reserva atómica de cupo
6. `D1.INSERT INTO enrollments` (si falla → DO.revert())
7. `ctx.waitUntil(generatePDF(enrollmentId))` — asíncrono, no bloquea

---

### DELETE /api/enrollment/:enrollmentId

Retira al estudiante del grupo. El cupo se libera atómicamente en el DO.

**Headers:** `Authorization: Bearer <token>`

**Response 204 — Sin cuerpo**

**Errores:** 401 | 403 (intentar retirar matrícula de otro estudiante) | 404 | 423 `WINDOW_CLOSED`

**Flujo interno:**
1. Verificar que la ventana esté abierta
2. `D1.UPDATE enrollments SET status='withdrawn' WHERE id=:id`
3. `DO.incrementSlot()` — devuelve el cupo
4. `KV.delete("catalog:group:{groupId}")` — invalida caché
5. Registrar en `audit_log`

---

### GET /api/enrollment/mine

Lista las matrículas activas del estudiante autenticado.

**Headers:** `Authorization: Bearer <token>`

**Response 200:**

```json
[
  {
    "enrollmentId": 101,
    "group": {
      "id": 10,
      "name": "Grupo A",
      "courseCode": "IS-488",
      "courseName": "Arquitectura de Software",
      "scheduleDay": "LUNES",
      "scheduleStart": "08:00",
      "scheduleEnd": "10:00",
      "room": "Lab 3"
    },
    "enrolledAt": "2026-12-05T08:00:03Z",
    "status": "active",
    "certificateReady": true
  }
]
```

---

## 5. Constancias PDF

### GET /api/certificate/:enrollmentId

Redirige a la URL presignada del PDF en R2 (válida por 5 minutos).

**Headers:** `Authorization: Bearer <token>`

**Response 302 — Redirect a URL presignada de R2**

```
Location: https://pub-xxx.r2.dev/certificates/101.pdf?X-Amz-Expires=300&...
```

**Response 202 — PDF aún generándose:**

```json
{
  "status": "generating",
  "retryAfter": 2
}
```

**Errores:** 401 | 403 | 404

---

## 6. WebSocket — Cupos en Tiempo Real

### GET /api/ws/group/:groupId

Establece una conexión WebSocket proxied al Durable Object `group-{groupId}`. Usa la Hibernation API de Cloudflare — el DO no consume compute mientras no hay mensajes.

**Headers:** `Upgrade: websocket` | `Authorization: Bearer <token>` (en query param `?token=`)

**Protocolo (mensajes del servidor al cliente):**

```json
{ "type": "SLOT_UPDATE", "groupId": 10, "slotsAvailable": 6 }
{ "type": "WINDOW_OPEN",  "groupId": 10, "opensAt": "2026-12-05T08:00:00Z" }
{ "type": "WINDOW_CLOSE", "groupId": 10 }
{ "type": "PING" }
```

**Protocolo (mensajes del cliente al servidor):**

```json
{ "type": "PONG" }
{ "type": "SUBSCRIBE", "groupId": 10 }
```

**Notas:**
- El DO hace broadcast a todos los clientes conectados al recibir un cambio de cupo.
- Cloudflare Hibernation API cierra el WebSocket tras ~30s de inactividad; el cliente reconecta automáticamente.

---

## 7. Asistente IA

### POST /api/ai/faq

Envía una pregunta al asistente de FAQ. Usa Workers AI con el modelo `@cf/meta/llama-3.1-8b-instruct`.

**Headers:** `Authorization: Bearer <token>`

**Request:**

```json
{
  "question": "¿Cuántos grupos puedo cursar del mismo laboratorio?"
}
```

**Response 200:**

```json
{
  "answer": "Solo puedes matricularte en un grupo por curso. Si ya tienes un grupo activo en IS-488, el sistema no te permitirá agregar otro grupo del mismo curso.",
  "model": "@cf/meta/llama-3.1-8b-instruct"
}
```

**Errores:** 400 `VALIDATION_ERROR` | 429 `RATE_LIMITED` (protección de cuota diaria)

---

## 8. Administración

Todos los endpoints `/api/admin/**` requieren `role = 'admin'` en el JWT. Devuelven `403 FORBIDDEN` si se accede con un token de estudiante.

### POST /api/admin/courses

Crea un nuevo curso.

**Request:**

```json
{
  "code": "IS-488",
  "name": "Arquitectura de Software",
  "semester": "2026-I"
}
```

**Response 201:**

```json
{ "id": 1, "code": "IS-488", "name": "Arquitectura de Software", "semester": "2026-I" }
```

---

### POST /api/admin/courses/:courseId/groups

Crea un grupo de laboratorio para un curso.

**Request:**

```json
{
  "name": "Grupo A",
  "maxSlots": 20,
  "scheduleDay": "LUNES",
  "scheduleStart": "08:00",
  "scheduleEnd": "10:00",
  "room": "Lab 3"
}
```

**Response 201:**

```json
{ "id": 10, "courseId": 1, "name": "Grupo A", "maxSlots": 20, ... }
```

**Efecto secundario:** El DO `group-{id}` se inicializa con `slots_available = maxSlots`.

---

### PUT /api/admin/groups/:groupId/window

Define o actualiza la ventana de matrícula de un grupo.

**Request:**

```json
{
  "openAt": "2026-12-05T08:00:00Z",
  "closeAt": "2026-12-05T23:59:59Z"
}
```

**Response 200:**

```json
{ "groupId": 10, "openAt": "2026-12-05T08:00:00Z", "closeAt": "2026-12-05T23:59:59Z" }
```

---

### PUT /api/admin/groups/:groupId/window/close

Cierra la ventana de matrícula manualmente (antes de la hora programada).

**Response 200:**

```json
{ "groupId": 10, "closed": true, "closedAt": "2026-12-05T10:30:00Z" }
```

**Efecto secundario:** Elimina `enrollment:window:{courseId}:open` de KV inmediatamente.

---

### GET /api/admin/groups/:groupId/enrollments

Lista todos los estudiantes matriculados en un grupo (para visualización en tiempo real del admin).

**Response 200:**

```json
{
  "groupId": 10,
  "groupName": "Grupo A",
  "maxSlots": 20,
  "enrolled": 13,
  "students": [
    {
      "studentId": 42,
      "code": "20201234",
      "name": "Juan Pérez",
      "email": "juan@unsch.edu.pe",
      "enrolledAt": "2026-12-05T08:00:03Z"
    }
  ]
}
```

---

### GET /api/admin/groups/:groupId/export

Exporta la lista de matriculados en CSV.

**Response 200 — Content-Type: text/csv:**

```
code,name,email,enrolled_at
20201234,Juan Pérez,juan@unsch.edu.pe,2026-12-05T08:00:03Z
20201235,María García,maria@unsch.edu.pe,2026-12-05T08:00:05Z
```

---

## 9. Resumen de Endpoints

| Método | Ruta | Auth | Rol | Descripción |
|--------|------|------|-----|-------------|
| POST | `/api/auth/login` | No | — | Login con Turnstile |
| POST | `/api/auth/logout` | Sí | any | Invalidar sesión |
| GET | `/api/courses` | Sí | student | Catálogo de cursos |
| GET | `/api/courses/:id/groups/:gid` | Sí | student | Detalle de grupo |
| POST | `/api/enrollment` | Sí | student | Matricularse |
| DELETE | `/api/enrollment/:id` | Sí | student | Retirarse |
| GET | `/api/enrollment/mine` | Sí | student | Mis matrículas |
| GET | `/api/certificate/:id` | Sí | student | Descargar PDF |
| GET | `/api/ws/group/:id` | Sí | any | WebSocket cupos |
| POST | `/api/ai/faq` | Sí | any | Asistente IA |
| POST | `/api/admin/courses` | Sí | admin | Crear curso |
| POST | `/api/admin/courses/:id/groups` | Sí | admin | Crear grupo |
| PUT | `/api/admin/groups/:id/window` | Sí | admin | Configurar ventana |
| PUT | `/api/admin/groups/:id/window/close` | Sí | admin | Cerrar ventana |
| GET | `/api/admin/groups/:id/enrollments` | Sí | admin | Ver matriculados |
| GET | `/api/admin/groups/:id/export` | Sí | admin | Exportar CSV |
