const db = require('../db');

function findByProject(projectId) {
  return db.prepare(`
    SELECT * FROM milestone
    WHERE project_id = ? AND deleted_at IS NULL
    ORDER BY due_date ASC, created_at ASC
  `).all(projectId);
}

function findById(id) {
  return db.prepare('SELECT * FROM milestone WHERE id = ? AND deleted_at IS NULL').get(id);
}

function create({ projectId, name, description, dueDate }) {
  const result = db.prepare(`
    INSERT INTO milestone (project_id, name, description, due_date)
    VALUES (?, ?, ?, ?)
  `).run(projectId, name, description || null, dueDate || null);
  return findById(result.lastInsertRowid);
}

function update(id, fields) {
  const sets = [];
  const params = [];
  for (const [key, col] of [
    ['name', 'name'],
    ['description', 'description'],
    ['dueDate', 'due_date'],
    ['status', 'status'],
  ]) {
    if (fields[key] !== undefined) {
      sets.push(`${col} = ?`);
      params.push(fields[key]);
    }
  }
  if (sets.length === 0) return findById(id);
  sets.push("updated_at = datetime('now')");
  params.push(id);
  db.prepare(`UPDATE milestone SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  return findById(id);
}

function softDelete(id) {
  db.prepare("UPDATE milestone SET deleted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(id);
}

function getTaskStats(milestoneId) {
  return db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status IN ('DONE', 'ACCEPTED') THEN 1 ELSE 0 END) AS completed
    FROM task WHERE milestone_id = ?
  `).get(milestoneId);
}

module.exports = { findByProject, findById, create, update, softDelete, getTaskStats };
