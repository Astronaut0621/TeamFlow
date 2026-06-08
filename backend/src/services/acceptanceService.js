const db = require('../db');
const acceptanceRepo = require('../repositories/taskAcceptanceRepo');
const {
  getTask,
  canUpdateTaskProgress,
  canAcceptTask,
  isProjectMember,
} = require('../utils/permissions');
const { recordActivityEvent } = require('../events');

function submitForReview(taskId, userId) {
  const task = getTask(taskId);
  if (!task) throw Object.assign(new Error('任务不存在'), { statusCode: 404 });
  if (!canUpdateTaskProgress(task, userId)) {
    throw Object.assign(new Error('权限不足'), { statusCode: 403 });
  }
  if (!['IN_PROGRESS', 'REWORK'].includes(task.status)) {
    throw Object.assign(new Error('当前状态不能提交验收'), { statusCode: 422 });
  }
  if (task.priority === 'HIGH' || task.priority === 'URGENT') {
    if (!task.acceptance_criteria?.trim()) {
      throw Object.assign(new Error('高优先级任务必须填写验收标准'), { statusCode: 422 });
    }
  }

  db.prepare(`
    UPDATE task SET status = 'IN_REVIEW', updated_at = datetime('now') WHERE id = ?
  `).run(taskId);

  recordActivityEvent({
    projectId: task.project_id,
    actorId: userId,
    entityType: 'task',
    entityId: taskId,
    eventType: 'TASK_SUBMITTED_REVIEW',
    payload: { title: task.title },
  });

  return db.prepare('SELECT * FROM task WHERE id = ?').get(taskId);
}

function acceptTask(taskId, userId, comment) {
  const task = getTask(taskId);
  if (!task) throw Object.assign(new Error('任务不存在'), { statusCode: 404 });
  if (!canAcceptTask(taskId, userId)) {
    throw Object.assign(new Error('权限不足，需要验收人'), { statusCode: 403 });
  }
  if (task.status !== 'IN_REVIEW') {
    throw Object.assign(new Error('任务不在待验收状态'), { statusCode: 422 });
  }
  if (task.assignee_id === userId && !canAcceptTask(taskId, userId)) {
    throw Object.assign(new Error('不能验收自己负责的任务'), { statusCode: 403 });
  }

  const record = acceptanceRepo.create({
    taskId,
    reviewerId: userId,
    status: 'ACCEPTED',
    comment,
  });

  db.prepare(`
    UPDATE task SET status = 'DONE', completed_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `).run(taskId);

  recordActivityEvent({
    projectId: task.project_id,
    actorId: userId,
    entityType: 'task',
    entityId: taskId,
    eventType: 'TASK_ACCEPTED',
    payload: { acceptance_id: record.id },
  });

  return { task: db.prepare('SELECT * FROM task WHERE id = ?').get(taskId), acceptance: record };
}

function rejectTask(taskId, userId, comment) {
  const task = getTask(taskId);
  if (!task) throw Object.assign(new Error('任务不存在'), { statusCode: 404 });
  if (!canAcceptTask(taskId, userId)) {
    throw Object.assign(new Error('权限不足，需要验收人'), { statusCode: 403 });
  }
  if (task.status !== 'IN_REVIEW') {
    throw Object.assign(new Error('任务不在待验收状态'), { statusCode: 422 });
  }
  if (!comment?.trim()) {
    throw Object.assign(new Error('驳回必须填写原因'), { statusCode: 400 });
  }

  const record = acceptanceRepo.create({
    taskId,
    reviewerId: userId,
    status: 'REJECTED',
    comment: comment.trim(),
  });

  db.prepare(`
    UPDATE task SET status = 'REWORK', updated_at = datetime('now') WHERE id = ?
  `).run(taskId);

  recordActivityEvent({
    projectId: task.project_id,
    actorId: userId,
    entityType: 'task',
    entityId: taskId,
    eventType: 'TASK_REJECTED',
    payload: { reason: comment.trim(), acceptance_id: record.id },
  });

  return { task: db.prepare('SELECT * FROM task WHERE id = ?').get(taskId), acceptance: record };
}

function listAcceptanceHistory(taskId, userId) {
  const task = getTask(taskId);
  if (!task) throw Object.assign(new Error('任务不存在'), { statusCode: 404 });
  if (!isProjectMember(task.project_id, userId)) {
    throw Object.assign(new Error('权限不足'), { statusCode: 403 });
  }
  return acceptanceRepo.findByTask(taskId);
}

module.exports = { submitForReview, acceptTask, rejectTask, listAcceptanceHistory };
