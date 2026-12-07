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
  const [withdrawModal, setWithdrawModal] = useState<number | null>(null);
  const [toast, setToast] = useState('');
  const [downloading, setDownloading] = useState(false);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 4000); };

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
    const pending = enrollments.filter(e => !e.certificateReady);
    if (pending.length === 0) return;
    const id = setInterval(() => { load(); }, 2000);
    return () => clearInterval(id);
  }, [enrollments, load]);

  const doWithdraw = async (enrollmentId: number) => {
    if (!token) return;
    setWithdrawModal(null);
    try {
      await api.withdraw(token, enrollmentId);
      await load();
      showToast('Matrícula retirada exitosamente.');
    } catch (err: unknown) {
      const e = err as { code?: string };
      if (e.code === 'WINDOW_CLOSED') showToast('La ventana de matrícula está cerrada. No puedes retirarte ahora.');
      else showToast('Error al retirar la matrícula. Intenta de nuevo.');
    }
  };

  const downloadPdf = async (url: string, filename: string) => {
    if (!token) return;
    setDownloading(true);
    try {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) { showToast('No se pudo descargar el PDF. Intenta de nuevo.'); return; }
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      showToast('Error al descargar el PDF.');
    } finally {
      setDownloading(false);
    }
  };

  const handleLogout = async () => {
    if (token) await api.logout(token).catch(() => {});
    logout();
    navigate('/login');
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f4f6fa' }}>
      <nav style={{ background: '#1a3a6e', color: '#fff', padding: '0 24px', height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 700, fontSize: 16 }}>Matrícula UNSCH — IS-488</span>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <span style={{ opacity: .8, fontSize: 14 }}>{name}</span>
          <button onClick={() => navigate('/')} className="btn-ghost btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>Cursos</button>
          <button onClick={handleLogout} className="btn-ghost btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>Salir</button>
        </div>
      </nav>

      <div style={{ maxWidth: 800, margin: '0 auto', padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h2 style={{ color: '#1a3a6e', margin: 0 }}>Mis Matrículas</h2>
          {enrollments.length > 0 && (
            <button
              className="btn-primary"
              onClick={() => downloadPdf('/api/certificate/combined', 'matriculas.pdf')}
              disabled={downloading}
            >
              {downloading ? 'Descargando...' : 'Descargar todo en un PDF'}
            </button>
          )}
        </div>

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
                  <button
                    className="btn-ghost btn-sm"
                    disabled={downloading}
                    onClick={() => downloadPdf(`/api/certificate/${e.enrollmentId}/download`, `constancia-${e.enrollmentId}.pdf`)}
                  >
                    Descargar Constancia
                  </button>
                ) : (
                  <button className="btn-ghost btn-sm" disabled style={{ color: '#6b7480' }}>
                    Generando PDF...
                  </button>
                )}
                <button className="btn-danger btn-sm" onClick={() => setWithdrawModal(e.enrollmentId)}>
                  Retirarme
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {withdrawModal !== null && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div className="card" style={{ maxWidth: 380, width: '90%' }}>
            <h3 style={{ margin: '0 0 12px', color: '#1a3a6e' }}>Retirar matrícula</h3>
            <p style={{ margin: '0 0 20px', color: '#374151', fontSize: 14 }}>
              ¿Confirmas el retiro? Solo puedes hacerlo mientras la ventana de matrícula esté abierta.
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button className="btn-ghost" onClick={() => setWithdrawModal(null)}>Cancelar</button>
              <button className="btn-danger" onClick={() => doWithdraw(withdrawModal)}>Confirmar retiro</button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', background: '#1a3a6e', color: '#fff', padding: '12px 24px', borderRadius: 10, fontSize: 14, fontWeight: 500, zIndex: 100, whiteSpace: 'nowrap' }}>
          {toast}
        </div>
      )}
    </div>
  );
}
