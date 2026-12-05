# docs/06 — Diseño de Interfaz de Usuario

**Mockups Hi-Fi (Figma Design):** https://www.figma.com/design/jLT4KACEpjmpjQR8vbDBBG  
**Estilo:** Colores institucionales UNSCH — Navy #1a3a6e, Rojo #c0392b  
**Framework:** React + Vite + TypeScript  
**Estado global:** Zustand (authStore, slotStore)

---

## 1. Sistema de Diseño

### 1.1 Paleta de Colores

| Variable | Valor | Uso |
|----------|-------|-----|
| `--blue-900` | `#1a3a6e` | Navbar, botones primarios, encabezados |
| `--red-700` | `#c0392b` | Acciones destructivas, alertas, logo |
| `--bg-gray` | `#f4f5f7` | Fondo general de la aplicación |
| `--white` | `#ffffff` | Cards, modales, campos de formulario |
| `--dark` | `#1a1e27` | Texto principal |
| `--gray-500` | `#6b7480` | Texto secundario, placeholders |
| `--border` | `#e0e5ea` | Bordes de cards y campos |
| `--green-500` | `#12a76b` | Cupos disponibles, éxito |
| `--orange-400` | `#fa8011` | Cupos bajos (≤ 5) |
| `--blue-50` | `#eaf0ff` | Fondos de badges |

### 1.2 Tipografía

- **Encabezados:** Inter Bold 24/20px
- **Cuerpo:** Inter Regular 14/16px
- **Labels:** Inter Medium 12px uppercase tracking-wider
- **Monospace (códigos):** JetBrains Mono 13px

### 1.3 Componentes Base

```
Button: primary (blue-900), danger (red-700), ghost (transparent)
Card: white bg, border, border-radius 12px, shadow-sm
Badge: colored pill for status (open/closed/full)
Input: white bg, border, focus ring blue-900
Avatar: initials colored by hash of name
```

---

## 2. Pantallas

### 2.1 Login

**Figma Node:** `1:2` (x=0, y=0)  
**Ruta:** `/login`  
**Descripción:** Primera pantalla del sistema. Fondo degradado azul. Card blanca centrada con logo UNSCH, campos de código y contraseña, widget Turnstile invisible y botón de acceso.

```
┌──────────────────────────────────────────────┐
│                                              │
│            [LOGO UNSCH]                      │
│     Escuela de Ingeniería de Sistemas        │
│         Sistema de Matrícula                 │
│                                              │
│  ┌────────────────────────────────────────┐  │
│  │                                        │  │
│  │  Código Universitario                  │  │
│  │  ┌──────────────────────────────────┐  │  │
│  │  │  20201234                        │  │  │
│  │  └──────────────────────────────────┘  │  │
│  │                                        │  │
│  │  Contraseña                            │  │
│  │  ┌──────────────────────────────────┐  │  │
│  │  │  ••••••••                        │  │  │
│  │  └──────────────────────────────────┘  │  │
│  │                                        │  │
│  │  [Cloudflare Turnstile — invisible]    │  │
│  │                                        │  │
│  │  ┌──────────────────────────────────┐  │  │
│  │  │         Iniciar Sesión           │  │  │
│  │  └──────────────────────────────────┘  │  │
│  │                                        │  │
│  └────────────────────────────────────────┘  │
│                                              │
└──────────────────────────────────────────────┘
```

**Estados:**
- **Normal:** Campos vacíos, botón habilitado
- **Loading:** Botón con spinner, campos deshabilitados
- **Error:** Mensaje rojo bajo campos (`Código o contraseña incorrectos`)
- **Bot detectado:** Mensaje `Verificación de seguridad fallida. Intenta de nuevo.`

---

### 2.2 Dashboard del Estudiante

**Figma Node:** `1:25` (x=1540, y=0)  
**Ruta:** `/`  
**Descripción:** Pantalla principal del estudiante. Navbar azul con nombre del usuario y botón de logout. Countdown hasta la apertura de matrícula. Grid de tarjetas de cursos con cupos en tiempo real via WebSocket.

```
┌──────────────────────────────────────────────────────────────┐
│ [UNSCH]  Sistema de Matrícula       Juan Pérez  [Salir]      │ ← Navbar azul
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  Matrícula abre en:  ┌─────────────────────────────────┐    │
│                      │  02 : 45 : 30                   │    │ ← Countdown
│                      │  horas  min  seg                │    │
│                      └─────────────────────────────────┘    │
│                                                              │
│  Cursos Disponibles                              Semestre    │
│  ───────────────────────────────────────         2026-I      │
│                                                              │
│  ┌───────────────────────────┐  ┌───────────────────────────┐│
│  │ IS-488                    │  │ IS-412                    ││
│  │ Arquitectura de Software  │  │ Redes de Computadores     ││
│  │                           │  │                           ││
│  │ Grupo A  ● 7/20 cupos     │  │ Grupo B  ● 12/20 cupos   ││
│  │ Lunes 08:00 - 10:00       │  │ Martes 10:00 - 12:00     ││
│  │ Lab 3                     │  │ Lab 1                     ││
│  │                           │  │                           ││
│  │ [█████████░░░░] 35%       │  │ [████████████░░] 60%     ││
│  │                           │  │                           ││
│  │  [Matricularme]           │  │  [Matricularme]           ││
│  └───────────────────────────┘  └───────────────────────────┘│
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

**Componentes:**
- `CountdownTimer.tsx` — Calcula diff entre `enrollment_open_at` y `Date.now()`. Se sincroniza con el servidor en cada GET `/api/courses`.
- `SlotCounter.tsx` — Recibe updates via WebSocket. Color: verde (>5), naranja (1-5), rojo (0).
- `CourseCard.tsx` — Muestra curso, grupos, horario, barra de progreso de cupos.
- `EnrollButton.tsx` — Deshabilitado si: ventana cerrada, sin cupos, ya matriculado en ese curso.

**Estados del botón Matricularme:**
- `WINDOW_CLOSED` → botón gris, tooltip "Ventana cerrada"
- `NO_SLOTS` → botón rojo deshabilitado, "Sin cupos"
- `ENROLLED` → botón verde, "Matriculado ✓"
- `OPEN` → botón azul habilitado, "Matricularme"

---

### 2.3 Mis Matrículas

**Figma Node:** `3:2` (x=4620, y=0)  
**Ruta:** `/my-enrollments`  
**Descripción:** Lista de matrículas activas del estudiante con horarios, estado del PDF y botones de retiro y descarga.

```
┌──────────────────────────────────────────────────────────────┐
│ [UNSCH]  Sistema de Matrícula       Juan Pérez  [Salir]      │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  Mis Matrículas           Semestre 2026-I                    │
│  ──────────────                                              │
│                                                              │
│  ┌──────────────────────────────────────────────────────────┐│
│  │  IS-488 · Arquitectura de Software                       ││
│  │  Grupo A  │  Lunes 08:00–10:00  │  Lab 3                 ││
│  │  Matriculado el 05/12/2026 08:00:03 UTC                  ││
│  │                                                          ││
│  │  ● Activo     [⬇ Descargar Constancia]  [Retirarme]     ││
│  └──────────────────────────────────────────────────────────┘│
│                                                              │
│  ┌──────────────────────────────────────────────────────────┐│
│  │  IS-412 · Redes de Computadores                          ││
│  │  Grupo B  │  Martes 10:00–12:00  │  Lab 1               ││
│  │  Matriculado el 05/12/2026 08:02:17 UTC                  ││
│  │                                                          ││
│  │  ● Activo     [⬇ Generando PDF...]       [Retirarme]    ││
│  └──────────────────────────────────────────────────────────┘│
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

**Comportamiento:**
- "Descargar Constancia" → GET `/api/certificate/:id` → 302 redirect a R2 presigned URL
- "Generando PDF..." → polling cada 2s a GET `/api/certificate/:id` hasta que responda 302 (no 202)
- "Retirarme" → modal de confirmación → DELETE `/api/enrollment/:id`

---

### 2.4 Panel de Administración

**Figma Node:** `1:160` (x=3080, y=0)  
**Ruta:** `/admin`  
**Descripción:** Panel exclusivo para administradores. Tabs: Cursos, Grupos, Matrículas en tiempo real.

```
┌──────────────────────────────────────────────────────────────┐
│ [UNSCH]  Admin Panel                    Admin  [Salir]       │
├──────────────────────────────────────────────────────────────┤
│  [Cursos] [Grupos] [Matrículas]                              │ ← Tabs
├──────────────────────────────────────────────────────────────┤
│                                              [+ Nuevo Grupo] │
│                                                              │
│  IS-488 · Arquitectura de Software · 2026-I                  │
│  ┌──────┬──────────┬──────────┬──────────┬──────────────┐   │
│  │Grupo │ Horario  │ Cupos    │ Ventana  │ Acciones     │   │
│  ├──────┼──────────┼──────────┼──────────┼──────────────┤   │
│  │ A    │ Lun 8-10 │ 13/20    │ ✅ ABIERTA│ [Config] [✕]│   │
│  │ B    │ Mar 10-12│ 20/20    │ 🔒 LLENO  │ [Config] [✕]│   │
│  │ C    │ Jue 14-16│ 0/20     │ ⏰ 05/12  │ [Config] [✕]│   │
│  └──────┴──────────┴──────────┴──────────┴──────────────┘   │
│                                                              │
│  Grupo A — Matriculados (13/20)        [⬇ Exportar CSV]     │
│  ┌────────────┬──────────────────┬──────────────────────┐   │
│  │ Código     │ Nombre           │ Matriculado el        │   │
│  ├────────────┼──────────────────┼──────────────────────┤   │
│  │ 20201234   │ Juan Pérez       │ 05/12/2026 08:00     │   │
│  │ 20201235   │ María García     │ 05/12/2026 08:00     │   │
│  └────────────┴──────────────────┴──────────────────────┘   │
└──────────────────────────────────────────────────────────────┘
```

**Sub-pantallas del Admin:**

**Configurar Ventana de Matrícula (modal):**
```
┌──────────────────────────────────────────┐
│  Configurar Ventana — Grupo A            │
│                                          │
│  Fecha/Hora de Apertura                  │
│  ┌──────────────────────────────────┐    │
│  │  2026-12-05  08:00               │    │
│  └──────────────────────────────────┘    │
│                                          │
│  Fecha/Hora de Cierre                    │
│  ┌──────────────────────────────────┐    │
│  │  2026-12-05  23:59               │    │
│  └──────────────────────────────────┘    │
│                                          │
│  [Cancelar]          [Guardar Cambios]   │
└──────────────────────────────────────────┘
```

---

### 2.5 Modal de Confirmación de Matrícula

**Descripción:** Modal que aparece cuando el estudiante hace clic en "Matricularme". Muestra resumen del grupo y solicita confirmación. Triggered desde Dashboard o desde cualquier CourseCard.

```
┌──────────────────────────────────────────┐
│  Confirmar Matrícula                     │
│                                          │
│  Curso:    IS-488 Arquitectura Software  │
│  Grupo:    Grupo A                       │
│  Horario:  Lunes 08:00 – 10:00          │
│  Aula:     Laboratorio 3                 │
│  Cupos:    7 disponibles                 │
│                                          │
│  ⚠ Esta acción puede revertirse mientras │
│    la ventana de matrícula esté abierta. │
│                                          │
│  [Cancelar]        [Confirmar Matrícula] │
└──────────────────────────────────────────┘
```

**Estados post-confirmación:**
- **Éxito:** Toast verde "¡Matriculado exitosamente!" + redirige a /my-enrollments
- **Sin cupos:** Toast rojo "Sin cupos disponibles. Otro estudiante tomó el último cupo."
- **Cruce de horario:** Toast rojo "Conflicto de horario con [nombre del grupo en conflicto]"

---

## 3. Navegación y Rutas

```
/login                  → Login (público)
/                       → Dashboard del Estudiante (requiere auth)
/my-enrollments         → Mis Matrículas (requiere auth, role=student)
/admin                  → Panel Administrador (requiere auth, role=admin)
```

**Protección de rutas:** Un `PrivateRoute` wrapper verifica el token JWT del `authStore`. Si expirado o ausente → redirect a `/login`. Si role incorrecto → redirect a `/`.

---

## 4. Componentes React

| Componente | Ubicación | Descripción |
|------------|-----------|-------------|
| `SlotCounter` | `components/SlotCounter.tsx` | Muestra cupos en tiempo real via WebSocket. Se conecta a `/api/ws/group/:id`. Reconecta automáticamente. |
| `CountdownTimer` | `components/CountdownTimer.tsx` | Countdown hasta apertura de matrícula. Calcula diff client-side desde `enrollmentOpenAt`. |
| `EnrollButton` | `components/EnrollButton.tsx` | Botón de matrícula con estados: OPEN/CLOSED/FULL/ENROLLED/LOADING. |
| `CourseCard` | `components/CourseCard.tsx` | Tarjeta de curso con grupos, horarios y SlotCounter embebido. |
| `Login` | `pages/Login.tsx` | Formulario de login con integración Turnstile. |
| `Dashboard` | `pages/Dashboard.tsx` | Grid de CourseCards + CountdownTimer. |
| `MyEnrollments` | `pages/MyEnrollments.tsx` | Lista de matrículas con descarga PDF y retiro. |
| `Admin` | `pages/Admin.tsx` | Tabla de grupos con gestión de ventanas y exportación. |
| `authStore` | `stores/authStore.ts` | Zustand: token JWT, role, userId, login(), logout(). |
| `slotStore` | `stores/slotStore.ts` | Zustand: mapa groupId→slotsAvailable, actualizado por WS. |

---

## 5. Flujo de Usuario Principal (Happy Path)

```
1. Estudiante visita la URL
2. Sistema redirige a /login
3. Ingresa código + contraseña → Turnstile invisible pasa → JWT emitido
4. Redirige a Dashboard → Ve cursos con cupos en tiempo real
5. Espera countdown → Ventana abre → Botones se habilitan
6. Clic "Matricularme" en Grupo A → Modal de confirmación
7. Confirma → 201 enrollmentId: 101 → Toast de éxito
8. SlotCounter actualiza de 7 a 6 en tiempo real para todos los otros clientes
9. Navega a Mis Matrículas → Ve matrícula activa con "Generando PDF..."
10. Tras ~2s → PDF listo → Botón "Descargar Constancia"
11. Descarga PDF → Redirección a URL presignada R2
```
