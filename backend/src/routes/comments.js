const express = require('express');
const db = require('../db');
const { auth } = require('../middleware/auth');
const { success, fail } = require('../utils/response');
const { isProjectMember, isProjectLeader } = require('../utils/permissions');

const router = express.Router();

router.use(auth);

router.delete('/:id', (req, res) => {
  const commentId = Number(req.params.id);
  const comment = db.prepare('SELECT * FROM comment WHERE id = ?').get(commentId);
  if (!comment) return fail(res, 404, '评论不存在');

  const task = db.prepare('SELECT project_id FROM task WHERE id = ?').get(comment.task_id);
  if (!task) return fail(res, 404, '任务不存在');
  if (!isProjectMember(task.project_id, req.user.id)) return fail(res, 403, '权限不足');

  const isOwner = comment.user_id === req.user.id;
  const isLeader = isProjectLeader(task.project_id, req.user.id);
  if (!isOwner && !isLeader) return fail(res, 403, '权限不足，无法删除该评论');

  db.prepare('DELETE FROM comment WHERE id = ?').run(commentId);
  return success(res, null, '删除成功');
});

module.exports = router;
