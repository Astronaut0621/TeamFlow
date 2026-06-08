const db = require('../db');

function findByTask(taskId) {
  return db.prepare(`
    SELECT td.*, t.title AS depends_on_title, t.status AS depends_on_status
    FROM task_dependency td
    JOIN task t ON t.id = td.depends_on
    WHERE td.task_id = ?
  `).all(taskId);
}

function findByProject(projectId) {
  return db.prepare(`
    SELECT td.* FROM task_dependency td
    JOIN task t ON t.id = td.task_id
    WHERE t.project_id = ?
  `).all(projectId);
}

function create(taskId, dependsOn) {
  const result = db.prepare(`
    INSERT INTO task_dependency (task_id, depends_on) VALUES (?, ?)
  `).run(taskId, dependsOn);
  return db.prepare('SELECT * FROM task_dependency WHERE id = ?').get(result.lastInsertRowid);
}

function remove(id) {
  db.prepare('DELETE FROM task_dependency WHERE id = ?').run(id);
}

function findById(id) {
  return db.prepare('SELECT * FROM task_dependency WHERE id = ?').get(id);
}

function exists(taskId, dependsOn) {
  return !!db.prepare('SELECT id FROM task_dependency WHERE task_id = ? AND depends_on = ?').get(taskId, dependsOn);
}

module.exports = { findByTask, findByProject, create, remove, findById, exists };
