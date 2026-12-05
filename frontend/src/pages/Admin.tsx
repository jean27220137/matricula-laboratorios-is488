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

export function Admin() {
  const { token, name, logout } = useAuthStore();
  const navigate = useNavigate();
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
  const [windowForm, setWindowForm] = useState({ openAt: '', closeAt: '' });
  const [toast, setToast] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    const data = await api.getCourses(token) as Course[];
    setCourses(data);
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  const handleSetWindow = async (groupId: number) => {
    if (!token || !windowForm.openAt || !windowForm.closeAt) return;
    try {
      await api.setWindow(token, groupId, new Date(windowForm.openAt).toISOString(), new Date(windowForm.closeAt).toISOString());
      showToast('Ventana configurada correctamente.');
      setSelectedGroup(null);
      await load();
    } catch { showToast('Error al configurar la ventana.'); }
  };

  const handleCloseNow = async (groupId: number) => {
    if (!token || !confirm('¿Cerrar la ventana ahora?')) return;
    try {
      await api.closeWindowNow(token, groupId);
      showToast('Ventana cerrada.');
      await load();
    } catch { showToast('Error.'); }
  };

  const handleExport = (groupId: number) => {
    window.open(`/api/admin/groups/${groupId}/export`, '_blank');
  };

  const handleLogout = async () => {
    if (token) await api.logout(token).catch(() => {});
    logout();
    navigate('/login');
  };

  return (
    <div style={{ minHeight: '100vh' }}>
      <nav style={{ background: '#1a3a6e', color: '#fff', padding: '0 24px', height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 700 }}>🎓 Admin Panel — UNSCH</span>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <span style={{ opacity: .8, fontSize: 14 }}>{name}</span>
          <button onClick={handleLogout} className="btn-ghost btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>Salir</button>
        </div>
      </nav>

      <div style={{ maxWidth: 1100, margin: '0 auto', padding: 24 }}>
        <h2 style={{ color: '#1a3a6e', marginBottom: 20 }}>Gestión de Grupos</h2>

        {courses.map(course => (
          <div key={course.id} className="card" style={{ marginBottom: 20 }}>
            <h3 style={{ margin: '0 0 16px', color: '#1a3a6e' }}>{course.code} · {course.name} · {course.semester}</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr style={{ background: '#f4f5f7', textAlign: 'left' }}>
                  {['Grupo', 'Horario', 'Cupos', 'Ventana', 'Acciones'].map(h => (
                    <th key={h} style={{ padding: '8px 12px', fontWeight: 600, color: '#6b7480', fontSize: 12 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {course.groups.map(g => (
                  <tr key={g.id} style={{ borderTop: '1px solid #e0e5ea' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 500 }}>{g.name}</td>
                    <td style={{ padding: '10px 12px', color: '#6b7480' }}>{g.scheduleDay} {g.scheduleStart}–{g.scheduleEnd}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ color: g.slotsAvailable === 0 ? '#dc2626' : '#12a76b', fontWeight: 600 }}>
                        {g.maxSlots - g.slotsAvailable}/{g.maxSlots}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <span className={`badge ${g.windowOpen ? 'badge-green' : 'badge-gray'}`}>
                        {g.windowOpen ? '✅ Abierta' : g.enrollmentOpenAt ? '⏰ Programada' : '—'}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button className="btn-ghost btn-sm" onClick={() => setSelectedGroup(g)}>Configurar</button>
                        {g.windowOpen && <button className="btn-danger btn-sm" onClick={() => handleCloseNow(g.id)}>Cerrar</button>}
                        <button className="btn-ghost btn-sm" onClick={() => handleExport(g.id)}>⬇ CSV</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>

      {/* Modal configurar ventana */}
      {selectedGroup && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div className="card" style={{ maxWidth: 400, width: '90%' }}>
            <h3 style={{ margin: '0 0 20px', color: '#1a3a6e' }}>Configurar Ventana — {selectedGroup.name}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label>Apertura</label>
                <input type="datetime-local" value={windowForm.openAt} onChange={e => setWindowForm(f => ({ ...f, openAt: e.target.value }))} />
              </div>
              <div>
                <label>Cierre</label>
                <input type="datetime-local" value={windowForm.closeAt} onChange={e => setWindowForm(f => ({ ...f, closeAt: e.target.value }))} />
              </div>
              <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 4 }}>
                <button className="btn-ghost" onClick={() => setSelectedGroup(null)}>Cancelar</button>
                <button className="btn-primary" onClick={() => handleSetWindow(selectedGroup.id)}>Guardar</button>
              </div>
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
