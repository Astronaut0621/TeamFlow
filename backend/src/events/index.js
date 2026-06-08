const db = require('../db');

function recordActivityEvent({ projectId, actorId, entityType, entityId, eventType, payload }) {
  const result = db.prepare(`
    INSERT INTO activity_event (project_id, actor_id, entity_type, entity_id, event_type, payload)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    projectId,
    actorId,
    entityType,
    entityId ?? null,
    eventType,
    payload ? JSON.stringify(payload) : null
  );
  return db.prepare('SELECT * FROM activity_event WHERE id = ?').get(result.lastInsertRowid);
}

function listProjectEvents(projectId, { limit = 50, offset = 0, entityType, eventType } = {}) {
  let sql = `
    SELECT e.*, u.username AS actor_name
    FROM activity_event e
    JOIN user u ON u.id = e.actor_id
    WHERE e.project_id = ?
  `;
  const params = [projectId];
  if (entityType) {
    sql += ' AND e.entity_type = ?';
    params.push(entityType);
  }
  if (eventType) {
    sql += ' AND e.event_type = ?';
    params.push(eventType);
  }
  sql += ' ORDER BY e.created_at DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);

  return db.prepare(sql).all(...params).map(enrichEvent);
}

function enrichEvent(event) {
  return {
    ...event,
    payload: event.payload ? JSON.parse(event.payload) : null,
  };
}

module.exports = { recordActivityEvent, listProjectEvents, enrichEvent };
