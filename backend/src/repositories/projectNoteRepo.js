const db = require('../db');

function findByProject(projectId, { limit = 50, offset = 0 } = {}) {
  return db.prepare(`
    SELECT pn.*, u.username AS author_name
    FROM project_note pn
    JOIN user u ON u.id = pn.author_id
    WHERE pn.project_id = ? AND pn.deleted_at IS NULL
    ORDER BY pn.created_at DESC
    LIMIT ? OFFSET ?
  `).all(projectId, limit, offset);
}

function create({ projectId, authorId, title, content, noteType, metadata }) {
  const result = db.prepare(`
    INSERT INTO project_note (project_id, author_id, title, content, note_type, metadata)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(projectId, authorId, title, content || null, noteType || 'meeting', metadata ? JSON.stringify(metadata) : null);
  return db.prepare('SELECT * FROM project_note WHERE id = ?').get(result.lastInsertRowid);
}

module.exports = { findByProject, create };
