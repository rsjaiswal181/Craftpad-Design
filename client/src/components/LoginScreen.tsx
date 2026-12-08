import { useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { apiFetch, setCsrfToken } from '../api.js';

export interface UserSession {
  name: string;
  email: string;
  color: string;
}

interface LoginScreenProps {
  initialSession: UserSession | null;
  onLogin: (session: UserSession) => void;
}

const PROFILE_COLORS = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#06b6d4', '#8b5cf6'];

export function LoginScreen({ initialSession, onLogin }: LoginScreenProps) {
  const [name, setName] = useState(initialSession?.name ?? '');
  const [email, setEmail] = useState(initialSession?.email ?? '');
  const [color, setColor] = useState(initialSession?.color ?? PROFILE_COLORS[0]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const performLogin = async (profile: UserSession) => {
    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error || 'Authentication failed');
        return;
      }
      const data = (await res.json()) as { user: UserSession; csrfToken: string };
      setCsrfToken(data.csrfToken);
      onLogin(data.user);
    } catch {
      setError('Unable to reach craftPadDesign authentication server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Please enter your display name to join collaborative sessions.');
      return;
    }
    await performLogin({
      name: trimmedName,
      email: email.trim() || `${trimmedName.toLowerCase().replace(/\s+/g, '.')}@craftpad.design`,
      color,
    });
  };

  return (
    <main
      style={{
        flex: 1,
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        background: 'var(--bg-app)',
        overflowY: 'auto',
      }}
    >
      <section
        aria-labelledby="login-heading"
        style={{
          inlineSize: '100%',
          maxInlineSize: 920,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          background: 'var(--bg-panel)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 18,
          overflow: 'hidden',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.35)',
        }}
      >
        <div
          style={{
            position: 'relative',
            minBlockSize: 320,
            background: '#f8fafc',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <img
            src="/brand/banner.jpg"
            alt="craftPadDesign — Design. Create. Collaborate."
            style={{
              inlineSize: '100%',
              blockSize: '100%',
              objectFit: 'cover',
              display: 'block',
            }}
          />
        </div>

        <div style={{ padding: 32, display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <img
              src="/brand/logo-horizontal.png"
              alt="craftPadDesign"
              style={{
                inlineSize: 220,
                blockSize: 'auto',
                objectFit: 'contain',
                background: '#ffffff',
                borderRadius: 10,
                padding: '6px 10px',
              }}
            />
            <h1 id="login-heading" style={{ margin: '6px 0 0', fontSize: 20, fontWeight: 800 }}>
              Welcome to craftPadDesign
            </h1>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Sign in with your studio profile to create UI/UX layouts, reusable components,
              interactive prototypes, and collaborate live with your team.
            </p>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label className="field-label" htmlFor="login-name">
              Display Name
              <input
                id="login-name"
                className="field-input"
                autoComplete="name"
                placeholder="e.g. Alex Rivera"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError('');
                }}
                required
              />
            </label>

            <label className="field-label" htmlFor="login-email">
              Workspace Email (optional)
              <input
                id="login-email"
                type="email"
                className="field-input"
                autoComplete="email"
                placeholder="alex@studio.dev"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>

            <div className="field-label">
              <span>Collaborator Cursor Color</span>
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                {PROFILE_COLORS.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    aria-label={`Select cursor color ${swatch}`}
                    aria-pressed={color === swatch}
                    onClick={() => setColor(swatch)}
                    style={{
                      inlineSize: 26,
                      blockSize: 26,
                      borderRadius: '50%',
                      background: swatch,
                      border: color === swatch ? '3px solid var(--text-primary)' : '2px solid transparent',
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
            </div>

            {error && (
              <p role="alert" style={{ margin: 0, fontSize: 12, color: 'var(--danger)' }}>
                {error}
              </p>
            )}

            <button type="submit" disabled={submitting} className="primary-btn" style={{ blockSize: 40, fontSize: 13 }}>
              <span>{submitting ? 'Signing In…' : 'Enter Design Studio'}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={submitting}
              className="secondary-btn"
              style={{ blockSize: 36 }}
              onClick={() =>
                performLogin({
                  name: `Guest ${Math.floor(10 + Math.random() * 89)}`,
                  email: 'guest@craftpad.design',
                  color,
                })
              }
            >
              <Sparkles size={14} aria-hidden="true" />
              <span>Continue as Guest Designer</span>
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
