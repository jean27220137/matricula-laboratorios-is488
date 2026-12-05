import { useState, useEffect } from 'react';

interface Props {
  targetDate: string | null;
  onExpire?: () => void;
}

export function CountdownTimer({ targetDate, onExpire }: Props) {
  const [diff, setDiff] = useState(0);

  useEffect(() => {
    if (!targetDate) return;
    const target = new Date(targetDate).getTime();

    function tick() {
      const remaining = Math.max(0, target - Date.now());
      setDiff(remaining);
      if (remaining === 0) onExpire?.();
    }

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [targetDate, onExpire]);

  if (!targetDate || diff === 0) return null;

  const h  = Math.floor(diff / 3_600_000);
  const m  = Math.floor((diff % 3_600_000) / 60_000);
  const s  = Math.floor((diff % 60_000) / 1_000);

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div style={{ textAlign: 'center', margin: '16px 0' }}>
      <p style={{ margin: '0 0 8px', color: '#6b7480', fontSize: 13 }}>Matrícula abre en:</p>
      <div style={{
        display: 'inline-flex', gap: 8, background: '#1a3a6e', color: '#fff',
        borderRadius: 12, padding: '12px 24px', fontVariantNumeric: 'tabular-nums',
      }}>
        {[['horas', pad(h)], ['min', pad(m)], ['seg', pad(s)]].map(([label, val]) => (
          <div key={label} style={{ textAlign: 'center', minWidth: 44 }}>
            <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1 }}>{val}</div>
            <div style={{ fontSize: 10, opacity: .7, marginTop: 2 }}>{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
