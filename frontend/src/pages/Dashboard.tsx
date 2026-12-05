import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { SlotCounter } from '../components/SlotCounter';
import { CountdownTimer } from '../components/CountdownTimer';
import { EnrollButton } from '../components/EnrollButton';
import { api } from '../api';

interface Group {
  id: number; name: string; maxSlots: number; slotsAvailable: number;
  scheduleDay: string; scheduleStart: string; scheduleEnd: string;
  room: string; enrollmentOpenAt: string | null; windowOpen: boolean;
}

interface Course {
  id: number; code: string; name: string; semester: string;
  groups: Group[];
}

interface EnrollModal { group: Group; courseName: string }

export function Dashboard() {
  const { token, name, logout } = useAuthStore();
  const navigate = useNavigate();
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrolledGroups, setEnrolledGroups] = useState<Set<number>>(new Set());
  const [modal, setModal] = useState<EnrollModal | null>(null);
  const [enrolling, setEnrolling] = useState(false);
  const [toast, setToast] = useState('');

  const loadCourses = useCallback(async () => {
    if (!token) return;
    try {
      const data = await api.getCourses(token) as Course[];
      setCourses(data);
    } catch { /* ignore */ }
  }, [token]);

  useEffect(() => {
    loadCourses();
    const id = setInterval(loadCourses, 30_000);
    return () => clearInterval(id);
  }, [loadCourses]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const handleEnroll = async () => {
    if (!modal || !token) return;
    setEnrolling(true);
    try {
      const turnstileToken = '1x0000000000000000000000000000000AA'; // test key
      await api.enroll(token, modal.group.id, turnstileToken);
      setEnrolledGroups(prev => new Set([...prev, modal.group.id]));
      setModal(null);
      showToast('¡Matriculado exitosamente! 🎉');
      await loadCourses();
    } catch (err: unknown) {
      const e = err as { code?: string };
      setModal(null);
      if (e.code === 'NO_SLOTS') showToast('Sin cupos disponibles. Otro estudiante tomó el último cupo.');
      else if (e.code === 'SCHEDULE_CONFLICT') showToast('Cruce de horario con un grupo existente.');
      else if (e.code === 'SAME_COURSE') showToast('Ya estás matriculado en este curso.');
      else showToast('Error al procesar la matrícula. Intenta de nuevo.');
    } finally {
      setEnrolling(false);
    }
  };

  const handleLogout = async () => {
    if (token) await api.logout(token).catch(() => {/* ignore */});
    logout();
    navigate('/login');
  };

  // Encontrar la próxima ventana que abrirá
  const nextOpen = courses.flatMap(c => c.groups)
    .filter(g => !g.windowOpen && g.enrollmentOpenAt)
    .map(g => g.enrollmentOpenAt!)
    .sort()[0];

  return (
    <div style={{ minHeight: '100vh' }}>
      {/* Navbar */}
      <nav style={{ background: '#1a3a6e', color: '#fff', padding: '0 24px', height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 700 }}>🎓 Matrícula UNSCH</span>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <span style={{ opacity: .8, fontSize: 14 }}>{name}</span>
          <button onClick={() => navigate('/my-enrollments')} className="btn-ghost btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>Mis Matrículas</button>
          <button onClick={handleLogout} className="btn-ghost btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>Salir</button>
        </div>
      </nav>

      <div style={{ maxWidth: 1100, margin: '0 auto', padding: 24 }}>
        {nextOpen && <CountdownTimer targetDate={nextOpen} onExpire={loadCourses} />}

        <h2 style={{ margin: '16px 0 20px', color: '#1a3a6e' }}>Cursos Disponibles</h2>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
          {courses.flatMap(course =>
            course.groups.map(group => (
              <div key={group.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                  <div>
                    <span className="badge badge-blue" style={{ marginBottom: 6 }}>{course.code}</span>
                    <h3 style={{ margin: 0, fontSize: 15, color: '#1a1e27' }}>{course.name}</h3>
                    <p style={{ margin: '4px 0 0', color: '#6b7480', fontSize: 13 }}>{group.name}</p>
                  </div>
                  <span className={`badge ${group.windowOpen ? 'badge-green' : 'badge-gray'}`}>
                    {group.windowOpen ? 'Abierta' : 'Cerrada'}
                  </span>
                </div>

                <div style={{ color: '#6b7480', fontSize: 13, margin: '12px 0' }}>
                  <div>📅 {group.scheduleDay} {group.scheduleStart}–{group.scheduleEnd}</div>
                  <div>📍 {group.room}</div>
                </div>

                <SlotCounter groupId={group.id} initialSlots={group.slotsAvailable} maxSlots={group.maxSlots} />

                <div style={{ marginTop: 14 }}>
                  <EnrollButton
                    groupId={group.id}
                    windowOpen={group.windowOpen}
                    slotsAvailable={group.slotsAvailable}
                    enrolled={enrolledGroups.has(group.id)}
                    loading={enrolling && modal?.group.id === group.id}
                    onClick={() => setModal({ group, courseName: course.name })}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Modal de confirmación */}
      {modal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div className="card" style={{ maxWidth: 420, width: '90%' }}>
            <h3 style={{ margin: '0 0 16px', color: '#1a3a6e' }}>Confirmar Matrícula</h3>
            <table style={{ width: '100%', fontSize: 14, borderCollapse: 'collapse' }}>
              {[
                ['Curso', modal.courseName],
                ['Grupo', modal.group.name],
                ['Horario', `${modal.group.scheduleDay} ${modal.group.scheduleStart}–${modal.group.scheduleEnd}`],
                ['Aula', modal.group.room],
                ['Cupos', `${modal.group.slotsAvailable} disponibles`],
              ].map(([k, v]) => (
                <tr key={k}>
                  <td style={{ padding: '6px 0', color: '#6b7480', width: 80 }}>{k}</td>
                  <td style={{ padding: '6px 0', fontWeight: 500 }}>{v}</td>
                </tr>
              ))}
            </table>
            <p style={{ fontSize: 12, color: '#6b7480', margin: '12px 0 20px' }}>
              ⚠ Puedes retirar tu matrícula mientras la ventana esté abierta.
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button className="btn-ghost" onClick={() => setModal(null)}>Cancelar</button>
              <button className="btn-primary" onClick={handleEnroll} disabled={enrolling}>
                {enrolling ? 'Procesando...' : 'Confirmar Matrícula'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', background: '#1a3a6e', color: '#fff', padding: '12px 24px', borderRadius: 10, fontSize: 14, fontWeight: 500, zIndex: 100 }}>
          {toast}
        </div>
      )}
    </div>
  );
}
