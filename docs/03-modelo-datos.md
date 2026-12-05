# docs/03 — Modelo de Datos

**ER Diagram en FigJam:** https://www.figma.com/board/EpL8S6qRQwm4c6WwLsbejb

---

## 1. Diagrama ER (Mermaid)

```mermaid
erDiagram
    STUDENTS ||--o{ COURSES : teaches
    COURSES ||--|{ LAB_GROUPS : contains
    STUDENTS ||--o{ ENROLLMENTS : registers
    LAB_GROUPS ||--o{ ENROLLMENTS : receives
    STUDENTS ||--o{ AUDIT_LOG : logs

    STUDENTS {
        int id PK
        string code UK "Codigo universitario ej 20201234"
        string name
        string email UK
        string password_hash "PBKDF2 via WebCrypto"
        string role "student or admin"
        string created_at "ISO-8601 UTC"
    }
    COURSES {
        int id PK
        string code UK "Ej IS-488"
        string name
        string semester "Ej 2026-I"
        int teacher_id FK
        string created_at
    }
    LAB_GROUPS {
        int id PK
        int course_id FK
        string name "Ej Grupo A"
        int max_slots "Cupos maximos"
        string schedule_day "LUNES MARTES etc"
        string schedule_start "HH:MM"
        string schedule_end "HH:MM"
        string room "Aula o laboratorio"
        string enrollment_open_at "ISO-8601 null si no definida"
        string enrollment_close_at "ISO-8601 null si no definida"
    }
    ENROLLMENTS {
        int id PK
        int student_id FK
        int group_id FK
        string enrolled_at
        string status "active or withdrawn"
    }
    AUDIT_LOG {
        int id PK
        int actor_id FK
        string action "ENROLL WITHDRAW LOGIN etc"
        string entity "enrollment group student"
        int entity_id
        string detail "JSON blob"
        string created_at
    }
```

---

## 2. Descripción de Tablas

### 2.1 `students`

Almacena estudiantes y administradores. El campo `role` distingue los dos tipos de usuario.

```sql
CREATE TABLE students (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  code          TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'student'
                CHECK(role IN ('student', 'admin')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
```

**Notas:**
- `code`: código universitario de la UNSCH (ej. `20201234`). Único e inmutable.
- `password_hash`: generado con PBKDF2-SHA256 vía Web Crypto API (sin bcrypt, que no está disponible en Workers).
- Los administradores comparten la tabla con los estudiantes para simplificar la autenticación.

### 2.2 `courses`

Cursos del semestre. Un docente (admin) puede ser responsable de varios cursos.

```sql
CREATE TABLE courses (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  code       TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  semester   TEXT NOT NULL,
  teacher_id INTEGER REFERENCES students(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### 2.3 `lab_groups`

Grupos de laboratorio. Cada grupo pertenece a un curso y tiene cupos limitados, horario y ventana de matrícula.

```sql
CREATE TABLE lab_groups (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id            INTEGER NOT NULL REFERENCES courses(id),
  name                 TEXT NOT NULL,
  max_slots            INTEGER NOT NULL DEFAULT 20,
  schedule_day         TEXT NOT NULL,
  schedule_start       TEXT NOT NULL,
  schedule_end         TEXT NOT NULL,
  room                 TEXT NOT NULL DEFAULT '',
  enrollment_open_at   TEXT,
  enrollment_close_at  TEXT,
  created_at           TEXT NOT NULL DEFAULT (datetime('now'))
);
```

**Notas:**
- `schedule_day`: `'LUNES'`, `'MARTES'`, ..., `'SABADO'` (cadena en español para facilitar la lectura).
- `schedule_start` / `schedule_end`: formato `'HH:MM'` (24h).
- `enrollment_open_at` y `enrollment_close_at`: ISO-8601 en UTC. `NULL` = ventana no configurada.

### 2.4 `enrollments`

Registro de matrículas. El estado puede ser `'active'` o `'withdrawn'`.

```sql
CREATE TABLE enrollments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id  INTEGER NOT NULL REFERENCES students(id),
  group_id    INTEGER NOT NULL REFERENCES lab_groups(id),
  enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
  status      TEXT NOT NULL DEFAULT 'active'
              CHECK(status IN ('active', 'withdrawn')),
  UNIQUE(student_id, group_id)
);
```

**Índice crítico — una sola matrícula por curso por estudiante:**

```sql
CREATE UNIQUE INDEX idx_one_group_per_course
  ON enrollments(
    student_id,
    (SELECT course_id FROM lab_groups WHERE id = group_id)
  )
  WHERE status = 'active';
```

Este índice parcial es la **última línea de defensa** de la regla de negocio RN-01. D1/SQLite soporta índices parciales y expresiones en el índice. Garantiza que incluso ante bugs en la capa de aplicación, la base de datos rechazará una segunda matrícula en el mismo curso.

### 2.5 `audit_log`

Registro inmutable de todas las acciones críticas del sistema.

```sql
CREATE TABLE audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id   INTEGER REFERENCES students(id),
  action     TEXT NOT NULL,
  entity     TEXT NOT NULL,
  entity_id  INTEGER,
  detail     TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

**Acciones registradas:** `LOGIN`, `LOGOUT`, `ENROLL`, `WITHDRAW`, `PDF_GENERATED`, `WINDOW_OPEN`, `WINDOW_CLOSE`, `GROUP_CREATED`, `GROUP_UPDATED`.

---

## 3. Índices y Optimizaciones

```sql
-- Búsqueda de matrículas activas de un estudiante
CREATE INDEX idx_enrollments_student ON enrollments(student_id) WHERE status = 'active';

-- Búsqueda de grupos por curso (para admin)
CREATE INDEX idx_groups_course ON lab_groups(course_id);

-- Búsqueda por código universitario en login
-- (ya cubierto por UNIQUE en students.code)
```

---

## 4. Relación con Durable Objects

Los Durable Objects **no son parte de D1**. Cada DO (`group-{id}`) mantiene su propio SQLite interno con:

```
-- DO internal storage (via ctx.storage)
slots_available: number   -- cupos restantes (inicializado desde lab_groups.max_slots)
max_slots: number         -- capacidad máxima (referencia)
```

El DO es el árbitro en tiempo real; D1 es el sistema de registro. El flujo es:

```
1. DO confirma slot (atomic)       → D1 INSERT enrollment (system of record)
2. DO slot_available > 0           → si D1 falla, DO.revert() (increment back)
```

Esta separación garantiza que nunca haya más registros en D1 que slots confirmados por el DO.

---

## 5. Estrategia de Migraciones

Las migraciones se gestionan con `wrangler d1 migrations apply` y se numeran secuencialmente:

| Archivo | Contenido |
|---------|-----------|
| `0001_initial_schema.sql` | Tablas, índices, constraints |
| `0002_seed_dev.sql` | Datos de prueba (admin, cursos, grupos) |
| `0003_enrollment_window.sql` | Columnas `enrollment_open_at`, `enrollment_close_at` si se agregan después |

Cada migración es **idempotente** donde es posible (usar `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`).

---

## 6. Restricciones de Integridad

| Regla de Negocio | Mecanismo |
|------------------|-----------|
| Un estudiante, un grupo por curso | `UNIQUE INDEX idx_one_group_per_course` (parcial, WHERE status='active') |
| Cupos no negativos | Durable Object (check antes de decrement) |
| Roles válidos | `CHECK(role IN ('student', 'admin'))` |
| Status de matrícula válido | `CHECK(status IN ('active', 'withdrawn'))` |
| Sin duplicado (student, group) | `UNIQUE(student_id, group_id)` en enrollments |
| Cruce de horario | Validación en application layer (antes de llamar al DO) |
