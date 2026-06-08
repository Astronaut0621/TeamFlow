const express = require('express');
const db = require('../db');
const { auth } = require('../middleware/auth');
const { success, fail } = require('../utils/response');
const { isProjectMember, isProjectLeader, getProject } = require('../utils/permissions');
const {
  calcHealthScore, saveRiskSnapshot,
  calcRiskRadar,
  calcMemberLoadList,
  calcTaskClarity, getProjectTasksClarity,
  calcCollaborationDebt, saveDebtSnapshot,
  calcCriticalPath, calcImpactSpread,
  generateSuggestions, saveSuggestions, applySuggestion, ignoreSuggestion,
  runSimulation,
} = require('../utils/risk');

const router = express.Router();
router.use(auth);

// GET /api/projects/:id/health - 项目健康分
router.get('/:id/health', (req, res) => {
  const projectId = Number(req.params.id);
  const project = getProject(projectId);
  if (!project) return fail(res, 404, '项目不存在');
  if (!isProjectMember(projectId, req.user.id)) return fail(res, 403, '权限不足');

  const result = calcHealthScore(projectId);

  // Save snapshot
  saveRiskSnapshot(projectId, result);

  // Include trend (last 10 snapshots)
  const history = db.prepare(`
    SELECT health_score, created_at FROM risk_snapshot
    WHERE project_id = ? ORDER BY created_at DESC LIMIT 10
  `).all(projectId).reverse();

  return success(res, { ...result, history });
});

// GET /api/projects/:id/risk-radar - 协作风险雷达
router.get('/:id/risk-radar', (req, res) => {
  const projectId = Number(req.params.id);
  const project = getProject(projectId);
  if (!project) return fail(res, 404, '项目不存在');
  if (!isProjectMember(projectId, req.user.id)) return fail(res, 403, '权限不足');

  const result = calcRiskRadar(projectId);
  return success(res, result);
});

// GET /api/projects/:id/member-load - 成员负载画像
router.get('/:id/member-load', (req, res) => {
  const projectId = Number(req.params.id);
  const project = getProject(projectId);
  if (!project) return fail(res, 404, '项目不存在');
  if (!isProjectMember(projectId, req.user.id)) return fail(res, 403, '权限不足');

  const result = calcMemberLoadList(projectId);
  return success(res, result);
});

// GET /api/projects/:id/task-clarity - 任务清晰度
router.get('/:id/task-clarity', (req, res) => {
  const projectId = Number(req.params.id);
  const project = getProject(projectId);
  if (!project) return fail(res, 404, '项目不存在');
  if (!isProjectMember(projectId, req.user.id)) return fail(res, 403, '权限不足');

  const result = getProjectTasksClarity(projectId);
  const avgClarity = result.length > 0 ? Math.round(result.reduce((s, t) => s + t.clarity_score, 0) / result.length) : 100;
  return success(res, { tasks: result, avg_clarity: avgClarity });
});

// GET /api/projects/:id/collaboration-debt - 协作债务
router.get('/:id/collaboration-debt', (req, res) => {
  const projectId = Number(req.params.id);
  const project = getProject(projectId);
  if (!project) return fail(res, 404, '项目不存在');
  if (!isProjectMember(projectId, req.user.id)) return fail(res, 403, '权限不足');

  const result = calcCollaborationDebt(projectId);
  saveDebtSnapshot(projectId, result);

  // Include trend
  const history = db.prepare(`
    SELECT debt_score, created_at FROM collaboration_debt_snapshot
    WHERE project_id = ? ORDER BY created_at DESC LIMIT 10
  `).all(projectId).reverse();

  return success(res, { ...result, history });
});

// GET /api/projects/:id/critical-path - 关键路径与影响传播
router.get('/:id/critical-path', (req, res) => {
  const projectId = Number(req.params.id);
  const project = getProject(projectId);
  if (!project) return fail(res, 404, '项目不存在');
  if (!isProjectMember(projectId, req.user.id)) return fail(res, 403, '权限不足');

  const { taskId } = req.query;
  if (taskId) {
    const impact = calcImpactSpread(projectId, Number(taskId));
    return success(res, impact);
  }

  const result = calcCriticalPath(projectId);
  return success(res, result);
});

// GET /api/projects/:id/suggestions - 自适应任务编排建议
router.get('/:id/suggestions', (req, res) => {
  const projectId = Number(req.params.id);
  const project = getProject(projectId);
  if (!project) return fail(res, 404, '项目不存在');
  if (!isProjectMember(projectId, req.user.id)) return fail(res, 403, '权限不足');

  // Generate fresh suggestions
  const suggestions = generateSuggestions(projectId);
  saveSuggestions(projectId, suggestions);

  // Return saved with IDs
  const saved = db.prepare(`
    SELECT * FROM suggestion WHERE project_id = ? ORDER BY created_at DESC
  `).all(projectId).map(s => ({
    ...s,
    affected_tasks: s.affected_tasks ? JSON.parse(s.affected_tasks) : [],
    affected_members: s.affected_members ? JSON.parse(s.affected_members) : [],
    action_data: s.action_data ? JSON.parse(s.action_data) : null,
  }));

  return success(res, saved);
});

// POST /api/projects/:id/simulations - 项目沙盘推演
router.post('/:id/simulations', (req, res) => {
  const projectId = Number(req.params.id);
  const project = getProject(projectId);
  if (!project) return fail(res, 404, '项目不存在');
  if (!isProjectLeader(projectId, req.user.id)) return fail(res, 403, '仅项目负责人可执行沙盘推演');

  const { type, params } = req.body;
  if (!type) return fail(res, 400, '请指定推演类型');

  try {
    const result = runSimulation(projectId, { type, params: params || {} });
    return success(res, result);
  } catch (err) {
    return fail(res, 400, err.message);
  }
});

// POST /api/suggestions/:id/apply - 采纳建议
router.post('/suggestions/:id/apply', (req, res) => {
  const suggestionId = Number(req.params.id);
  const suggestion = db.prepare('SELECT * FROM suggestion WHERE id = ?').get(suggestionId);
  if (!suggestion) return fail(res, 404, '建议不存在');
  if (!isProjectLeader(suggestion.project_id, req.user.id)) return fail(res, 403, '权限不足');

  try {
    applySuggestion(suggestionId, req.user.id);
    return success(res, null, '建议已采纳');
  } catch (err) {
    return fail(res, 400, err.message);
  }
});

// POST /api/suggestions/:id/ignore - 忽略建议
router.post('/suggestions/:id/ignore', (req, res) => {
  const suggestionId = Number(req.params.id);
  const suggestion = db.prepare('SELECT * FROM suggestion WHERE id = ?').get(suggestionId);
  if (!suggestion) return fail(res, 404, '建议不存在');
  if (!isProjectLeader(suggestion.project_id, req.user.id)) return fail(res, 403, '权限不足');

  try {
    ignoreSuggestion(suggestionId, req.user.id);
    return success(res, null, '建议已忽略');
  } catch (err) {
    return fail(res, 400, err.message);
  }
});

module.exports = router;
