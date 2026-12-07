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
interface Course { id: number; code: string; name: string; semester: string; groups: Group[]; }
interface EnrollModal { group: Group; courseName: string }

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const HOURS = Array.from({ length: 13 }, (_, i) => `${String(i + 7).padStart(2, '0')}:00`);

function hourNum(t: string) { return parseInt(t.split(':')[0], 10); }
function duration(g: Group) { return hourNum(g.scheduleEnd) - hourNum(g.scheduleStart); }

export function Dashboard() {
  const { token, name, logout } = useAuthStore();
  const navigate = useNavigate();
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrolledGroups, setEnrolledGroups] = useState<Set<number>>(new Set());
  const [modal, setModal] = useState<EnrollModal | null>(null);
  const [enrolling, setEnrolling] = useState(false);
  const [toast, setToast] = useState('');
  const [enrollTurnstileToken, setEnrollTurnstileToken] = useState('');

  (window as typeof window & { onEnrollTurnstileToken?: (t: string) => void }).onEnrollTurnstileToken = (t: string) => {
    setEnrollTurnstileToken(t);
  };

  const loadCourses = useCallback(async () => {
    if (!token) return;
    try { setCourses(await api.getCourses(token) as Course[]); } catch { /* ignore */ }
  }, [token]);

  useEffect(() => {
    loadCourses();
    const id = setInterval(loadCourses, 30_000);
    return () => clearInterval(id);
  }, [loadCourses]);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 4000); };

  const handleEnroll = async () => {
    if (!modal || !token) return;
    setEnrolling(true);
    try {
      await api.enroll(token, modal.group.id, enrollTurnstileToken);
      setEnrolledGroups(prev => new Set([...prev, modal.group.id]));
      setModal(null);
      setEnrollTurnstileToken('');
      showToast('¡Matriculado exitosamente!');
      await loadCourses();
    } catch (err: unknown) {
      const e = err as { code?: string };
      setModal(null);
      if (e.code === 'NO_SLOTS') showToast('Sin cupos disponibles.');
      else if (e.code === 'SCHEDULE_CONFLICT') showToast('Cruce de horario con un grupo existente.');
      else if (e.code === 'SAME_COURSE') showToast('Ya estás matriculado en este curso.');
      else showToast('Error al procesar la matrícula.');
    } finally { setEnrolling(false); }
  };

  const handleLogout = async () => {
    if (token) await api.logout(token).catch(() => {});
    logout(); navigate('/login');
  };

  // Agrupar por laboratorio
  const allItems = courses.flatMap(course => course.groups.map(group => ({ group, course })));
  const labMap = new Map<string, typeof allItems>();
  for (const item of allItems) {
    const lab = item.group.room;
    if (!labMap.has(lab)) labMap.set(lab, []);
    labMap.get(lab)!.push(item);
  }
  const labs = Array.from(labMap.keys()).sort();

  const nextOpen = courses.flatMap(c => c.groups)
    .filter(g => !g.windowOpen && g.enrollmentOpenAt)
    .map(g => g.enrollmentOpenAt!).sort()[0];

  return (
    <div style={{ minHeight: '100vh', background: '#f4f6fa' }}>
      <nav style={{ background: '#1a3a6e', color: '#fff', padding: '0 24px', height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 700, fontSize: 16 }}>Matrícula UNSCH — IS-488</span>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <span style={{ opacity: .8, fontSize: 14 }}>{name}</span>
          <button onClick={() => navigate('/my-enrollments')} className="btn-ghost btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>Mis Matrículas</button>
          <button onClick={handleLogout} className="btn-ghost btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>Salir</button>
        </div>
      </nav>

      <div style={{ maxWidth: 1300, margin: '0 auto', padding: '24px 16px' }}>
        {nextOpen && <CountdownTimer targetDate={nextOpen} onExpire={loadCourses} />}

        {labs.map(lab => {
          const items = labMap.get(lab)!;

          // Celdas consumidas por rowSpan
          const consumed = new Set<string>();
          for (const { group } of items) {
            const startH = hourNum(group.scheduleStart);
            const dur = duration(group);
            for (let i = 1; i < dur; i++) {
              consumed.add(`${group.scheduleDay}-${String(startH + i).padStart(2, '0')}:00`);
            }
          }

          // Lookup rápido: "Día-HH:00" → item
          const cellMap = new Map<string, { group: Group; course: Course }>();
          for (const item of items) {
            cellMap.set(`${item.group.scheduleDay}-${item.group.scheduleStart}`, item);
          }

          return (
            <div key={lab} style={{ marginBottom: 40 }}>
              <h1 style={{ fontSize: 20, fontWeight: 700, color: '#fff', background: '#1a3a6e', padding: '12px 20px', borderRadius: '8px 8px 0 0', margin: 0 }}>
                {lab}
              </h1>
              <div style={{ overflowX: 'auto', borderRadius: '0 0 8px 8px', boxShadow: '0 2px 8px rgba(0,0,0,.08)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff', tableLayout: 'fixed' }}>
                  <colgroup>
                    <col style={{ width: 80 }} />
                    {DAYS.map(d => <col key={d} />)}
                  </colgroup>
                  <thead>
                    <tr>
                      <th style={thS}>Hora</th>
                      {DAYS.map(d => <th key={d} style={thS}>{d}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {HOURS.map((hour, hi) => (
                      <tr key={hour} style={{ background: hi % 2 === 0 ? '#f8fafd' : '#fff' }}>
                        <td style={{ padding: '6px 8px', fontSize: 12, fontWeight: 600, color: '#1a3a6e', textAlign: 'center', borderRight: '2px solid #e2e8f0', whiteSpace: 'nowrap' }}>
                          {hour}
                        </td>
                        {DAYS.map(day => {
                          const key = `${day}-${hour}`;
                          if (consumed.has(key)) return null;
                          const item = cellMap.get(key);
                          if (item) {
                            const span = duration(item.group);
                            return (
                              <td key={day} rowSpan={span} style={{ padding: 6, verticalAlign: 'top', borderRight: '1px solid #e2e8f0', borderBottom: '1px solid #e2e8f0' }}>
                                <div style={{ background: item.group.windowOpen ? '#eef6ff' : '#f9fafb', border: `1px solid ${item.group.windowOpen ? '#93c5fd' : '#e2e8f0'}`, borderRadius: 6, padding: '8px 10px', height: '100%' }}>
                                  <div style={{ fontSize: 11, fontWeight: 700, color: '#1a3a6e' }}>{item.course.code}</div>
                                  <div style={{ fontSize: 11, fontWeight: 600, color: '#374151', lineHeight: 1.3, marginBottom: 2 }}>{item.course.name}</div>
                                  <div style={{ fontSize: 11, color: '#6b7480', marginBottom: 4 }}>
                                    {item.group.scheduleStart}–{item.group.scheduleEnd}
                                  </div>
                                  <SlotCounter groupId={item.group.id} initialSlots={item.group.slotsAvailable} maxSlots={item.group.maxSlots} />
                                  <div style={{ margin: '4px 0' }}>
                                    <span style={{ fontSize: 10, padding: '2px 5px', borderRadius: 4, background: item.group.windowOpen ? '#dcfce7' : '#f3f4f6', color: item.group.windowOpen ? '#166534' : '#6b7280', fontWeight: 600 }}>
                                      {item.group.windowOpen ? 'ABIERTA' : 'CERRADA'}
                                    </span>
                                  </div>
                                  <EnrollButton
                                    groupId={item.group.id}
                                    windowOpen={item.group.windowOpen}
                                    slotsAvailable={item.group.slotsAvailable}
                                    enrolled={enrolledGroups.has(item.group.id)}
                                    loading={enrolling && modal?.group.id === item.group.id}
                                    onClick={() => setModal({ group: item.group, courseName: item.course.name })}
                                  />
                                </div>
                              </td>
                            );
                          }
                          return <td key={day} style={{ borderRight: '1px solid #e2e8f0', borderBottom: '1px solid #e2e8f0' }} />;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>

      {modal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div className="card" style={{ maxWidth: 420, width: '90%' }}>
            <h3 style={{ margin: '0 0 16px', color: '#1a3a6e' }}>Confirmar Matrícula</h3>
            <table style={{ width: '100%', fontSize: 14, borderCollapse: 'collapse' }}>
              {[
                ['Curso', modal.courseName],
                ['Horario', `${modal.group.scheduleDay} ${modal.group.scheduleStart}–${modal.group.scheduleEnd}`],
                ['Aula', modal.group.room],
                ['Cupos', `${modal.group.slotsAvailable} disponibles`],
              ].map(([k, v]) => (
                <tr key={k}><td style={{ padding: '6px 0', color: '#6b7480', width: 80 }}>{k}</td><td style={{ padding: '6px 0', fontWeight: 500 }}>{v}</td></tr>
              ))}
            </table>
            <p style={{ fontSize: 12, color: '#6b7480', margin: '12px 0 8px' }}>Puedes retirar tu matrícula mientras la ventana esté abierta.</p>
            <div
              className="cf-turnstile"
              data-sitekey={import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '0x4AAAAAAGkWAaAxuYFl_3-k'}
              data-callback="onEnrollTurnstileToken"
              data-appearance="interaction-only"
              style={{ marginBottom: 12 }}
            />
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button className="btn-ghost" onClick={() => { setModal(null); setEnrollTurnstileToken(''); }}>Cancelar</button>
              <button className="btn-primary" onClick={handleEnroll} disabled={enrolling || !enrollTurnstileToken}>{enrolling ? 'Procesando...' : 'Confirmar'}</button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', background: '#1a3a6e', color: '#fff', padding: '12px 24px', borderRadius: 10, fontSize: 14, fontWeight: 500, zIndex: 100 }}>
          {toast}
        </div>
      )}
    </div>
  );
}

const thS: React.CSSProperties = {
  background: '#1a3a6e', color: '#fff', padding: '10px 8px',
  textAlign: 'center', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap',
};
