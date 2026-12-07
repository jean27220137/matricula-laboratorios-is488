import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { api } from '../api';

interface Group {
  id: number; name: string; maxSlots: number; slotsAvailable: number;
  scheduleDay: string; scheduleStart: string; scheduleEnd: string;
  room: string; windowOpen: boolean; enrollmentOpenAt: string | null; enrollmentCloseAt: string | null;
}
interface Course { id: number; code: string; name: string; semester: string; groups: Group[]; }

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const HOURS = Array.from({ length: 14 }, (_, i) => `${String(i + 7).padStart(2, '0')}:00`);
const LABS = ['Lab 01 H-212', 'Lab 02 H-213', 'Lab 03 H-214', 'Lab 04 H-218', 'Lab 05 H-219'];

type Tab = 'grupos' | 'nuevo-curso' | 'nuevo-grupo';

export function Admin() {
  const { token, name, logout } = useAuthStore();
  const navigate = useNavigate();
  const [courses, setCourses] = useState<Course[]>([]);
  const [tab, setTab] = useState<Tab>('grupos');
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
  const [windowForm, setWindowForm] = useState({ openAt: '', closeAt: '' });
  const [toast, setToast] = useState('');
  const [enrollmentsModal, setEnrollmentsModal] = useState<{ group: Group; students: unknown[] } | null>(null);
  const [confirmClose, setConfirmClose] = useState<Group | null>(null);

  // Formulario nuevo curso
  const [courseForm, setCourseForm] = useState({ code: '', name: '', semester: '2026-II' });
  // Formulario nuevo grupo
  const [groupForm, setGroupForm] = useState({
    courseId: '', name: '', maxSlots: '20',
    scheduleDay: 'Lunes', scheduleStart: '07:00', scheduleEnd: '09:00', room: 'Lab 01 H-212',
  });

  const load = useCallback(async () => {
    if (!token) return;
    setCourses(await api.getCourses(token) as Course[]);
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3500); };

  const handleSetWindow = async (groupId: number) => {
    if (!token || !windowForm.openAt || !windowForm.closeAt) return;
    try {
      await api.setWindow(token, groupId, new Date(windowForm.openAt).toISOString(), new Date(windowForm.closeAt).toISOString());
      showToast('Ventana configurada.');
      setSelectedGroup(null);
      await load();
    } catch { showToast('Error al configurar la ventana.'); }
  };

  const handleOpenNow = async (groupId: number) => {
    if (!token) return;
    const closeAt = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
    try {
      await api.setWindow(token, groupId, new Date().toISOString(), closeAt);
      showToast('Ventana abierta por 2 horas.');
      await load();
    } catch { showToast('Error.'); }
  };

  const handleCloseNow = async (groupId: number) => {
    if (!token) return;
    try {
      await api.closeWindowNow(token, groupId);
      showToast('Ventana cerrada.');
      setConfirmClose(null);
      await load();
    } catch { showToast('Error.'); }
  };

  const handleViewEnrollments = async (group: Group) => {
    if (!token) return;
    try {
      const data = await api.getGroupEnrollments(token, group.id) as { students: unknown[] };
      setEnrollmentsModal({ group, students: data.students ?? [] });
    } catch { showToast('Error al cargar matrículas.'); }
  };

  const handleCreateCourse = async () => {
    if (!token || !courseForm.code || !courseForm.name) return;
    try {
      await api.createCourse(token, courseForm);
      showToast(`Curso ${courseForm.code} creado.`);
      setCourseForm({ code: '', name: '', semester: '2026-II' });
      setTab('grupos');
      await load();
    } catch { showToast('Error al crear el curso.'); }
  };

  const handleCreateGroup = async () => {
    if (!token || !groupForm.courseId || !groupForm.name) return;
    try {
      await api.createGroup(token, parseInt(groupForm.courseId), {
        name: groupForm.name,
        maxSlots: parseInt(groupForm.maxSlots),
        scheduleDay: groupForm.scheduleDay,
        scheduleStart: groupForm.scheduleStart,
        scheduleEnd: groupForm.scheduleEnd,
        room: groupForm.room,
      });
      showToast(`Grupo "${groupForm.name}" creado.`);
      setGroupForm(f => ({ ...f, name: '' }));
      setTab('grupos');
      await load();
    } catch { showToast('Error al crear el grupo.'); }
  };

  const handleLogout = async () => {
    if (token) await api.logout(token).catch(() => {});
    logout(); navigate('/login');
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f4f6fa' }}>
      <nav style={{ background: '#1a3a6e', color: '#fff', padding: '0 24px', height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 700 }}>Admin — Matrícula UNSCH</span>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <span style={{ opacity: .8, fontSize: 14 }}>{name}</span>
          <button onClick={handleLogout} className="btn-ghost btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>Salir</button>
        </div>
      </nav>

      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 16px' }}>
        {/* Tabs */}
        <div style={{ display: 'flex', gap: 4, marginBottom: 24, borderBottom: '2px solid #e2e8f0' }}>
          {([['grupos', 'Gestión de Grupos'], ['nuevo-curso', '+ Nuevo Curso'], ['nuevo-grupo', '+ Nuevo Grupo']] as [Tab, string][]).map(([t, label]) => (
            <button key={t} onClick={() => setTab(t)} style={{
              padding: '10px 20px', border: 'none', background: 'none', cursor: 'pointer',
              fontWeight: 600, fontSize: 14, color: tab === t ? '#1a3a6e' : '#6b7480',
              borderBottom: `3px solid ${tab === t ? '#1a3a6e' : 'transparent'}`,
              marginBottom: -2,
            }}>{label}</button>
          ))}
        </div>

        {/* Tab: Gestión de grupos */}
        {tab === 'grupos' && courses.map(course => (
          <div key={course.id} className="card" style={{ marginBottom: 20 }}>
            <h3 style={{ margin: '0 0 16px', color: '#1a3a6e' }}>{course.code} · {course.name} · {course.semester}</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f4f5f7' }}>
                  {['Grupo', 'Horario', 'Aula', 'Matriculados', 'Ventana', 'Acciones'].map(h => (
                    <th key={h} style={{ padding: '8px 10px', textAlign: 'left', color: '#6b7480', fontWeight: 600, fontSize: 12 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {course.groups.map(g => (
                  <tr key={g.id} style={{ borderTop: '1px solid #e0e5ea' }}>
                    <td style={{ padding: '10px', fontWeight: 500 }}>{g.name}</td>
                    <td style={{ padding: '10px', color: '#6b7480' }}>{g.scheduleDay} {g.scheduleStart}–{g.scheduleEnd}</td>
                    <td style={{ padding: '10px', color: '#6b7480' }}>{g.room}</td>
                    <td style={{ padding: '10px' }}>
                      <span style={{ fontWeight: 600, color: g.slotsAvailable === 0 ? '#dc2626' : '#12a76b' }}>
                        {g.maxSlots - g.slotsAvailable}/{g.maxSlots}
                      </span>
                    </td>
                    <td style={{ padding: '10px' }}>
                      <span className={`badge ${g.windowOpen ? 'badge-green' : 'badge-gray'}`}>
                        {g.windowOpen ? 'Abierta' : g.enrollmentOpenAt ? 'Programada' : 'Cerrada'}
                      </span>
                    </td>
                    <td style={{ padding: '10px' }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {!g.windowOpen && (
                          <button className="btn-primary btn-sm" onClick={() => handleOpenNow(g.id)}>Abrir ahora</button>
                        )}
                        {g.windowOpen && (
                          <button className="btn-danger btn-sm" onClick={() => setConfirmClose(g)}>Cerrar</button>
                        )}
                        <button className="btn-ghost btn-sm" onClick={() => { setSelectedGroup(g); setWindowForm({ openAt: '', closeAt: '' }); }}>Programar</button>
                        <button className="btn-ghost btn-sm" onClick={() => handleViewEnrollments(g)}>Ver alumnos</button>
                        <button className="btn-ghost btn-sm" onClick={() => window.open(`/api/admin/groups/${g.id}/export`, '_blank')}>CSV</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

        {/* Tab: Nuevo Curso */}
        {tab === 'nuevo-curso' && (
          <div className="card" style={{ maxWidth: 480 }}>
            <h3 style={{ margin: '0 0 20px', color: '#1a3a6e' }}>Crear Nuevo Curso</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label>Código</label>
                <input placeholder="ej. IS-488" value={courseForm.code} onChange={e => setCourseForm(f => ({ ...f, code: e.target.value }))} />
              </div>
              <div>
                <label>Nombre</label>
                <input placeholder="ej. Arquitectura de Software" value={courseForm.name} onChange={e => setCourseForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div>
                <label>Semestre</label>
                <input placeholder="ej. 2026-II" value={courseForm.semester} onChange={e => setCourseForm(f => ({ ...f, semester: e.target.value }))} />
              </div>
              <button className="btn-primary" onClick={handleCreateCourse} disabled={!courseForm.code || !courseForm.name}>
                Crear Curso
              </button>
            </div>
          </div>
        )}

        {/* Tab: Nuevo Grupo */}
        {tab === 'nuevo-grupo' && (
          <div className="card" style={{ maxWidth: 520 }}>
            <h3 style={{ margin: '0 0 20px', color: '#1a3a6e' }}>Crear Nuevo Grupo</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label>Curso</label>
                <select value={groupForm.courseId} onChange={e => setGroupForm(f => ({ ...f, courseId: e.target.value }))}>
                  <option value="">Seleccionar curso...</option>
                  {courses.map(c => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
                </select>
              </div>
              <div>
                <label>Nombre del grupo</label>
                <input placeholder="ej. G1 — Lab02 Lunes" value={groupForm.name} onChange={e => setGroupForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label>Día</label>
                  <select value={groupForm.scheduleDay} onChange={e => setGroupForm(f => ({ ...f, scheduleDay: e.target.value }))}>
                    {DAYS.map(d => <option key={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label>Laboratorio</label>
                  <select value={groupForm.room} onChange={e => setGroupForm(f => ({ ...f, room: e.target.value }))}>
                    {LABS.map(l => <option key={l}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label>Hora inicio</label>
                  <select value={groupForm.scheduleStart} onChange={e => setGroupForm(f => ({ ...f, scheduleStart: e.target.value }))}>
                    {HOURS.slice(0, -1).map(h => <option key={h}>{h}</option>)}
                  </select>
                </div>
                <div>
                  <label>Hora fin</label>
                  <select value={groupForm.scheduleEnd} onChange={e => setGroupForm(f => ({ ...f, scheduleEnd: e.target.value }))}>
                    {HOURS.slice(1).map(h => <option key={h}>{h}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label>Cupos máximos</label>
                <input type="number" min="1" max="60" value={groupForm.maxSlots} onChange={e => setGroupForm(f => ({ ...f, maxSlots: e.target.value }))} />
              </div>
              <button className="btn-primary" onClick={handleCreateGroup} disabled={!groupForm.courseId || !groupForm.name}>
                Crear Grupo
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal programar ventana */}
      {selectedGroup && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div className="card" style={{ maxWidth: 400, width: '90%' }}>
            <h3 style={{ margin: '0 0 20px', color: '#1a3a6e' }}>Programar Ventana — {selectedGroup.name}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div><label>Apertura</label><input type="datetime-local" value={windowForm.openAt} onChange={e => setWindowForm(f => ({ ...f, openAt: e.target.value }))} /></div>
              <div><label>Cierre</label><input type="datetime-local" value={windowForm.closeAt} onChange={e => setWindowForm(f => ({ ...f, closeAt: e.target.value }))} /></div>
              <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
                <button className="btn-ghost" onClick={() => setSelectedGroup(null)}>Cancelar</button>
                <button className="btn-primary" onClick={() => handleSetWindow(selectedGroup.id)}>Guardar</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal ver alumnos */}
      {enrollmentsModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div className="card" style={{ maxWidth: 560, width: '90%', maxHeight: '80vh', overflow: 'auto' }}>
            <h3 style={{ margin: '0 0 16px', color: '#1a3a6e' }}>Alumnos matriculados — {enrollmentsModal.group.name}</h3>
            {enrollmentsModal.students.length === 0 ? (
              <p style={{ color: '#6b7480' }}>Sin matrículas activas.</p>
            ) : (
              <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                <thead><tr style={{ background: '#f4f5f7' }}>
                  {['#', 'Código', 'Nombre', 'Email', 'Fecha'].map(h => (
                    <th key={h} style={{ padding: '8px 10px', textAlign: 'left', color: '#6b7480', fontWeight: 600, fontSize: 12 }}>{h}</th>
                  ))}
                </tr></thead>
                <tbody>
                  {(enrollmentsModal.students as { code: string; name: string; email: string; enrolled_at: string }[]).map((s, i) => (
                    <tr key={i} style={{ borderTop: '1px solid #e0e5ea' }}>
                      <td style={{ padding: '8px 10px', color: '#6b7480' }}>{i + 1}</td>
                      <td style={{ padding: '8px 10px', fontWeight: 600 }}>{s.code}</td>
                      <td style={{ padding: '8px 10px' }}>{s.name}</td>
                      <td style={{ padding: '8px 10px', color: '#6b7480' }}>{s.email}</td>
                      <td style={{ padding: '8px 10px', color: '#6b7480' }}>{new Date(s.enrolled_at).toLocaleDateString('es-PE')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn-ghost btn-sm" onClick={() => window.open(`/api/admin/groups/${enrollmentsModal.group.id}/export`, '_blank')}>Descargar CSV</button>
              <button className="btn-ghost" onClick={() => setEnrollmentsModal(null)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal confirmar cierre de ventana */}
      {confirmClose && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div className="card" style={{ maxWidth: 380, width: '90%' }}>
            <h3 style={{ margin: '0 0 12px', color: '#1a3a6e' }}>Cerrar ventana de matrícula</h3>
            <p style={{ fontSize: 14, color: '#374151', margin: '0 0 20px' }}>
              ¿Cerrar la ventana del grupo <strong>{confirmClose.name}</strong>? Los estudiantes ya no podrán matricularse ni retirarse.
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button className="btn-ghost" onClick={() => setConfirmClose(null)}>Cancelar</button>
              <button className="btn-danger" onClick={() => handleCloseNow(confirmClose.id)}>Cerrar ventana</button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', background: '#1a3a6e', color: '#fff', padding: '12px 24px', borderRadius: 10, fontSize: 14, zIndex: 100 }}>
          {toast}
        </div>
      )}
    </div>
  );
}
