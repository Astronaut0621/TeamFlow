const eventService = require('../services/eventService');
const { handleServiceError, ok } = require('./helpers');

function list(req, res) {
  try {
    return ok(res, eventService.listEvents(req.projectId, req.user.id, req.query));
  } catch (err) {
    return handleServiceError(res, err);
  }
}

module.exports = { list };
