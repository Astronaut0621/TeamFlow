const express = require('express');
const db = require('../db');
const { auth } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/admin');
const { success, fail } = require('../utils/response');
const { getAllLogs } = require('../utils/operationLog');
const { logOperation } = require('../utils/operationLog');

const router = express.Router();

router.use(auth, requireAdmin);

router.get('/stats', (_req, res) => {
  const stats = {
    users: db.prepare('SELECT COUNT(*) AS c FROM user').get().c,
    teams: db.prepare('SELECT COUNT(*) AS c FROM team').get().c,
    projects: db.prepare('SELECT COUNT(*) AS c FROM project').get().c,
    tasks: db.prepare('SELECT COUNT(*) AS c FROM task').get().c,
    active_projects: db.prepare("SELECT COUNT(*) AS c FROM project WHERE status = 'ACTIVE'").get().c,
  };
  return success(res, stats);
});

router.get('/users', (_req, res) => {
  const users = db.prepare(`
    SELECT id, username, email, phone, avatar, status, role, created_at
    FROM user ORDER BY created_at DESC
  `).all();
  return success(res, users);
});

router.put('/users/:id/status', (req, res) => {
  const userId = Number(req.params.id);
  const { status } = req.body;
  if (![0, 1].includes(status)) return fail(res, 400, '无效状态');

  const user = db.prepare('SELECT * FROM user WHERE id = ?').get(userId);
  if (!user) return fail(res, 404, '用户不存在');
  if (user.role === 'admin' && status === 0) {
    return fail(res, 400, '不能禁用管理员账号');
  }

  db.prepare("UPDATE user SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, userId);
  logOperation(req.user.id, 'user', userId, status === 1 ? 'ENABLE_USER' : 'DISABLE_USER', user.username);
  return success(res, null, status === 1 ? '已启用' : '已禁用');
});

router.get('/teams', (_req, res) => {
  const teams = db.prepare(`
    SELECT t.*, u.username AS owner_name,
      (SELECT COUNT(*) FROM team_member tm WHERE tm.team_id = t.id) AS member_count,
      (SELECT COUNT(*) FROM project p WHERE p.team_id = t.id) AS project_count
    FROM team t JOIN user u ON u.id = t.owner_id
    ORDER BY t.created_at DESC
  `).all();
  return success(res, teams);
});

router.get('/projects', (_req, res) => {
  const projects = db.prepare(`
    SELECT p.*, u.username AS owner_name, t.name AS team_name
    FROM project p
    JOIN user u ON u.id = p.owner_id
    JOIN team t ON t.id = p.team_id
    ORDER BY p.created_at DESC
  `).all();
  return success(res, projects);
});

router.get('/logs', (req, res) => {
  const limit = Number(req.query.limit) || 100;
  return success(res, getAllLogs(limit));
});

module.exports = router;
