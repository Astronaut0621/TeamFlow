const db = require('../db');

const ROLES = {
  SYSTEM_ADMIN: 'admin',
  TEAM_OWNER: 'owner',
  TEAM_ADMIN: 'admin',
  PROJECT_LEADER: 'leader',
  PROJECT_MEMBER: 'member',
  PROJECT_OBSERVER: 'observer',
  PROJECT_REVIEWER: 'reviewer',
};

function isSystemAdmin(userIdOrUser) {
  const user = typeof userIdOrUser === 'object'
    ? userIdOrUser
    : db.prepare('SELECT role FROM user WHERE id = ?').get(userIdOrUser);
  return user?.role === ROLES.SYSTEM_ADMIN;
}

function isTeamMember(teamId, userId) {
  return !!db.prepare('SELECT id FROM team_member WHERE team_id = ? AND user_id = ?').get(teamId, userId);
}

function isTeamOwner(teamId, userId) {
  const team = db.prepare('SELECT owner_id FROM team WHERE id = ?').get(teamId);
  return team?.owner_id === userId;
}

function isTeamAdminOrOwner(teamId, userId) {
  if (isTeamOwner(teamId, userId)) return true;
  const member = db.prepare(
    'SELECT role FROM team_member WHERE team_id = ? AND user_id = ?'
  ).get(teamId, userId);
  return member?.role === 'admin' || member?.role === 'owner';
}

function getProjectMemberRole(projectId, userId) {
  const pm = db.prepare(
    'SELECT role FROM project_member WHERE project_id = ? AND user_id = ?'
  ).get(projectId, userId);
  if (pm) return pm.role;
  const project = db.prepare('SELECT owner_id FROM project WHERE id = ?').get(projectId);
  if (project?.owner_id === userId) return 'leader';
  return null;
}

function isProjectMember(projectId, userId) {
  return getProjectMemberRole(projectId, userId) !== null;
}

function isProjectLeader(projectId, userId) {
  const role = getProjectMemberRole(projectId, userId);
  return role === 'leader';
}

function isProjectObserver(projectId, userId) {
  return getProjectMemberRole(projectId, userId) === 'observer';
}

function isProjectReviewer(projectId, userId) {
  const role = getProjectMemberRole(projectId, userId);
  return role === 'reviewer' || role === 'leader';
}

function canViewProject(projectId, userId) {
  return isProjectMember(projectId, userId) || isSystemAdmin(userId);
}

function canDeleteProject(projectId, userId) {
  return isProjectLeader(projectId, userId);
}

function getProject(projectId) {
  return db.prepare('SELECT * FROM project WHERE id = ?').get(projectId);
}

function getTask(taskId) {
  return db.prepare('SELECT * FROM task WHERE id = ?').get(taskId);
}

function isTaskAssignee(taskId, userId) {
  const task = getTask(taskId);
  return task?.assignee_id === userId;
}

function isTaskReviewer(taskId, userId) {
  const task = getTask(taskId);
  if (!task) return false;
  if (task.reviewer_id === userId) return true;
  return isProjectLeader(task.project_id, userId);
}

function canModifyTaskAssignee(task, userId) {
  return isProjectLeader(task.project_id, userId);
}

function canUpdateTaskProgress(task, userId) {
  if (isProjectLeader(task.project_id, userId)) return true;
  return task.assignee_id === userId;
}

function canEditTask(task, userId) {
  if (isProjectLeader(task.project_id, userId)) return true;
  if (isProjectObserver(task.project_id, userId)) return false;
  return task.assignee_id === userId;
}

function canCreateMilestone(projectId, userId) {
  return isProjectLeader(projectId, userId);
}

function canAcceptTask(taskId, userId) {
  return isTaskReviewer(taskId, userId);
}

function canDownloadProjectFile(projectId, userId) {
  return canViewProject(projectId, userId);
}

function assertProjectAccess(projectId, userId) {
  if (!getProject(projectId)) return { ok: false, code: 404, message: '项目不存在' };
  if (!canViewProject(projectId, userId)) return { ok: false, code: 403, message: '权限不足' };
  return { ok: true };
}

module.exports = {
  ROLES,
  isSystemAdmin,
  isTeamMember,
  isTeamOwner,
  isTeamAdminOrOwner,
  getProjectMemberRole,
  isProjectMember,
  isProjectLeader,
  isProjectObserver,
  isProjectReviewer,
  canViewProject,
  canDeleteProject,
  getProject,
  getTask,
  isTaskAssignee,
  isTaskReviewer,
  canModifyTaskAssignee,
  canUpdateTaskProgress,
  canEditTask,
  canCreateMilestone,
  canAcceptTask,
  canDownloadProjectFile,
  assertProjectAccess,
};
