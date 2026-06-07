const express = require('express');
const db = require('../db');
const { auth } = require('../middleware/auth');
const { success, fail } = require('../utils/response');

const router = express.Router();

router.use(auth);

router.get('/', (req, res) => {
  const notifications = db.prepare(`
    SELECT * FROM notification WHERE user_id = ? ORDER BY created_at DESC LIMIT 50
  `).all(req.user.id);
  return success(res, notifications);
});

router.get('/unread-count', (req, res) => {
  const count = db.prepare(
    'SELECT COUNT(*) AS c FROM notification WHERE user_id = ? AND is_read = 0'
  ).get(req.user.id).c;
  return success(res, { count });
});

router.put('/:id/read', (req, res) => {
  const id = Number(req.params.id);
  const n = db.prepare('SELECT * FROM notification WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!n) return fail(res, 404, '通知不存在');
  db.prepare('UPDATE notification SET is_read = 1 WHERE id = ?').run(id);
  return success(res, null, '已标记为已读');
});

router.put('/read-all', (req, res) => {
  db.prepare('UPDATE notification SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  return success(res, null, '全部已读');
});

module.exports = router;
