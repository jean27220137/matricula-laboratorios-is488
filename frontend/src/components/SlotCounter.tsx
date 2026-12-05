import { useEffect, useRef } from 'react';
import { useSlotStore } from '../stores/slotStore';
import { useAuthStore } from '../stores/authStore';

interface Props {
  groupId: number;
  initialSlots: number;
  maxSlots: number;
}

export function SlotCounter({ groupId, initialSlots, maxSlots }: Props) {
  const { setSlots, getSlots } = useSlotStore();
  const token = useAuthStore(s => s.token);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const slots = getSlots(groupId) ?? initialSlots;

  useEffect(() => {
    setSlots(groupId, initialSlots);

    function connect() {
      if (!token) return;
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${location.host}/api/ws/group/${groupId}?token=${token}`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'SUBSCRIBE', groupId }));
      };

      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data as string);
          if (msg.type === 'SLOT_UPDATE' && msg.groupId === groupId) {
            setSlots(groupId, msg.slotsAvailable as number);
          }
        } catch { /* ignore */ }
      };

      ws.onclose = () => {
        reconnectRef.current = setTimeout(connect, 2000);
      };
    }

    connect();

    return () => {
      wsRef.current?.close();
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
    };
  }, [groupId, initialSlots, token, setSlots]);

  const pct = maxSlots > 0 ? Math.round(((maxSlots - slots) / maxSlots) * 100) : 100;
  const color = slots === 0 ? '#dc2626' : slots <= 5 ? '#fa8011' : '#12a76b';

  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
        <span style={{ color: color, fontWeight: 600 }}>
          {slots === 0 ? 'Sin cupos' : `${slots} cupo${slots !== 1 ? 's' : ''} disponible${slots !== 1 ? 's' : ''}`}
        </span>
        <span style={{ color: '#6b7480' }}>{maxSlots - slots}/{maxSlots}</span>
      </div>
      <div style={{ background: '#e0e5ea', borderRadius: 4, height: 6 }}>
        <div style={{ width: `${pct}%`, background: color, height: 6, borderRadius: 4, transition: 'width .3s' }} />
      </div>
    </div>
  );
}
