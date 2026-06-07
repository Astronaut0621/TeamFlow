const express = require('express');
const db = require('../db');
const { auth } = require('../middleware/auth');
const { success, fail } = require('../utils/response');
const { isTeamMember, isTeamOwner } = require('../utils/permissions');

const router = express.Router();

router.use(auth);

router.post('/', (req, res) => {
  const { name, description } = req.body;
  if (!name?.trim()) return fail(res, 400, '团队名称不能为空');

  const result = db.prepare(
    'INSERT INTO team (name, description, owner_id) VALUES (?, ?, ?)'
  ).run(name.trim(), description || null, req.user.id);

  const teamId = result.lastInsertRowid;
  db.prepare(
    "INSERT INTO team_member (team_id, user_id, role) VALUES (?, ?, 'owner')"
  ).run(teamId, req.user.id);

  const team = db.prepare('SELECT * FROM team WHERE id = ?').get(teamId);
  return success(res, team, '团队创建成功');
});

router.get('/', (req, res) => {
  const teams = db.prepare(`
    SELECT t.*, u.username AS owner_name,
      (SELECT COUNT(*) FROM team_member tm WHERE tm.team_id = t.id) AS member_count
    FROM team t
    JOIN user u ON u.id = t.owner_id
    WHERE t.id IN (SELECT team_id FROM team_member WHERE user_id = ?)
    ORDER BY t.created_at DESC
  `).all(req.user.id);
  return success(res, teams);
});

router.get('/:id', (req, res) => {
  const teamId = Number(req.params.id);
  if (!isTeamMember(teamId, req.user.id)) return fail(res, 403, '权限不足');

  const team = db.prepare(`
    SELECT t.*, u.username AS owner_name FROM team t
    JOIN user u ON u.id = t.owner_id WHERE t.id = ?
  `).get(teamId);

  const members = db.prepare(`
    SELECT tm.*, u.username, u.email, u.avatar
    FROM team_member tm JOIN user u ON u.id = tm.user_id
    WHERE tm.team_id = ? ORDER BY tm.joined_at
  `).all(teamId);

  return success(res, { ...team, members });
});

router.put('/:id', (req, res) => {
  const teamId = Number(req.params.id);
  if (!isTeamOwner(teamId, req.user.id)) return fail(res, 403, '只有团队创建者可修改');

  const { name, description } = req.body;
  db.prepare(
    "UPDATE team SET name = COALESCE(?, name), description = COALESCE(?, description), updated_at = datetime('now') WHERE id = ?"
  ).run(name?.trim() || null, description ?? null, teamId);

  const team = db.prepare('SELECT * FROM team WHERE id = ?').get(teamId);
  return success(res, team, '更新成功');
});

router.delete('/:id', (req, res) => {
  const teamId = Number(req.params.id);
  if (!isTeamOwner(teamId, req.user.id)) return fail(res, 403, '只有团队创建者可删除');

  const projectCount = db.prepare('SELECT COUNT(*) AS c FROM project WHERE team_id = ?').get(teamId).c;
  if (projectCount > 0) {
    return fail(res, 400, '团队下存在项目，请先删除或归档所有项目');
  }

  db.prepare('DELETE FROM team_member WHERE team_id = ?').run(teamId);
  db.prepare('DELETE FROM team WHERE id = ?').run(teamId);
  return success(res, null, '删除成功');
});

router.post('/:id/members', (req, res) => {
  const teamId = Number(req.params.id);
  if (!isTeamOwner(teamId, req.user.id)) return fail(res, 403, '权限不足');

  const { userId, role = 'member' } = req.body;
  const user = db.prepare('SELECT id FROM user WHERE id = ?').get(userId);
  if (!user) return fail(res, 404, '用户不存在');

  const exists = db.prepare('SELECT id FROM team_member WHERE team_id = ? AND user_id = ?').get(teamId, userId);
  if (exists) return fail(res, 400, '成员已存在');

  db.prepare('INSERT INTO team_member (team_id, user_id, role) VALUES (?, ?, ?)').run(teamId, userId, role);
  return success(res, null, '添加成功');
});

router.delete('/:id/members/:userId', (req, res) => {
  const teamId = Number(req.params.id);
  const userId = Number(req.params.userId);
  if (!isTeamOwner(teamId, req.user.id)) return fail(res, 403, '权限不足');
  if (userId === req.user.id) return fail(res, 400, '不能移除自己');

  db.prepare('DELETE FROM team_member WHERE team_id = ? AND user_id = ?').run(teamId, userId);
  return success(res, null, '移除成功');
});

router.put('/:id/members/:userId/role', (req, res) => {
  const teamId = Number(req.params.id);
  const userId = Number(req.params.userId);
  if (!isTeamOwner(teamId, req.user.id)) return fail(res, 403, '权限不足');

  const { role } = req.body;
  db.prepare('UPDATE team_member SET role = ? WHERE team_id = ? AND user_id = ?').run(role, teamId, userId);
  return success(res, null, '角色更新成功');
});

module.exports = router;
