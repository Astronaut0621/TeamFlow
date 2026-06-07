const db = require('../db');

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

function isProjectMember(projectId, userId) {
  return !!db.prepare('SELECT id FROM project_member WHERE project_id = ? AND user_id = ?').get(projectId, userId);
}

function isProjectLeader(projectId, userId) {
  const pm = db.prepare(
    "SELECT role FROM project_member WHERE project_id = ? AND user_id = ?"
  ).get(projectId, userId);
  return pm?.role === 'leader' || db.prepare('SELECT owner_id FROM project WHERE id = ?').get(projectId)?.owner_id === userId;
}

function getProject(projectId) {
  return db.prepare('SELECT * FROM project WHERE id = ?').get(projectId);
}

module.exports = {
  isTeamMember,
  isTeamOwner,
  isTeamAdminOrOwner,
  isProjectMember,
  isProjectLeader,
  getProject,
};
