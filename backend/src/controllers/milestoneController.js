const milestoneService = require('../services/milestoneService');
const { handleServiceError, ok } = require('./helpers');

function list(req, res) {
  try {
    return ok(res, milestoneService.listByProject(req.projectId));
  } catch (err) {
    return handleServiceError(res, err);
  }
}

function create(req, res) {
  try {
    const milestone = milestoneService.createMilestone(req.projectId, req.user.id, req.body);
    return ok(res, milestone, '里程碑创建成功');
  } catch (err) {
    return handleServiceError(res, err);
  }
}

function update(req, res) {
  try {
    const milestone = milestoneService.updateMilestone(Number(req.params.id), req.user.id, req.body);
    return ok(res, milestone, '更新成功');
  } catch (err) {
    return handleServiceError(res, err);
  }
}

function remove(req, res) {
  try {
    milestoneService.deleteMilestone(Number(req.params.id), req.user.id);
    return ok(res, null, '删除成功');
  } catch (err) {
    return handleServiceError(res, err);
  }
}

module.exports = { list, create, update, remove };
