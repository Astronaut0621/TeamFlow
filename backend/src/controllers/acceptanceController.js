const acceptanceService = require('../services/acceptanceService');
const { handleServiceError, ok } = require('./helpers');

function submitReview(req, res) {
  try {
    const task = acceptanceService.submitForReview(Number(req.params.id), req.user.id);
    return ok(res, task, '已提交验收');
  } catch (err) {
    return handleServiceError(res, err);
  }
}

function accept(req, res) {
  try {
    const result = acceptanceService.acceptTask(Number(req.params.id), req.user.id, req.body.comment);
    return ok(res, result, '验收通过');
  } catch (err) {
    return handleServiceError(res, err);
  }
}

function reject(req, res) {
  try {
    const result = acceptanceService.rejectTask(Number(req.params.id), req.user.id, req.body.comment);
    return ok(res, result, '已驳回，任务进入返工');
  } catch (err) {
    return handleServiceError(res, err);
  }
}

function history(req, res) {
  try {
    const records = acceptanceService.listAcceptanceHistory(Number(req.params.id), req.user.id);
    return ok(res, records);
  } catch (err) {
    return handleServiceError(res, err);
  }
}

module.exports = { submitReview, accept, reject, history };
