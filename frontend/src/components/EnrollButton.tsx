interface Props {
  groupId: number;
  windowOpen: boolean;
  slotsAvailable: number;
  enrolled: boolean;
  loading: boolean;
  onClick: () => void;
}

export function EnrollButton({ windowOpen, slotsAvailable, enrolled, loading, onClick }: Props) {
  if (enrolled) {
    return <button className="btn-ghost btn-sm" disabled style={{ color: '#12a76b' }}>✓ Matriculado</button>;
  }
  if (!windowOpen) {
    return <button className="btn-ghost btn-sm" disabled title="Ventana de matrícula cerrada">Ventana cerrada</button>;
  }
  if (slotsAvailable === 0) {
    return <button className="btn-danger btn-sm" disabled>Sin cupos</button>;
  }
  return (
    <button className="btn-primary btn-sm" onClick={onClick} disabled={loading}>
      {loading ? 'Procesando...' : 'Matricularme'}
    </button>
  );
}
