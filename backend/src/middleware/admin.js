const db = require('../db');
const { fail } = require('../utils/response');

function requireAdmin(req, res, next) {
  const user = db.prepare('SELECT role, status FROM user WHERE id = ?').get(req.user.id);
  if (!user || user.role !== 'admin') {
    return fail(res, 403, '需要系统管理员权限');
  }
  if (user.status !== 1) {
    return fail(res, 403, '账号已被禁用');
  }
  next();
}

module.exports = { requireAdmin };
