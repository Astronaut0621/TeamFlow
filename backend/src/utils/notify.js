const db = require('../db');

function createNotification(userId, type, title, content, targetType, targetId) {
  if (!userId) return;
  db.prepare(`
    INSERT INTO notification (user_id, type, title, content, target_type, target_id)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(userId, type, title, content, targetType, targetId);
}

function notifyProjectMembers(projectId, excludeUserId, type, title, content, targetType, targetId) {
  const members = db.prepare('SELECT user_id FROM project_member WHERE project_id = ?').all(projectId);
  for (const m of members) {
    if (m.user_id !== excludeUserId) {
      createNotification(m.user_id, type, title, content, targetType, targetId);
    }
  }
}

module.exports = { createNotification, notifyProjectMembers };
