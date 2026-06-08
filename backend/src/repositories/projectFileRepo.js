const db = require('../db');

function findByProject(projectId) {
  return db.prepare(`
    SELECT pf.*, u.username AS uploaded_by_name
    FROM project_file pf
    JOIN user u ON u.id = pf.uploaded_by
    WHERE pf.project_id = ? AND pf.deleted_at IS NULL
    ORDER BY pf.created_at DESC
  `).all(projectId);
}

function findById(id) {
  return db.prepare('SELECT * FROM project_file WHERE id = ? AND deleted_at IS NULL').get(id);
}

function create({ projectId, taskId, milestoneId, name, fileType, uploadedBy }) {
  const result = db.prepare(`
    INSERT INTO project_file (project_id, task_id, milestone_id, name, file_type, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(projectId, taskId || null, milestoneId || null, name, fileType || null, uploadedBy);
  return findById(result.lastInsertRowid);
}

function setCurrentVersion(fileId, versionId) {
  db.prepare(`
    UPDATE project_file SET current_version_id = ?, updated_at = datetime('now') WHERE id = ?
  `).run(versionId, fileId);
}

function createVersion({ fileId, versionNumber, storagePath, size, mimeType, changeNote, uploadedBy }) {
  const result = db.prepare(`
    INSERT INTO file_version (file_id, version_number, storage_path, size, mime_type, change_note, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(fileId, versionNumber, storagePath, size || 0, mimeType || null, changeNote || null, uploadedBy);
  return db.prepare('SELECT * FROM file_version WHERE id = ?').get(result.lastInsertRowid);
}

function findVersions(fileId) {
  return db.prepare(`
    SELECT fv.*, u.username AS uploaded_by_name
    FROM file_version fv
    JOIN user u ON u.id = fv.uploaded_by
    WHERE fv.file_id = ?
    ORDER BY fv.version_number DESC
  `).all(fileId);
}

function findVersionById(id) {
  return db.prepare('SELECT * FROM file_version WHERE id = ?').get(id);
}

function getLatestVersionNumber(fileId) {
  const row = db.prepare('SELECT MAX(version_number) AS max_v FROM file_version WHERE file_id = ?').get(fileId);
  return row?.max_v || 0;
}

module.exports = {
  findByProject,
  findById,
  create,
  setCurrentVersion,
  createVersion,
  findVersions,
  findVersionById,
  getLatestVersionNumber,
};
