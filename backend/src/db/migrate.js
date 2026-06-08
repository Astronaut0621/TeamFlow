/**
 * Incremental migrations for existing databases.
 * Safe to run multiple times.
 */
function columnExists(db, table, column) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  return cols.some((c) => c.name === column);
}

function addColumn(db, table, column, definition) {
  if (!columnExists(db, table, column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function runMigrations(db) {
  // task extended fields
  addColumn(db, 'task', 'milestone_id', 'INTEGER');
  addColumn(db, 'task', 'estimated_hours', 'REAL');
  addColumn(db, 'task', 'actual_hours', 'REAL');
  addColumn(db, 'task', 'blocked_reason', 'TEXT');
  addColumn(db, 'task', 'acceptance_criteria', 'TEXT');
  addColumn(db, 'task', 'tags', 'TEXT');
  addColumn(db, 'task', 'clarity_score', 'INTEGER');
  addColumn(db, 'task', 'reviewer_id', 'INTEGER');
  addColumn(db, 'task', 'blocked_by_task_id', 'INTEGER');

  addColumn(db, 'comment', 'comment_type', "TEXT DEFAULT 'discussion'");
  addColumn(db, 'comment', 'updated_at', "TEXT NOT NULL DEFAULT (datetime('now'))");

  addColumn(db, 'notification', 'updated_at', "TEXT NOT NULL DEFAULT (datetime('now'))");
  addColumn(db, 'operation_log', 'updated_at', "TEXT NOT NULL DEFAULT (datetime('now'))");
  addColumn(db, 'task_dependency', 'updated_at', "TEXT NOT NULL DEFAULT (datetime('now'))");
  addColumn(db, 'risk_snapshot', 'updated_at', "TEXT NOT NULL DEFAULT (datetime('now'))");
  addColumn(db, 'collaboration_debt_snapshot', 'updated_at', "TEXT NOT NULL DEFAULT (datetime('now'))");
  addColumn(db, 'suggestion', 'updated_at', "TEXT NOT NULL DEFAULT (datetime('now'))");
}

module.exports = { runMigrations };
