const db = require('../db');
const depRepo = require('../repositories/taskDependencyRepo');
const { getTask, isProjectMember } = require('../utils/permissions');
const { recordActivityEvent } = require('../events');

function buildAdjacency(projectId) {
  const deps = depRepo.findByProject(projectId);
  const adj = new Map();
  for (const d of deps) {
    if (!adj.has(d.task_id)) adj.set(d.task_id, []);
    adj.get(d.task_id).push(d.depends_on);
  }
  return adj;
}

function wouldCreateCycle(taskId, dependsOn, projectId) {
  if (taskId === dependsOn) return true;
  const adj = buildAdjacency(projectId);
  if (!adj.has(dependsOn)) adj.set(dependsOn, []);
  if (!adj.has(taskId)) adj.set(taskId, []);
  adj.get(taskId).push(dependsOn);

  const visited = new Set();
  const stack = [dependsOn];
  while (stack.length) {
    const node = stack.pop();
    if (node === taskId) return true;
    if (visited.has(node)) continue;
    visited.add(node);
    for (const next of adj.get(node) || []) stack.push(next);
  }
  return false;
}

function addDependency(taskId, dependsOnId, userId) {
  const task = getTask(taskId);
  if (!task) throw Object.assign(new Error('任务不存在'), { statusCode: 404 });
  const depTask = getTask(dependsOnId);
  if (!depTask) throw Object.assign(new Error('前置任务不存在'), { statusCode: 404 });
  if (task.project_id !== depTask.project_id) {
    throw Object.assign(new Error('任务必须属于同一项目'), { statusCode: 422 });
  }
  if (!isProjectMember(task.project_id, userId)) {
    throw Object.assign(new Error('权限不足'), { statusCode: 403 });
  }
  if (taskId === dependsOnId) {
    throw Object.assign(new Error('任务不能依赖自身'), { statusCode: 422 });
  }
  if (depRepo.exists(taskId, dependsOnId)) {
    throw Object.assign(new Error('依赖关系已存在'), { statusCode: 409 });
  }
  if (wouldCreateCycle(taskId, dependsOnId, task.project_id)) {
    throw Object.assign(new Error('不能形成循环依赖'), { statusCode: 409 });
  }

  const dep = depRepo.create(taskId, dependsOnId);
  recordActivityEvent({
    projectId: task.project_id,
    actorId: userId,
    entityType: 'task_dependency',
    entityId: dep.id,
    eventType: 'DEPENDENCY_ADDED',
    payload: { task_id: taskId, depends_on: dependsOnId },
  });
  return dep;
}

function removeDependency(dependencyId, userId) {
  const dep = depRepo.findById(dependencyId);
  if (!dep) throw Object.assign(new Error('依赖不存在'), { statusCode: 404 });
  const task = getTask(dep.task_id);
  if (!isProjectMember(task.project_id, userId)) {
    throw Object.assign(new Error('权限不足'), { statusCode: 403 });
  }
  depRepo.remove(dependencyId);
  recordActivityEvent({
    projectId: task.project_id,
    actorId: userId,
    entityType: 'task_dependency',
    entityId: dependencyId,
    eventType: 'DEPENDENCY_REMOVED',
    payload: { task_id: dep.task_id, depends_on: dep.depends_on },
  });
}

function getDependencyGraph(projectId) {
  const tasks = db.prepare('SELECT id, title, status FROM task WHERE project_id = ?').all(projectId);
  const deps = depRepo.findByProject(projectId);
  return { tasks, dependencies: deps };
}

function getTaskDependencies(taskId, userId) {
  const task = getTask(taskId);
  if (!task) throw Object.assign(new Error('任务不存在'), { statusCode: 404 });
  if (!isProjectMember(task.project_id, userId)) {
    throw Object.assign(new Error('权限不足'), { statusCode: 403 });
  }
  return depRepo.findByTask(taskId);
}

module.exports = {
  addDependency,
  removeDependency,
  getDependencyGraph,
  getTaskDependencies,
  wouldCreateCycle,
};
