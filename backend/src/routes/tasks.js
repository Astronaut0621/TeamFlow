const express = require('express');
const db = require('../db');
const { auth } = require('../middleware/auth');
const { success, fail } = require('../utils/response');
const { isProjectMember, isProjectLeader, getProject, canEditTask, canModifyTaskAssignee } = require('../utils/permissions');
const { logOperation } = require('../utils/operationLog');
const { createNotification } = require('../utils/notify');

const router = express.Router();

router.use(auth);

function enrichTask(task) {
  const creator = db.prepare('SELECT username FROM user WHERE id = ?').get(task.creator_id);
  const assignee = task.assignee_id
    ? db.prepare('SELECT username FROM user WHERE id = ?').get(task.assignee_id)
    : null;
  const project = db.prepare('SELECT name FROM project WHERE id = ?').get(task.project_id);
  const commentCount = db.prepare('SELECT COUNT(*) AS c FROM comment WHERE task_id = ?').get(task.id).c;
  return {
    ...task,
    creator_name: creator?.username,
    assignee_name: assignee?.username || null,
    project_name: project?.name,
    comment_count: commentCount,
  };
}

router.post('/', (req, res) => {
  const { projectId, title, description, assigneeId, priority = 'MEDIUM', dueDate } = req.body;
  if (!projectId) return fail(res, 400, '请选择项目');
  if (!title?.trim()) return fail(res, 400, '任务标题不能为空');
  if (!isProjectMember(projectId, req.user.id)) return fail(res, 403, '权限不足');

  const project = getProject(projectId);
  if (project.status === 'ARCHIVED') return fail(res, 400, '已归档项目不能新增任务');

  const isLeader = isProjectLeader(projectId, req.user.id);
  let finalAssigneeId = assigneeId || null;

  if (finalAssigneeId && !isProjectMember(projectId, finalAssigneeId)) {
    return fail(res, 400, '负责人必须是项目成员');
  }
  if (finalAssigneeId && !isLeader && finalAssigneeId !== req.user.id) {
    return fail(res, 403, '权限不足，仅项目负责人可分配任务给他人');
  }
  if (!isLeader && finalAssigneeId && finalAssigneeId !== req.user.id) {
    finalAssigneeId = null;
  }

  const result = db.prepare(`
    INSERT INTO task (project_id, title, description, creator_id, assignee_id, priority, due_date)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(projectId, title.trim(), description || null, req.user.id, finalAssigneeId, priority, dueDate || null);

  const task = enrichTask(db.prepare('SELECT * FROM task WHERE id = ?').get(result.lastInsertRowid));

  if (finalAssigneeId && finalAssigneeId !== req.user.id) {
    createNotification(finalAssigneeId, 'TASK_ASSIGNED', '新任务分配', `你被分配了任务：${title}`, 'task', task.id);
  }
  logOperation(req.user.id, 'task', task.id, 'CREATE_TASK', title.trim());

  return success(res, task, '任务创建成功');
});

router.get('/', (req, res) => {
  const { projectId, status, assigneeId } = req.query;
  let sql = 'SELECT * FROM task WHERE 1=1';
  const params = [];

  if (projectId) {
    if (!isProjectMember(Number(projectId), req.user.id)) return fail(res, 403, '权限不足');
    sql += ' AND project_id = ?';
    params.push(projectId);
  } else {
    sql += ` AND project_id IN (SELECT project_id FROM project_member WHERE user_id = ?)`;
    params.push(req.user.id);
  }
  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (assigneeId) {
    sql += ' AND assignee_id = ?';
    params.push(assigneeId);
  }
  sql += ' ORDER BY created_at DESC';

  const tasks = db.prepare(sql).all(...params).map(enrichTask);
  return success(res, tasks);
});

router.get('/user/tasks', (req, res) => {
  const tasks = db.prepare(`
    SELECT * FROM task WHERE assignee_id = ?
    AND project_id IN (SELECT project_id FROM project_member WHERE user_id = ?)
    ORDER BY due_date ASC, created_at DESC
  `).all(req.user.id, req.user.id).map(enrichTask);
  return success(res, tasks);
});

router.get('/:id', (req, res) => {
  const task = db.prepare('SELECT * FROM task WHERE id = ?').get(Number(req.params.id));
  if (!task) return fail(res, 404, '任务不存在');
  if (!isProjectMember(task.project_id, req.user.id)) return fail(res, 403, '权限不足');
  return success(res, enrichTask(task));
});

router.put('/:id', (req, res) => {
  const taskId = Number(req.params.id);
  const task = db.prepare('SELECT * FROM task WHERE id = ?').get(taskId);
  if (!task) return fail(res, 404, '任务不存在');
  if (!canEditTask(task, req.user.id)) return fail(res, 403, '权限不足');

  const { title, description, priority, dueDate, assigneeId } = req.body;
  if (assigneeId !== undefined && !canModifyTaskAssignee(task, req.user.id)) {
    return fail(res, 403, '权限不足，仅项目负责人可修改任务负责人');
  }
  if (assigneeId && !isProjectMember(task.project_id, assigneeId)) {
    return fail(res, 400, '负责人必须是项目成员');
  }

  if (canModifyTaskAssignee(task, req.user.id) && assigneeId !== undefined) {
    db.prepare(`
      UPDATE task SET
        title = COALESCE(?, title),
        description = COALESCE(?, description),
        priority = COALESCE(?, priority),
        due_date = COALESCE(?, due_date),
        assignee_id = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      title?.trim() || null,
      description ?? null,
      priority || null,
      dueDate ?? null,
      assigneeId || null,
      taskId
    );
  } else {
    db.prepare(`
      UPDATE task SET
        title = COALESCE(?, title),
        description = COALESCE(?, description),
        priority = COALESCE(?, priority),
        due_date = COALESCE(?, due_date),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      title?.trim() || null,
      description ?? null,
      priority || null,
      dueDate ?? null,
      taskId
    );
  }

  const updated = enrichTask(db.prepare('SELECT * FROM task WHERE id = ?').get(taskId));
  logOperation(req.user.id, 'task', taskId, 'UPDATE_TASK', updated.title);
  return success(res, updated, '更新成功');
});

router.delete('/:id', (req, res) => {
  const taskId = Number(req.params.id);
  const task = db.prepare('SELECT * FROM task WHERE id = ?').get(taskId);
  if (!task) return fail(res, 404, '任务不存在');
  if (!isProjectLeader(task.project_id, req.user.id)) return fail(res, 403, '权限不足');

  logOperation(req.user.id, 'task', taskId, 'DELETE_TASK', task.title);
  db.prepare('DELETE FROM comment WHERE task_id = ?').run(taskId);
  db.prepare('DELETE FROM task WHERE id = ?').run(taskId);
  return success(res, null, '删除成功');
});

router.put('/:id/status', (req, res) => {
  const taskId = Number(req.params.id);
  const { status } = req.body;
  const validStatuses = ['TODO', 'IN_PROGRESS', 'DONE', 'OVERDUE', 'CANCELLED'];
  if (!validStatuses.includes(status)) return fail(res, 400, '无效状态');

  const task = db.prepare('SELECT * FROM task WHERE id = ?').get(taskId);
  if (!task) return fail(res, 404, '任务不存在');

  const isLeader = isProjectLeader(task.project_id, req.user.id);
  const isAssignee = task.assignee_id === req.user.id;
  if (!isLeader && !isAssignee) return fail(res, 403, '权限不足');

  const completedAt = status === 'DONE' ? new Date().toISOString() : null;
  db.prepare(`
    UPDATE task SET status = ?, completed_at = ?, updated_at = datetime('now') WHERE id = ?
  `).run(status, completedAt, taskId);

  const updated = enrichTask(db.prepare('SELECT * FROM task WHERE id = ?').get(taskId));

  if (task.assignee_id && task.assignee_id !== req.user.id) {
    createNotification(task.assignee_id, 'TASK_UPDATED', '任务状态变更', `任务「${task.title}」状态已更新为 ${status}`, 'task', taskId);
  }
  logOperation(req.user.id, 'task', taskId, 'UPDATE_STATUS', `${task.title}:${status}`);

  return success(res, updated, '状态更新成功');
});

router.put('/:id/assignee', (req, res) => {
  const taskId = Number(req.params.id);
  const { assigneeId } = req.body;
  const task = db.prepare('SELECT * FROM task WHERE id = ?').get(taskId);
  if (!task) return fail(res, 404, '任务不存在');
  if (!isProjectLeader(task.project_id, req.user.id)) return fail(res, 403, '权限不足');
  if (assigneeId && !isProjectMember(task.project_id, assigneeId)) {
    return fail(res, 400, '负责人必须是项目成员');
  }

  db.prepare("UPDATE task SET assignee_id = ?, updated_at = datetime('now') WHERE id = ?").run(assigneeId || null, taskId);

  if (assigneeId) {
    createNotification(assigneeId, 'TASK_ASSIGNED', '任务分配', `你被分配了任务：${task.title}`, 'task', taskId);
  }

  return success(res, enrichTask(db.prepare('SELECT * FROM task WHERE id = ?').get(taskId)), '分配成功');
});

// Comments
router.post('/:id/comments', (req, res) => {
  const taskId = Number(req.params.id);
  const { content } = req.body;
  if (!content?.trim()) return fail(res, 400, '评论内容不能为空');

  const task = db.prepare('SELECT * FROM task WHERE id = ?').get(taskId);
  if (!task) return fail(res, 404, '任务不存在');
  if (!isProjectMember(task.project_id, req.user.id)) return fail(res, 403, '权限不足');

  const result = db.prepare(
    'INSERT INTO comment (task_id, user_id, content) VALUES (?, ?, ?)'
  ).run(taskId, req.user.id, content.trim());

  const comment = db.prepare(`
    SELECT c.*, u.username FROM comment c JOIN user u ON u.id = c.user_id WHERE c.id = ?
  `).get(result.lastInsertRowid);

  if (task.assignee_id && task.assignee_id !== req.user.id) {
    createNotification(
      task.assignee_id,
      'TASK_COMMENTED',
      '任务新评论',
      `任务「${task.title}」有新评论`,
      'task',
      taskId
    );
  }

  return success(res, comment, '评论成功');
});

router.get('/:id/comments', (req, res) => {
  const taskId = Number(req.params.id);
  const task = db.prepare('SELECT * FROM task WHERE id = ?').get(taskId);
  if (!task) return fail(res, 404, '任务不存在');
  if (!isProjectMember(task.project_id, req.user.id)) return fail(res, 403, '权限不足');

  const comments = db.prepare(`
    SELECT c.*, u.username, u.avatar FROM comment c
    JOIN user u ON u.id = c.user_id
    WHERE c.task_id = ? ORDER BY c.created_at ASC
  `).all(taskId);

  return success(res, comments);
});

module.exports = router;
