const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('path');
const fs = require('fs');
const { execSync } = require('node:child_process');

const testDbPath = path.join(__dirname, '../data/test-task1.db');
if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
process.env.DB_PATH = testDbPath;
process.env.SEED_FORCE = '1';

execSync('node src/seed.js', { cwd: path.join(__dirname, '..'), stdio: 'pipe' });

const app = require('../src/app');

let server;
let baseUrl;
let leaderToken;
let memberToken;
let adminToken;
let normalProjectId;
let riskProjectId;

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

before(async () => {
  server = app.listen(0);
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;

  const leaderLogin = await request('POST', '/api/auth/login', { account: 'zhangsan', password: '123456' });
  leaderToken = leaderLogin.body.data.token;

  const memberLogin = await request('POST', '/api/auth/login', { account: 'lisi', password: '123456' });
  memberToken = memberLogin.body.data.token;

  const adminLogin = await request('POST', '/api/auth/login', { account: 'admin', password: '123456' });
  adminToken = adminLogin.body.data.token;

  const projects = await request('GET', '/api/projects', null, leaderToken);
  normalProjectId = projects.body.data.find((p) => p.name === 'TeamFlow 协作平台')?.id;
  riskProjectId = projects.body.data.find((p) => p.name === '高风险演示项目')?.id;
});

describe('Task 1: 认证', () => {
  it('login success returns standard format', async () => {
    const res = await request('POST', '/api/auth/login', { account: 'zhangsan', password: '123456' });
    assert.equal(res.body.code, 200);
    assert.equal(res.body.message, 'success');
    assert.ok(res.body.data.token);
  });

  it('logout success', async () => {
    const res = await request('POST', '/api/auth/logout', null, leaderToken);
    assert.equal(res.body.code, 200);
  });

  it('register new user', async () => {
    const ts = Date.now();
    const res = await request('POST', '/api/auth/register', {
      username: `user${ts}`,
      email: `user${ts}@test.com`,
      password: '123456',
      confirmPassword: '123456',
    });
    assert.equal(res.body.code, 200);
    assert.ok(res.body.data.token);
  });
});

describe('Task 1: 权限边界', () => {
  it('401 when not logged in', async () => {
    const res = await request('GET', '/api/dashboard');
    assert.equal(res.body.code, 401);
  });

  it('403 member cannot access admin', async () => {
    const res = await request('GET', '/api/admin/stats', null, memberToken);
    assert.equal(res.body.code, 403);
  });

  it('admin can access stats', async () => {
    const res = await request('GET', '/api/admin/stats', null, adminToken);
    assert.equal(res.body.code, 200);
    assert.ok(res.body.data.users >= 5);
  });

  it('404 when project not found', async () => {
    const res = await request('GET', '/api/projects/999999', null, leaderToken);
    assert.equal(res.body.code, 404);
  });

  it('403 non-member cannot view project', async () => {
    const reg = await request('POST', '/api/auth/register', {
      username: `outsider${Date.now()}`,
      email: `outsider${Date.now()}@test.com`,
      password: '123456',
      confirmPassword: '123456',
    });
    const res = await request('GET', `/api/projects/${normalProjectId}`, null, reg.body.data.token);
    assert.equal(res.body.code, 403);
  });

  it('403 member cannot delete project', async () => {
    const res = await request('DELETE', `/api/projects/${normalProjectId}`, null, memberToken);
    assert.equal(res.body.code, 403);
  });
});

describe('Task 1: 数据库与演示数据', () => {
  it('seed created multiple projects', async () => {
    const res = await request('GET', '/api/projects', null, leaderToken);
    assert.equal(res.body.code, 200);
    assert.ok(res.body.data.length >= 3);
  });

  it('tables initialized - milestones exist', async () => {
    const res = await request('GET', `/api/projects/${normalProjectId}/milestones`, null, leaderToken);
    assert.equal(res.body.code, 200);
    assert.ok(res.body.data.length >= 2);
  });

  it('events exist in demo project', async () => {
    const res = await request('GET', `/api/projects/${normalProjectId}/events`, null, leaderToken);
    assert.equal(res.body.code, 200);
    assert.ok(res.body.data.length >= 3);
  });

  it('files with versions in demo project', async () => {
    const res = await request('GET', `/api/projects/${normalProjectId}/files`, null, leaderToken);
    assert.equal(res.body.code, 200);
    assert.ok(res.body.data.length >= 1);
  });
});

describe('Task 1: 新增基础接口', () => {
  it('leader can create milestone', async () => {
    const res = await request('POST', `/api/projects/${normalProjectId}/milestones`, {
      name: '测试里程碑',
      description: '单元测试创建',
      dueDate: '2026-07-15',
    }, leaderToken);
    assert.equal(res.body.code, 200);
    assert.equal(res.body.data.name, '测试里程碑');
  });

  it('422 milestone due after project end', async () => {
    const res = await request('POST', `/api/projects/${normalProjectId}/milestones`, {
      name: '无效里程碑',
      dueDate: '2099-12-31',
    }, leaderToken);
    assert.equal(res.body.code, 422);
  });

  it('409 circular dependency rejected', async () => {
    const tasks = await request('GET', `/api/tasks?projectId=${normalProjectId}`, null, leaderToken);
    const taskList = tasks.body.data;
    const tA = taskList.find((t) => t.title === '数据库设计');
    const tB = taskList.find((t) => t.title === '后端 API 开发');
    assert.ok(tA && tB);
    const res = await request('POST', `/api/tasks/${tA.id}/dependencies`, { dependsOnId: tB.id }, leaderToken);
    assert.equal(res.body.code, 409);
  });

  it('403 file download denied for outsider', async () => {
    const files = await request('GET', `/api/projects/${normalProjectId}/files`, null, leaderToken);
    const fileId = files.body.data[0].id;
    const reg = await request('POST', '/api/auth/register', {
      username: `fileoutsider${Date.now()}`,
      email: `fileoutsider${Date.now()}@test.com`,
      password: '123456',
      confirmPassword: '123456',
    });
    const res = await request('GET', `/api/files/${fileId}/download`, null, reg.body.data.token);
    assert.equal(res.body.code, 403);
  });

  it('member can download file with permission', async () => {
    const files = await request('GET', `/api/projects/${normalProjectId}/files`, null, memberToken);
    const fileId = files.body.data[0].id;
    const res = await request('GET', `/api/files/${fileId}/download`, null, memberToken);
    assert.equal(res.body.code, 200);
    assert.ok(res.body.data.content.includes('需求规格说明书'));
  });

  it('dependency graph returns data', async () => {
    const res = await request('GET', `/api/projects/${normalProjectId}/dependency-graph`, null, leaderToken);
    assert.equal(res.body.code, 200);
    assert.ok(res.body.data.dependencies.length >= 2);
  });

  it('risk health endpoint works', async () => {
    const res = await request('GET', `/api/projects/${riskProjectId}/health`, null, leaderToken);
    assert.equal(res.body.code, 200);
    assert.ok(typeof res.body.data.score === 'number');
  });
});

describe('Task 1: API 响应格式', () => {
  it('success response shape', async () => {
    const res = await request('GET', '/api/health');
    assert.equal(res.body.code, 200);
    assert.ok('message' in res.body);
    assert.ok('data' in res.body);
  });

  it('error response shape', async () => {
    const res = await request('GET', '/api/dashboard');
    assert.equal(res.body.code, 401);
    assert.equal(res.body.data, null);
    assert.ok(res.body.message);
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
