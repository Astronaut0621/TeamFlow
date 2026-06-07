const db = require('../db');

function logOperation(userId, targetType, targetId, action, detail = null) {
  db.prepare(`
    INSERT INTO operation_log (user_id, target_type, target_id, action, detail)
    VALUES (?, ?, ?, ?, ?)
  `).run(userId, targetType, targetId, action, detail);
}

function getProjectLogs(projectId, limit = 50) {
  return db.prepare(`
    SELECT ol.*, u.username
    FROM operation_log ol
    JOIN user u ON u.id = ol.user_id
    WHERE (ol.target_type = 'project' AND ol.target_id = ?)
       OR (ol.target_type = 'task' AND ol.target_id IN (SELECT id FROM task WHERE project_id = ?))
    ORDER BY ol.created_at DESC
    LIMIT ?
  `).all(projectId, projectId, limit);
}

function getAllLogs(limit = 100) {
  return db.prepare(`
    SELECT ol.*, u.username
    FROM operation_log ol
    JOIN user u ON u.id = ol.user_id
    ORDER BY ol.created_at DESC
    LIMIT ?
  `).all(limit);
}

module.exports = { logOperation, getProjectLogs, getAllLogs };
