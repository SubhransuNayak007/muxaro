import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.MUXARO_DB_PATH = ':memory:';

test('F-01: Pre-MFA session cannot overwrite active TOTP secret or bypass requireAdminMfa, and TOTP attempts are rate-limited & replay-protected', async () => {
  const { buildServer } = await import('../src/server.js');
  const { getDb } = await import('../src/db/database.js');
  const { authService } = await import('../src/services/auth.service.js');
  const { mfaService } = await import('../src/services/mfa.service.js');
  const { closeQueues } = await import('../src/lib/queues.js');
  const { closeDb, getMuxaroRedis } = await import('@muxaro/db');

  const app = await buildServer({ logLevel: 'silent' });
  await app.ready();

  try {
    const email = `admin-${crypto.randomUUID().slice(0, 8)}@muxaro.test`;
    const password = 'StrongPassword!2026';

    const reg = await authService.registerWithEmail({
      email,
      password,
      displayName: 'Test Admin',
      ipAddress: '127.0.0.1',
    });

    // Promote user to ADMIN in SQLite and enroll MFA cleanly
    const db = getDb();
    db.prepare(`UPDATE users SET role = 'ADMIN', email_verified = 1 WHERE id = ?`).run(reg.user.id);

    const enrolled = authService.setupMfa({ userId: reg.user.id });
    const firstCode = mfaService.generateCurrentTotp(enrolled.secret);
    authService.verifyMfa({
      userId: reg.user.id,
      sessionId: reg.session.id,
      code: firstCode,
      ipAddress: '127.0.0.1',
    });

    // Replay of exact same TOTP code on a new session must fail
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email, password },
    });
    assert.equal(loginRes.statusCode, 200);
    const loginBody = loginRes.json();
    assert.equal(loginBody.data.mfaRequired, true);
    const csrfToken = loginBody.data.csrfToken as string;
    const setCookies = loginRes.headers['set-cookie'] as string[];
    const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');

    // Admin route must reject unverified session
    const adminBlockedRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/users',
      headers: { cookie: cookieHeader },
    });
    assert.equal(adminBlockedRes.statusCode, 403);
    assert.equal(adminBlockedRes.json().error.code, 'ERR_ADMIN_MFA_REQUIRED');

    // Pre-MFA session MUST be blocked from overwriting enrolled TOTP via /auth/mfa/setup
    const overwriteRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/mfa/setup',
      headers: {
        cookie: cookieHeader,
        'x-muxaro-csrf': csrfToken,
      },
      payload: {},
    });
    assert.equal(overwriteRes.statusCode, 403);
    assert.equal(overwriteRes.json().error.code, 'ERR_MFA_ALREADY_ENABLED');

    // Replaying the already-accepted TOTP step must fail
    const replayRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/mfa/verify',
      headers: {
        cookie: cookieHeader,
        'x-muxaro-csrf': csrfToken,
      },
      payload: { code: firstCode },
    });
    assert.equal(replayRes.statusCode, 401);

    // Rapid bad TOTP attempts must lock out at 429
    for (let i = 0; i < 4; i++) {
      const badRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/verify',
        headers: {
          cookie: cookieHeader,
          'x-muxaro-csrf': csrfToken,
        },
        payload: { code: '000000' },
      });
      assert.ok(badRes.statusCode === 401 || badRes.statusCode === 429);
    }
    const lockedRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/mfa/verify',
      headers: {
        cookie: cookieHeader,
        'x-muxaro-csrf': csrfToken,
      },
      payload: { code: '000000' },
    });
    assert.equal(lockedRes.statusCode, 429);
  } finally {
    await app.close();
    await closeQueues();
    await closeDb();
    try { await getMuxaroRedis().quit(); } catch {}
  }
});

test('F-03: SSRF proxy rejects unauthenticated requests, private HTTP targets, and CONNECT to loopback/metadata', async () => {
  const { startSsrfSafeProxyServer, startSsrfStreamRelay } = await import('@muxaro/shared');

  const proxy = await startSsrfSafeProxyServer();
  const relay = await startSsrfStreamRelay([{ url: 'http://127.0.0.1:80/secret' }]);

  try {
    const parsedProxy = new URL(proxy.proxyUrl);
    const port = Number(parsedProxy.port);

    // 1. Relay must reject local/private upstream target on GET
    const relayRes = await fetch(relay.inputUrls[0]);
    assert.equal(relayRes.status, 403);

    // 2. Unauthenticated CONNECT must return 407
    const unauthStatus = await new Promise<string>((resolve, reject) => {
      const sock = net.connect({ host: '127.0.0.1', port }, () => {
        sock.write('CONNECT example.com:443 HTTP/1.1\r\nHost: example.com:443\r\n\r\n');
      });
      let data = '';
      sock.on('data', (chunk) => {
        data += chunk.toString('utf8');
        if (data.includes('\r\n\r\n')) {
          sock.destroy();
          resolve(data.split('\r\n')[0]);
        }
      });
      sock.on('error', reject);
    });
    assert.ok(unauthStatus.includes('407'));

    // 3. Authenticated CONNECT to loopback/metadata must return 403
    const authHeader = `Basic ${Buffer.from(`${parsedProxy.username}:${parsedProxy.password}`).toString('base64')}`;
    for (const target of ['127.0.0.1:80', '169.254.169.254:80', 'localhost:443']) {
      const connectStatus = await new Promise<string>((resolve, reject) => {
        const sock = net.connect({ host: '127.0.0.1', port }, () => {
          sock.write(
            `CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\nProxy-Authorization: ${authHeader}\r\n\r\n`
          );
        });
        let data = '';
        sock.on('data', (chunk) => {
          data += chunk.toString('utf8');
          if (data.includes('\r\n\r\n')) {
            sock.destroy();
            resolve(data.split('\r\n')[0]);
          }
        });
        sock.on('error', reject);
      });
      assert.ok(connectStatus.includes('403'), `Expected 403 for ${target}, got ${connectStatus}`);
    }

    // 4. Authenticated plain HTTP GET to loopback/metadata via proxy must return 403
    const httpProxyRes = await new Promise<number>((resolve, reject) => {
      const req = http.request(
        {
          host: '127.0.0.1',
          port,
          method: 'GET',
          path: 'http://169.254.169.254/latest/meta-data/',
          headers: {
            Host: '169.254.169.254',
            'Proxy-Authorization': authHeader,
          },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode || 0);
        }
      );
      req.on('error', reject);
      req.end();
    });
    assert.equal(httpProxyRes, 403);
  } finally {
    await proxy.close();
    await relay.close();
  }
});
