import { describe, it, expect } from 'vitest';

// Lógica de cruce de horario extraída de enrollment.ts para prueba unitaria
function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function hasScheduleConflict(
  newDay: string, newStart: string, newEnd: string,
  existing: Array<{ schedule_day: string; schedule_start: string; schedule_end: string }>
): boolean {
  for (const ex of existing) {
    if (ex.schedule_day === newDay) {
      const ns = timeToMinutes(newStart);
      const ne = timeToMinutes(newEnd);
      const es = timeToMinutes(ex.schedule_start);
      const ee = timeToMinutes(ex.schedule_end);
      if (ns < ee && ne > es) return true;
    }
  }
  return false;
}

describe('Validación de cruce de horario', () => {
  const existingGroups = [
    { schedule_day: 'LUNES', schedule_start: '08:00', schedule_end: '10:00' },
    { schedule_day: 'MIERCOLES', schedule_start: '14:00', schedule_end: '16:00' },
  ];

  it('no detecta cruce en día diferente', () => {
    expect(hasScheduleConflict('MARTES', '08:00', '10:00', existingGroups)).toBe(false);
  });

  it('no detecta cruce en mismo día sin superposición', () => {
    // Mismo lunes pero distinto horario (10:00–12:00 no cruza con 08:00–10:00)
    expect(hasScheduleConflict('LUNES', '10:00', '12:00', existingGroups)).toBe(false);
  });

  it('detecta cruce parcial por inicio', () => {
    // 09:00–11:00 cruza con 08:00–10:00 (solapan entre 09:00–10:00)
    expect(hasScheduleConflict('LUNES', '09:00', '11:00', existingGroups)).toBe(true);
  });

  it('detecta cruce completo (contenido dentro)', () => {
    // 08:30–09:30 está dentro de 08:00–10:00
    expect(hasScheduleConflict('LUNES', '08:30', '09:30', existingGroups)).toBe(true);
  });

  it('detecta cruce parcial por fin', () => {
    // 07:00–09:00 cruza con 08:00–10:00 (solapan entre 08:00–09:00)
    expect(hasScheduleConflict('LUNES', '07:00', '09:00', existingGroups)).toBe(true);
  });

  it('detecta cruce exacto', () => {
    expect(hasScheduleConflict('LUNES', '08:00', '10:00', existingGroups)).toBe(true);
  });

  it('no detecta cruce cuando la lista está vacía', () => {
    expect(hasScheduleConflict('LUNES', '08:00', '10:00', [])).toBe(false);
  });
});
