import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { Router } from 'express';

const SESSION_DURATION_MS = 12 * 60 * 60 * 1000;
const LOGIN_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function safeEqual(value: string, expected: Buffer): boolean {
  const input = Buffer.from(value);
  return input.length === expected.length && timingSafeEqual(input, expected);
}

export class ApiSessionManager {
  private readonly username: Buffer;
  private readonly password: Buffer;
  private readonly sessions = new Map<string, number>();

  constructor(
    username: string,
    password: string,
    private readonly durationMs = SESSION_DURATION_MS,
    private readonly now: () => number = Date.now
  ) {
    if (!username.trim() || !password) {
      throw new Error('API_USERNAME and API_PASSWORD must be configured.');
    }
    this.username = Buffer.from(username);
    this.password = Buffer.from(password);
  }

  createSession(username: string, password: string): { token: string; expiresAt: number } | null {
    if (!safeEqual(username, this.username) || !safeEqual(password, this.password)) return null;

    const token = randomBytes(32).toString('base64url');
    const expiresAt = this.now() + this.durationMs;
    this.sessions.set(hashToken(token), expiresAt);
    return { token, expiresAt };
  }

  getSessionExpiresAt(token: string): number | null {
    const key = hashToken(token);
    const expiresAt = this.sessions.get(key);
    if (expiresAt === undefined) return null;
    if (expiresAt <= this.now()) {
      this.sessions.delete(key);
      return null;
    }
    return expiresAt;
  }

  revokeSession(token: string): void {
    this.sessions.delete(hashToken(token));
  }
}

export class LoginAttemptLimiter {
  private readonly failures = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly maxAttempts = LOGIN_ATTEMPTS,
    private readonly windowMs = LOGIN_WINDOW_MS,
    private readonly now: () => number = Date.now
  ) {}

  isBlocked(key: string): boolean {
    const entry = this.failures.get(key);
    if (!entry) return false;
    if (entry.resetAt <= this.now()) {
      this.failures.delete(key);
      return false;
    }
    return entry.count >= this.maxAttempts;
  }

  recordFailure(key: string): void {
    const now = this.now();
    const entry = this.failures.get(key);
    if (!entry || entry.resetAt <= now) {
      this.failures.set(key, { count: 1, resetAt: now + this.windowMs });
      return;
    }
    entry.count += 1;
  }

  clear(key: string): void {
    this.failures.delete(key);
  }
}

export function getBearerToken(req: Request): string | null {
  const authorization = req.get('authorization');
  const match = authorization?.match(/^Bearer ([A-Za-z0-9_-]+)$/);
  return match?.[1] || null;
}

export function requireApiAuth(sessions: ApiSessionManager | null): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!sessions) {
      res.status(503).json({ error: 'Autentikasi API belum dikonfigurasi.' });
      return;
    }

    const token = getBearerToken(req);
    if (!token || sessions.getSessionExpiresAt(token) === null) {
      res.status(401).json({ error: 'Login diperlukan atau sesi telah berakhir.' });
      return;
    }
    next();
  };
}

export function createAuthRouter(sessions: ApiSessionManager | null): Router {
  const router = Router();
  const limiter = new LoginAttemptLimiter();

  router.post('/login', (req: Request, res: Response) => {
    if (!sessions) {
      res.status(503).json({ error: 'Autentikasi API belum dikonfigurasi.' });
      return;
    }

    const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
    if (limiter.isBlocked(clientKey)) {
      res.status(429).json({ error: 'Terlalu banyak percobaan login. Coba lagi setelah 15 menit.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const session = sessions.createSession(username, password);
    if (!session) {
      limiter.recordFailure(clientKey);
      res.status(401).json({ error: 'Username atau kata sandi salah.' });
      return;
    }

    limiter.clear(clientKey);
    res.json(session);
  });

  const requireAuth = requireApiAuth(sessions);
  router.get('/session', requireAuth, (req: Request, res: Response) => {
    const token = getBearerToken(req);
    const expiresAt = token ? sessions?.getSessionExpiresAt(token) : null;
    if (!expiresAt) {
      res.status(401).json({ error: 'Login diperlukan atau sesi telah berakhir.' });
      return;
    }
    res.json({ authenticated: true, expiresAt });
  });

  router.post('/logout', requireAuth, (req: Request, res: Response) => {
    const token = getBearerToken(req);
    if (token) sessions?.revokeSession(token);
    res.json({ success: true });
  });

  return router;
}
