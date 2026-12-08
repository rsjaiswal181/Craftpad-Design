import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { sanitizeColor } from '@craftpad/shared';

export interface AuthenticatedUser {
  sub: string;
  name: string;
  email: string;
  color: string;
  exp: number;
}

export const SESSION_COOKIE_NAME = 'craftpad_session';

export class SessionManager {
  private readonly secret: Buffer;

  constructor(secretSeed?: string) {
    this.secret = secretSeed
      ? createHmac('sha256', 'craftpad-key-derive').update(secretSeed).digest()
      : randomBytes(32);
  }

  issueToken(profile: { name: string; email?: string; color?: string }): {
    token: string;
    csrfToken: string;
    user: AuthenticatedUser;
  } {
    const user: AuthenticatedUser = {
      sub: `usr_${randomBytes(8).toString('hex')}`,
      name: profile.name.trim().slice(0, 40) || 'Designer',
      email: (profile.email || 'designer@craftpad.design').trim().slice(0, 120),
      color: sanitizeColor(profile.color, '#6366f1'),
      exp: Date.now() + 24 * 60 * 60 * 1000,
    };
    const payload = Buffer.from(JSON.stringify(user), 'utf8').toString('base64url');
    const sig = createHmac('sha256', this.secret).update(payload).digest('base64url');
    const token = `${payload}.${sig}`;
    const csrfToken = this.deriveCsrfToken(token);
    return { token, csrfToken, user };
  }

  verifyToken(token: string | undefined): AuthenticatedUser | null {
    if (!token) return null;
    const dot = token.indexOf('.');
    if (dot <= 0) return null;
    const payload = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    const expected = createHmac('sha256', this.secret).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as AuthenticatedUser;
      if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') return null;
      if (Date.now() > parsed.exp) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  deriveCsrfToken(token: string): string {
    return createHmac('sha256', this.secret).update(`csrf:${token}`).digest('base64url');
  }

  verifyCsrf(token: string, providedCsrf: string | undefined): boolean {
    if (!providedCsrf) return false;
    const expected = this.deriveCsrfToken(token);
    const a = Buffer.from(providedCsrf);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function extractAuthToken(req: {
  headers: IncomingMessage['headers'];
  url?: string;
}): { token: string | undefined; viaCookie: boolean } {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    return { token: auth.slice(7).trim(), viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], viaCookie: true };
  }
  return { token: undefined, viaCookie: false };
}

export function isAllowedOrigin(
  origin: string | undefined,
  serverPort: number,
  extraOrigins: string[] = [],
): boolean {
  if (!origin) return true; // Non-browser / direct curl / native requests have no Origin header
  if (extraOrigins.includes(origin)) return true;
  try {
    const parsed = new URL(origin);
    const isLocalHost = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
    if (!isLocalHost || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) {
      return false;
    }
    const port = parsed.port ? Number(parsed.port) : parsed.protocol === 'https:' ? 443 : 80;
    return port === serverPort || port === 5173 || port === 4310;
  } catch {
    return false;
  }
}
