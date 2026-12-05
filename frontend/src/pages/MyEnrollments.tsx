import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { api } from '../api';

interface EnrollmentItem {
  enrollmentId: number;
  group: {
    id: number; name: string; courseCode: string; courseName: string;
    scheduleDay: string; scheduleStart: string; scheduleEnd: string; room: string;
  };
  enrolledAt: string;
  status: string;
  certificateReady: boolean;
}

export function MyEnrollments() {
  const { token, name, logout } = useAuthStore();
  const navigate = useNavigate();
  const [enrollments, setEnrollments] = useState<EnrollmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [polling, setPolling] = useState<Set<number>>(new Set());

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const data = await api.getMyEnrollments(token) as EnrollmentItem[];
      setEnrollments(data);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  // Polling para PDFs en generación
  useEffect(() => {
    const pending = enrollments.filter(e => !e.certificateReady).map(e => e.enrollmentId);
    if (pending.length === 0) return;

    setPolling(new Set(pending));
    const id = setInterval(async () => {
      await load();
    }, 2000);

    return () => clearInterval(id);
  }, [enrollments, load]);

  const handleWithdraw = async (enrollmentId: number) => {
    if (!token || !confirm('¿Confirmas el retiro de esta matrícula?')) return;
    try {
      await api.withdraw(token, enrollmentId);
      await load();
    } catch (err: unknown) {
      const e = err as { code?: string };
      alert(e.code === 'WINDOW_CLOSED' ? 'La ventana de matrícula está cerrada.' : 'Error al retirar la matrícula.');
    }
  };

  const handleDownload = (enrollmentId: number) => {
    if (!token) return;
    window.open(`/api/certificate/${enrollmentId}/download?_token=${token}`, '_blank');
  };

  const handleLogout = async () => {
    if (token) await api.logout(token).catch(() => {});
    logout();
    navigate('/login');
  };

  return (
    <div style={{ minHeight: '100vh' }}>
      <nav style={{ background: '#1a3a6e', color: '#fff', padding: '0 24px', height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 700 }}>🎓 Matrícula UNSCH</span>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <span style={{ opacity: .8, fontSize: 14 }}>{name}</span>
          <button onClick={() => navigate('/')} className="btn-ghost btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>Cursos</button>
          <button onClick={handleLogout} className="btn-ghost btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>Salir</button>
        </div>
      </nav>

      <div style={{ maxWidth: 800, margin: '0 auto', padding: 24 }}>
        <h2 style={{ color: '#1a3a6e', marginBottom: 20 }}>Mis Matrículas</h2>

        {loading && <p style={{ color: '#6b7480' }}>Cargando...</p>}

        {!loading && enrollments.length === 0 && (
          <div className="card" style={{ textAlign: 'center', color: '#6b7480', padding: 40 }}>
            No tienes matrículas activas.
            <br />
            <button className="btn-primary" style={{ marginTop: 16 }} onClick={() => navigate('/')}>Ver Cursos</button>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {enrollments.map(e => (
            <div key={e.enrollmentId} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <span className="badge badge-blue" style={{ marginBottom: 6 }}>{e.group.courseCode}</span>
                  <h3 style={{ margin: 0, fontSize: 15 }}>{e.group.courseName}</h3>
                  <p style={{ margin: '4px 0 0', color: '#6b7480', fontSize: 13 }}>
                    {e.group.name} · {e.group.scheduleDay} {e.group.scheduleStart}–{e.group.scheduleEnd} · {e.group.room}
                  </p>
                  <p style={{ margin: '4px 0 0', color: '#6b7480', fontSize: 12 }}>
                    Matriculado el {new Date(e.enrolledAt).toLocaleString('es-PE')}
                  </p>
                </div>
                <span className="badge badge-green">● Activo</span>
              </div>

              <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                {e.certificateReady ? (
                  <button className="btn-ghost btn-sm" onClick={() => handleDownload(e.enrollmentId)}>
                    ⬇ Descargar Constancia
                  </button>
                ) : (
                  <button className="btn-ghost btn-sm" disabled style={{ color: '#6b7480' }}>
                    {polling.has(e.enrollmentId) ? '⏳ Generando PDF...' : '⬇ PDF no disponible'}
                  </button>
                )}
                <button className="btn-danger btn-sm" onClick={() => handleWithdraw(e.enrollmentId)}>
                  Retirarme
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
