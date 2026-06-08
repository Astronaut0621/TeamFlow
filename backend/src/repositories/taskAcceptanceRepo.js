const db = require('../db');

function create({ taskId, reviewerId, status, comment }) {
  const result = db.prepare(`
    INSERT INTO task_acceptance (task_id, reviewer_id, status, comment)
    VALUES (?, ?, ?, ?)
  `).run(taskId, reviewerId, status, comment || null);
  return findById(result.lastInsertRowid);
}

function findById(id) {
  return db.prepare(`
    SELECT ta.*, u.username AS reviewer_name
    FROM task_acceptance ta
    JOIN user u ON u.id = ta.reviewer_id
    WHERE ta.id = ?
  `).get(id);
}

function findByTask(taskId) {
  return db.prepare(`
    SELECT ta.*, u.username AS reviewer_name
    FROM task_acceptance ta
    JOIN user u ON u.id = ta.reviewer_id
    WHERE ta.task_id = ?
    ORDER BY ta.created_at DESC
  `).all(taskId);
}

module.exports = { create, findById, findByTask };
