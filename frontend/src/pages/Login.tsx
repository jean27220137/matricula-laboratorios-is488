import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { api } from '../api';

declare global {
  interface Window {
    turnstile?: { render: (el: string | HTMLElement, opts: object) => string; reset: (id?: string | HTMLElement) => void };
  }
}

export function Login() {
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const navigate = useNavigate();
  const login = useAuthStore(s => s.login);

  (window as typeof window & { onTurnstileToken?: (t: string) => void }).onTurnstileToken = (t: string) => {
    setTurnstileToken(t);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!turnstileToken) return;

    setLoading(true);
    try {
      const res = await api.login({ code, password, turnstileToken });
      login(res.token, res.role as 'student' | 'admin', res.name, res.studentId);
      navigate(res.role === 'admin' ? '/admin' : '/');
    } catch (err: unknown) {
      const e = err as { code?: string };
      if (e.code === 'TURNSTILE_FAILED') setError('Verificación de seguridad fallida. Intenta de nuevo.');
      else setError('Código o contraseña incorrectos.');
      setTurnstileToken('');
      window.turnstile?.reset(document.querySelector('.cf-turnstile') as HTMLElement);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #1a3a6e 0%, #0f2347 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div className="card" style={{ width: '100%', maxWidth: 420 }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>🎓</div>
          <h1 style={{ margin: 0, fontSize: 20, color: '#1a3a6e' }}>Sistema de Matrícula</h1>
          <p style={{ margin: '4px 0 0', color: '#6b7480', fontSize: 13 }}>Escuela de Ingeniería de Sistemas — UNSCH</p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label>Código Universitario</label>
            <input
              type="text"
              placeholder="20201234"
              value={code}
              onChange={e => setCode(e.target.value)}
              required autoFocus
            />
          </div>

          <div>
            <label>Contraseña</label>
            <input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
          </div>

          {/* Turnstile widget invisible */}
          <div
            className="cf-turnstile"
            data-sitekey={import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '0x4AAAAAAGkWAaAxuYFl_3-k'}
            data-callback="onTurnstileToken"
            data-appearance="always"
          />

          {!turnstileToken && (
            <p style={{ fontSize: 11, color: '#9ca3af', textAlign: 'center', margin: 0 }}>Esperando verificación de seguridad...</p>
          )}

          {error && (
            <div style={{ background: '#fee2e2', color: '#991b1b', padding: '10px 14px', borderRadius: 8, fontSize: 13 }}>
              {error}
            </div>
          )}

          <button type="submit" className="btn-primary" disabled={loading || !turnstileToken} style={{ marginTop: 4 }}>
            {loading ? 'Verificando...' : 'Iniciar Sesión'}
          </button>
        </form>
      </div>
    </div>
  );
}
