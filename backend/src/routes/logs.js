const express = require('express');
const db = require('../db');
const { auth } = require('../middleware/auth');
const { success, fail } = require('../utils/response');
const { isProjectMember } = require('../utils/permissions');
const { getProjectLogs } = require('../utils/operationLog');

const router = express.Router();

router.use(auth);

router.get('/projects/:id', (req, res) => {
  const projectId = Number(req.params.id);
  if (!isProjectMember(projectId, req.user.id)) return fail(res, 403, '权限不足');

  const project = db.prepare('SELECT id FROM project WHERE id = ?').get(projectId);
  if (!project) return fail(res, 404, '项目不存在');

  const limit = Number(req.query.limit) || 50;
  return success(res, getProjectLogs(projectId, limit));
});

module.exports = router;
