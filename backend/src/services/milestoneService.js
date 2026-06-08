const milestoneRepo = require('../repositories/milestoneRepo');
const { getProject, canCreateMilestone } = require('../utils/permissions');
const { recordActivityEvent } = require('../events');

function enrichMilestone(milestone) {
  const stats = milestoneRepo.getTaskStats(milestone.id);
  const total = stats?.total || 0;
  const completed = stats?.completed || 0;
  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
  const isOverdue = milestone.due_date
    && milestone.status !== 'COMPLETED'
    && new Date(milestone.due_date) < new Date();
  return {
    ...milestone,
    task_stats: { total, completed, completion_rate: completionRate },
    is_overdue: isOverdue,
  };
}

function listByProject(projectId) {
  return milestoneRepo.findByProject(projectId).map(enrichMilestone);
}

function createMilestone(projectId, userId, data) {
  const project = getProject(projectId);
  if (!project) throw Object.assign(new Error('项目不存在'), { statusCode: 404 });
  if (project.status === 'ARCHIVED') throw Object.assign(new Error('已归档项目不能新增里程碑'), { statusCode: 422 });
  if (!canCreateMilestone(projectId, userId)) throw Object.assign(new Error('权限不足'), { statusCode: 403 });
  if (!data.name?.trim()) throw Object.assign(new Error('里程碑名称不能为空'), { statusCode: 400 });
  if (data.dueDate && project.end_date && data.dueDate > project.end_date) {
    throw Object.assign(new Error('里程碑截止时间不能晚于项目截止时间'), { statusCode: 422 });
  }

  const milestone = milestoneRepo.create({
    projectId,
    name: data.name.trim(),
    description: data.description,
    dueDate: data.dueDate,
  });

  recordActivityEvent({
    projectId,
    actorId: userId,
    entityType: 'milestone',
    entityId: milestone.id,
    eventType: 'MILESTONE_CREATED',
    payload: { name: milestone.name },
  });

  return enrichMilestone(milestone);
}

function updateMilestone(milestoneId, userId, data) {
  const milestone = milestoneRepo.findById(milestoneId);
  if (!milestone) throw Object.assign(new Error('里程碑不存在'), { statusCode: 404 });
  if (!canCreateMilestone(milestone.project_id, userId)) {
    throw Object.assign(new Error('权限不足'), { statusCode: 403 });
  }

  const project = getProject(milestone.project_id);
  if (data.dueDate && project?.end_date && data.dueDate > project.end_date) {
    throw Object.assign(new Error('里程碑截止时间不能晚于项目截止时间'), { statusCode: 422 });
  }

  const updated = milestoneRepo.update(milestoneId, data);
  recordActivityEvent({
    projectId: milestone.project_id,
    actorId: userId,
    entityType: 'milestone',
    entityId: milestoneId,
    eventType: 'MILESTONE_UPDATED',
    payload: data,
  });
  return enrichMilestone(updated);
}

function deleteMilestone(milestoneId, userId) {
  const milestone = milestoneRepo.findById(milestoneId);
  if (!milestone) throw Object.assign(new Error('里程碑不存在'), { statusCode: 404 });
  if (!canCreateMilestone(milestone.project_id, userId)) {
    throw Object.assign(new Error('权限不足'), { statusCode: 403 });
  }
  milestoneRepo.softDelete(milestoneId);
  recordActivityEvent({
    projectId: milestone.project_id,
    actorId: userId,
    entityType: 'milestone',
    entityId: milestoneId,
    eventType: 'MILESTONE_DELETED',
    payload: { name: milestone.name },
  });
}

module.exports = { listByProject, createMilestone, updateMilestone, deleteMilestone, enrichMilestone };
