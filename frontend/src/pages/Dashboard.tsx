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

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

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
      const turnstileToken = '1x0000000000000000000000000000000AA';
      await api.enroll(token, modal.group.id, turnstileToken);
      setEnrolledGroups(prev => new Set([...prev, modal.group.id]));
      setModal(null);
      showToast('¡Matriculado exitosamente!');
      await loadCourses();
    } catch (err: unknown) {
      const e = err as { code?: string };
      setModal(null);
      if (e.code === 'NO_SLOTS') showToast('Sin cupos disponibles.');
      else if (e.code === 'SCHEDULE_CONFLICT') showToast('Cruce de horario con un grupo existente.');
      else if (e.code === 'SAME_COURSE') showToast('Ya estás matriculado en este curso.');
      else showToast('Error al procesar la matrícula. Intenta de nuevo.');
    } finally {
      setEnrolling(false);
    }
  };

  const handleLogout = async () => {
    if (token) await api.logout(token).catch(() => {});
    logout();
    navigate('/login');
  };

  // Agrupar todos los grupos por laboratorio
  const allGroups: { group: Group; course: Course }[] = courses.flatMap(course =>
    course.groups.map(group => ({ group, course }))
  );

  const labMap = new Map<string, { group: Group; course: Course }[]>();
  for (const item of allGroups) {
    const lab = item.group.room;
    if (!labMap.has(lab)) labMap.set(lab, []);
    labMap.get(lab)!.push(item);
  }

  // Ordenar labs: Lab 01, Lab 02, Lab 04, Lab 05...
  const labs = Array.from(labMap.keys()).sort();

  const nextOpen = courses.flatMap(c => c.groups)
    .filter(g => !g.windowOpen && g.enrollmentOpenAt)
    .map(g => g.enrollmentOpenAt!)
    .sort()[0];

  return (
    <div style={{ minHeight: '100vh', background: '#f4f6fa' }}>
      {/* Navbar */}
      <nav style={{ background: '#1a3a6e', color: '#fff', padding: '0 24px', height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 700, fontSize: 16 }}>Matrícula UNSCH — IS-488</span>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <span style={{ opacity: .8, fontSize: 14 }}>{name}</span>
          <button onClick={() => navigate('/my-enrollments')} className="btn-ghost btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>Mis Matrículas</button>
          <button onClick={handleLogout} className="btn-ghost btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>Salir</button>
        </div>
      </nav>

      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 16px' }}>
        {nextOpen && <CountdownTimer targetDate={nextOpen} onExpire={loadCourses} />}

        {labs.map(lab => {
          const items = labMap.get(lab)!;

          // Horarios únicos en este lab, ordenados
          const slots = Array.from(
            new Set(items.map(i => `${i.group.scheduleStart}-${i.group.scheduleEnd}`))
          ).sort();

          // Qué días tienen al menos un grupo en este lab
          const activeDays = DAYS.filter(d => items.some(i => i.group.scheduleDay === d));

          // Lookup rápido: día + slot → item
          const cell = (day: string, slot: string) =>
            items.find(i => i.group.scheduleDay === day &&
              `${i.group.scheduleStart}-${i.group.scheduleEnd}` === slot);

          return (
            <div key={lab} style={{ marginBottom: 40 }}>
              <h1 style={{
                fontSize: 20, fontWeight: 700, color: '#fff',
                background: '#1a3a6e', padding: '12px 20px',
                borderRadius: '8px 8px 0 0', margin: 0
              }}>
                {lab}
              </h1>

              <div style={{ overflowX: 'auto', borderRadius: '0 0 8px 8px', boxShadow: '0 2px 8px rgba(0,0,0,.08)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff' }}>
                  <thead>
                    <tr>
                      <th style={thStyle('#1a3a6e', 90)}>Hora</th>
                      {activeDays.map(d => (
                        <th key={d} style={thStyle('#1a3a6e')}>{d}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {slots.map((slot, si) => (
                      <tr key={slot} style={{ background: si % 2 === 0 ? '#f8fafd' : '#fff' }}>
                        <td style={{ padding: '10px 12px', fontWeight: 600, fontSize: 13, color: '#1a3a6e', whiteSpace: 'nowrap', borderRight: '2px solid #e2e8f0', textAlign: 'center' }}>
                          {slot.replace('-', '\n–')}
                        </td>
                        {activeDays.map(d => {
                          const item = cell(d, slot);
                          return (
                            <td key={d} style={{ padding: 8, verticalAlign: 'top', borderRight: '1px solid #e2e8f0', minWidth: 160 }}>
                              {item ? (
                                <GroupCell
                                  group={item.group}
                                  course={item.course}
                                  enrolled={enrolledGroups.has(item.group.id)}
                                  enrolling={enrolling && modal?.group.id === item.group.id}
                                  onEnroll={() => setModal({ group: item.group, courseName: item.course.name })}
                                />
                              ) : (
                                <div style={{ height: 40 }} />
                              )}
                            </td>
                          );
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

      {/* Modal confirmación */}
      {modal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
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
              Puedes retirar tu matrícula mientras la ventana esté abierta.
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button className="btn-ghost" onClick={() => setModal(null)}>Cancelar</button>
              <button className="btn-primary" onClick={handleEnroll} disabled={enrolling}>
                {enrolling ? 'Procesando...' : 'Confirmar'}
              </button>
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

function GroupCell({ group, course, enrolled, enrolling, onEnroll }: {
  group: Group; course: Course; enrolled: boolean; enrolling: boolean; onEnroll: () => void;
}) {
  return (
    <div style={{ background: group.windowOpen ? '#eef6ff' : '#f9fafb', border: `1px solid ${group.windowOpen ? '#93c5fd' : '#e2e8f0'}`, borderRadius: 6, padding: '8px 10px' }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#1a3a6e', marginBottom: 2 }}>{course.code}</div>
      <div style={{ fontSize: 12, color: '#374151', marginBottom: 6, lineHeight: 1.3 }}>{course.name}</div>

      <SlotCounter groupId={group.id} initialSlots={group.slotsAvailable} maxSlots={group.maxSlots} />

      <div style={{ marginTop: 6 }}>
        <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, background: group.windowOpen ? '#dcfce7' : '#f3f4f6', color: group.windowOpen ? '#166534' : '#6b7280', fontWeight: 600 }}>
          {group.windowOpen ? 'ABIERTA' : 'CERRADA'}
        </span>
      </div>

      <div style={{ marginTop: 8 }}>
        <EnrollButton
          groupId={group.id}
          windowOpen={group.windowOpen}
          slotsAvailable={group.slotsAvailable}
          enrolled={enrolled}
          loading={enrolling}
          onClick={onEnroll}
        />
      </div>
    </div>
  );
}

function thStyle(bg: string, minWidth?: number): React.CSSProperties {
  return {
    background: bg, color: '#fff', padding: '10px 12px',
    textAlign: 'center', fontSize: 13, fontWeight: 600,
    whiteSpace: 'nowrap', minWidth: minWidth ?? 150,
  };
}
