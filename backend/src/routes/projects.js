const express = require('express');
const db = require('../db');
const { auth } = require('../middleware/auth');
const { success, fail } = require('../utils/response');
const { isTeamMember, isTeamAdminOrOwner, isProjectMember, isProjectLeader, getProject } = require('../utils/permissions');
const { logOperation } = require('../utils/operationLog');
const { notifyProjectMembers } = require('../utils/notify');

const router = express.Router();

router.use(auth);

function enrichProject(project) {
  const owner = db.prepare('SELECT username FROM user WHERE id = ?').get(project.owner_id);
  const team = db.prepare('SELECT name FROM team WHERE id = ?').get(project.team_id);
  const stats = db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'TODO' THEN 1 ELSE 0 END) AS todo,
      SUM(CASE WHEN status = 'IN_PROGRESS' THEN 1 ELSE 0 END) AS in_progress,
      SUM(CASE WHEN status = 'DONE' THEN 1 ELSE 0 END) AS done,
      SUM(CASE WHEN status = 'OVERDUE' THEN 1 ELSE 0 END) AS overdue
    FROM task WHERE project_id = ?
  `).get(project.id);
  const completionRate = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
  return {
    ...project,
    owner_name: owner?.username,
    team_name: team?.name,
    task_stats: { ...stats, completion_rate: completionRate },
  };
}

router.post('/', (req, res) => {
  const { teamId, name, description, startDate, endDate } = req.body;
  if (!teamId) return fail(res, 400, '请选择团队');
  if (!name?.trim()) return fail(res, 400, '项目名称不能为空');
  if (!isTeamAdminOrOwner(teamId, req.user.id)) {
    return fail(res, 403, '权限不足，仅团队负责人或管理员可创建项目');
  }

  const result = db.prepare(`
    INSERT INTO project (team_id, name, description, owner_id, start_date, end_date)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(teamId, name.trim(), description || null, req.user.id, startDate || null, endDate || null);

  const projectId = result.lastInsertRowid;
  db.prepare(
    "INSERT INTO project_member (project_id, user_id, role) VALUES (?, ?, 'leader')"
  ).run(projectId, req.user.id);

  logOperation(req.user.id, 'project', projectId, 'CREATE_PROJECT', name.trim());
  const project = enrichProject(db.prepare('SELECT * FROM project WHERE id = ?').get(projectId));
  return success(res, project, '项目创建成功');
});

router.get('/', (req, res) => {
  const { status } = req.query;
  let sql = `
    SELECT p.* FROM project p
    WHERE p.id IN (SELECT project_id FROM project_member WHERE user_id = ?)
  `;
  const params = [req.user.id];
  if (status) {
    sql += ' AND p.status = ?';
    params.push(status);
  }
  sql += ' ORDER BY p.created_at DESC';

  const projects = db.prepare(sql).all(...params).map(enrichProject);
  return success(res, projects);
});

router.get('/:id', (req, res) => {
  const projectId = Number(req.params.id);
  const raw = getProject(projectId);
  if (!raw) return fail(res, 404, '项目不存在');
  if (!isProjectMember(projectId, req.user.id)) return fail(res, 403, '权限不足');

  const project = enrichProject(raw);
  const members = db.prepare(`
    SELECT pm.*, u.username, u.email, u.avatar
    FROM project_member pm JOIN user u ON u.id = pm.user_id
    WHERE pm.project_id = ? ORDER BY pm.joined_at
  `).all(projectId);

  return success(res, { ...project, members });
});

router.put('/:id', (req, res) => {
  const projectId = Number(req.params.id);
  if (!isProjectLeader(projectId, req.user.id)) return fail(res, 403, '权限不足');

  const { name, description, status, startDate, endDate } = req.body;
  db.prepare(`
    UPDATE project SET
      name = COALESCE(?, name),
      description = COALESCE(?, description),
      status = COALESCE(?, status),
      start_date = COALESCE(?, start_date),
      end_date = COALESCE(?, end_date),
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name?.trim() || null,
    description ?? null,
    status || null,
    startDate ?? null,
    endDate ?? null,
    projectId
  );

  const updated = enrichProject(getProject(projectId));
  logOperation(req.user.id, 'project', projectId, 'UPDATE_PROJECT', updated.name);
  notifyProjectMembers(
    projectId,
    req.user.id,
    'PROJECT_UPDATED',
    '项目信息更新',
    `项目「${updated.name}」信息已更新`,
    'project',
    projectId
  );
  return success(res, updated, '更新成功');
});

router.delete('/:id', (req, res) => {
  const projectId = Number(req.params.id);
  if (!isProjectLeader(projectId, req.user.id)) return fail(res, 403, '权限不足');

  const project = getProject(projectId);
  db.prepare('DELETE FROM task WHERE project_id = ?').run(projectId);
  db.prepare('DELETE FROM project_member WHERE project_id = ?').run(projectId);
  db.prepare('DELETE FROM project WHERE id = ?').run(projectId);
  logOperation(req.user.id, 'project', projectId, 'DELETE_PROJECT', project?.name);
  return success(res, null, '删除成功');
});

router.post('/:id/members', (req, res) => {
  const projectId = Number(req.params.id);
  if (!isProjectLeader(projectId, req.user.id)) return fail(res, 403, '权限不足');

  const { userId, role = 'member' } = req.body;
  const project = getProject(projectId);
  if (!isTeamMember(project.team_id, userId)) {
    return fail(res, 400, '用户必须是团队成员');
  }

  const exists = db.prepare('SELECT id FROM project_member WHERE project_id = ? AND user_id = ?').get(projectId, userId);
  if (exists) return fail(res, 400, '成员已存在');

  db.prepare('INSERT INTO project_member (project_id, user_id, role) VALUES (?, ?, ?)').run(projectId, userId, role);
  logOperation(req.user.id, 'project', projectId, 'ADD_MEMBER', String(userId));
  return success(res, null, '添加成功');
});

router.delete('/:id/members/:userId', (req, res) => {
  const projectId = Number(req.params.id);
  const userId = Number(req.params.userId);
  if (!isProjectLeader(projectId, req.user.id)) return fail(res, 403, '权限不足');

  db.prepare('DELETE FROM project_member WHERE project_id = ? AND user_id = ?').run(projectId, userId);
  logOperation(req.user.id, 'project', projectId, 'REMOVE_MEMBER', String(userId));
  return success(res, null, '移除成功');
});

router.put('/:id/members/:userId/role', (req, res) => {
  const projectId = Number(req.params.id);
  const userId = Number(req.params.userId);
  if (!isProjectLeader(projectId, req.user.id)) return fail(res, 403, '权限不足');

  const { role } = req.body;
  if (!['leader', 'member'].includes(role)) return fail(res, 400, '无效角色');

  db.prepare('UPDATE project_member SET role = ? WHERE project_id = ? AND user_id = ?').run(role, projectId, userId);
  logOperation(req.user.id, 'project', projectId, 'UPDATE_MEMBER_ROLE', `${userId}:${role}`);
  return success(res, null, '角色更新成功');
});

router.post('/:id/archive', (req, res) => {
  const projectId = Number(req.params.id);
  if (!isProjectLeader(projectId, req.user.id)) return fail(res, 403, '权限不足');

  db.prepare("UPDATE project SET status = 'ARCHIVED', updated_at = datetime('now') WHERE id = ?").run(projectId);
  logOperation(req.user.id, 'project', projectId, 'ARCHIVE_PROJECT', null);
  const archived = enrichProject(getProject(projectId));
  notifyProjectMembers(projectId, req.user.id, 'PROJECT_UPDATED', '项目已归档', `项目「${archived.name}」已归档`, 'project', projectId);
  return success(res, archived, '项目已归档');
});

router.get('/:id/statistics', (req, res) => {
  const projectId = Number(req.params.id);
  if (!isProjectMember(projectId, req.user.id)) return fail(res, 403, '权限不足');

  const stats = db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'TODO' THEN 1 ELSE 0 END) AS todo,
      SUM(CASE WHEN status = 'IN_PROGRESS' THEN 1 ELSE 0 END) AS in_progress,
      SUM(CASE WHEN status = 'DONE' THEN 1 ELSE 0 END) AS done,
      SUM(CASE WHEN status = 'OVERDUE' THEN 1 ELSE 0 END) AS overdue,
      SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelled
    FROM task WHERE project_id = ?
  `).get(projectId);

  const memberStats = db.prepare(`
    SELECT u.id, u.username,
      COUNT(t.id) AS assigned,
      SUM(CASE WHEN t.status = 'DONE' THEN 1 ELSE 0 END) AS completed,
      SUM(CASE WHEN t.status = 'OVERDUE' THEN 1 ELSE 0 END) AS overdue
    FROM project_member pm
    JOIN user u ON u.id = pm.user_id
    LEFT JOIN task t ON t.assignee_id = pm.user_id AND t.project_id = ?
    WHERE pm.project_id = ?
    GROUP BY u.id, u.username
  `).all(projectId, projectId).map((m) => ({
    ...m,
    completion_rate: m.assigned > 0 ? Math.round((m.completed / m.assigned) * 100) : 0,
  }));

  const overdueTasks = db.prepare(`
    SELECT t.*, u.username AS assignee_name
    FROM task t LEFT JOIN user u ON u.id = t.assignee_id
    WHERE t.project_id = ? AND t.status = 'OVERDUE'
    ORDER BY t.due_date
  `).all(projectId);

  const completionRate = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;

  return success(res, {
    ...stats,
    completion_rate: completionRate,
    member_stats: memberStats,
    overdue_tasks: overdueTasks,
  });
});

module.exports = router;
