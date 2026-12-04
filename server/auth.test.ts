import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import {
  ApiSessionManager,
  createAuthRouter,
  LoginAttemptLimiter,
  requireApiAuth,
} from './auth.js';

test('API sessions reject incorrect credentials and expire', () => {
  let now = 100;
  const sessions = new ApiSessionManager('operator', 'strong-password', 500, () => now);

  assert.equal(sessions.createSession('operator', 'wrong-password'), null);
  const session = sessions.createSession('operator', 'strong-password');
  assert.ok(session);
  assert.equal(sessions.getSessionExpiresAt(session.token), 600);

  now = 600;
  assert.equal(sessions.getSessionExpiresAt(session.token), null);
});

test('API sessions can be revoked', () => {
  const sessions = new ApiSessionManager('operator', 'strong-password');
  const session = sessions.createSession('operator', 'strong-password');
  assert.ok(session);

  sessions.revokeSession(session.token);
  assert.equal(sessions.getSessionExpiresAt(session.token), null);
});

test('login attempts are blocked until the rate-limit window expires', () => {
  let now = 0;
  const limiter = new LoginAttemptLimiter(2, 1000, () => now);

  assert.equal(limiter.isBlocked('client'), false);
  limiter.recordFailure('client');
  limiter.recordFailure('client');
  assert.equal(limiter.isBlocked('client'), true);

  now = 1000;
  assert.equal(limiter.isBlocked('client'), false);
});

test('API routes require a valid session and accept logout', async () => {
  const sessions = new ApiSessionManager('operator', 'strong-password');
  const app = express();
  app.use(express.json());
  app.use('/api/auth', createAuthRouter(sessions));
  app.use('/api', requireApiAuth(sessions));
  app.get('/api/private', (_req, res) => res.json({ ok: true }));

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const unauthorized = await fetch(`${baseUrl}/api/private`);
    assert.equal(unauthorized.status, 401);

    const rejectedLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'operator', password: 'wrong-password' }),
    });
    assert.equal(rejectedLogin.status, 401);

    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'operator', password: 'strong-password' }),
    });
    assert.equal(login.status, 200);
    const { token } = (await login.json()) as { token: string };

    const authorized = await fetch(`${baseUrl}/api/private`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(authorized.status, 200);

    const logout = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(logout.status, 200);

    const revoked = await fetch(`${baseUrl}/api/private`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(revoked.status, 401);
  } finally {
    server.close();
    await once(server, 'close');
  }
});
