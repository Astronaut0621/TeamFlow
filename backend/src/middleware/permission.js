const { fail } = require('../utils/response');
const permissions = require('../utils/permissions');

function requireAuth(req, res, next) {
  if (!req.user?.id) {
    return fail(res, 401, '未登录或 Token 无效');
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!permissions.isSystemAdmin(req.user)) {
    return fail(res, 403, '权限不足，需要系统管理员');
  }
  next();
}

function requireProjectMember(paramKey = 'id') {
  return (req, res, next) => {
    const projectId = Number(req.params[paramKey]);
    const check = permissions.assertProjectAccess(projectId, req.user.id);
    if (!check.ok) return fail(res, check.code, check.message);
    req.projectId = projectId;
    next();
  };
}

function requireProjectLeader(paramKey = 'id') {
  return (req, res, next) => {
    const projectId = Number(req.params[paramKey]);
    const project = permissions.getProject(projectId);
    if (!project) return fail(res, 404, '项目不存在');
    if (!permissions.isProjectLeader(projectId, req.user.id)) {
      return fail(res, 403, '权限不足，需要项目负责人');
    }
    req.projectId = projectId;
    next();
  };
}

function requirePermission(checkFn, message = '权限不足') {
  return (req, res, next) => {
    if (!checkFn(req)) return fail(res, 403, message);
    next();
  };
}

module.exports = {
  requireAuth,
  requireAdmin,
  requireProjectMember,
  requireProjectLeader,
  requirePermission,
};
