const dependencyService = require('../services/dependencyService');
const { handleServiceError, ok } = require('./helpers');

function listByTask(req, res) {
  try {
    const deps = dependencyService.getTaskDependencies(Number(req.params.id), req.user.id);
    return ok(res, deps);
  } catch (err) {
    return handleServiceError(res, err);
  }
}

function add(req, res) {
  try {
    const { dependsOnId } = req.body;
    if (!dependsOnId) return handleServiceError(res, Object.assign(new Error('请指定前置任务'), { statusCode: 400 }));
    const dep = dependencyService.addDependency(Number(req.params.id), Number(dependsOnId), req.user.id);
    return ok(res, dep, '依赖添加成功');
  } catch (err) {
    return handleServiceError(res, err);
  }
}

function remove(req, res) {
  try {
    dependencyService.removeDependency(Number(req.params.dependencyId), req.user.id);
    return ok(res, null, '依赖删除成功');
  } catch (err) {
    return handleServiceError(res, err);
  }
}

function graph(req, res) {
  try {
    const graph = dependencyService.getDependencyGraph(req.projectId);
    return ok(res, graph);
  } catch (err) {
    return handleServiceError(res, err);
  }
}

module.exports = { listByTask, add, remove, graph };
