const { listProjectEvents } = require('../events');
const { assertProjectAccess } = require('../utils/permissions');

function listEvents(projectId, userId, query = {}) {
  const check = assertProjectAccess(projectId, userId);
  if (!check.ok) throw Object.assign(new Error(check.message), { statusCode: check.code });
  return listProjectEvents(projectId, {
    limit: Number(query.limit) || 50,
    offset: Number(query.offset) || 0,
    entityType: query.entityType,
    eventType: query.eventType,
  });
}

module.exports = { listEvents };
