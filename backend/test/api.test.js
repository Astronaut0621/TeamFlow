const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('path');
const fs = require('fs');
const { execSync } = require('node:child_process');

const testDbPath = path.join(__dirname, '../data/test-api.db');
if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
process.env.DB_PATH = testDbPath;
process.env.SEED_FORCE = '1';
execSync('node src/seed.js', { cwd: path.join(__dirname, '..'), stdio: 'pipe' });

const app = require('../src/app');

let server;
let baseUrl;

function request(method, urlPath, body, token) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlPath, baseUrl);
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      url,
      {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => { raw += chunk; });
        res.on('end', () => {
          resolve({ status: res.statusCode, body: JSON.parse(raw || '{}') });
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

before(() => {
  server = app.listen(0);
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

describe('TeamFlow API', () => {
  it('health check', async () => {
    const res = await request('GET', '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.code, 200);
  });

  it('login with demo account', async () => {
    const res = await request('POST', '/api/auth/login', {
      account: 'zhangsan',
      password: '123456',
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.code, 200);
    assert.ok(res.body.data.token);
    assert.equal(res.body.data.userInfo.username, 'zhangsan');
  });

  it('reject invalid login', async () => {
    const res = await request('POST', '/api/auth/login', {
      account: 'zhangsan',
      password: 'wrong',
    });
    assert.equal(res.body.code, 400);
  });

  it('dashboard requires auth', async () => {
    const res = await request('GET', '/api/dashboard');
    assert.equal(res.body.code, 401);
  });

  it('admin requires admin role', async () => {
    const login = await request('POST', '/api/auth/login', {
      account: 'lisi',
      password: '123456',
    });
    const res = await request('GET', '/api/admin/stats', null, login.body.data.token);
    assert.equal(res.body.code, 403);
  });

  it('admin can access stats', async () => {
    const login = await request('POST', '/api/auth/login', {
      account: 'admin',
      password: '123456',
    });
    const res = await request('GET', '/api/admin/stats', null, login.body.data.token);
    assert.equal(res.body.code, 200);
    assert.ok(res.body.data.users >= 1);
  });
});

after(() => {
  const db = require('../src/db');
  return new Promise((resolve) => {
    server.close(() => {
      try { db.close(); } catch { /* ignore */ }
      resolve();
    });
  });
});
