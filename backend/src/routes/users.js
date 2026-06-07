const express = require('express');
const db = require('../db');
const { auth } = require('../middleware/auth');
const { success } = require('../utils/response');

const router = express.Router();

router.use(auth);

router.get('/search', (req, res) => {
  const { q } = req.query;
  if (!q?.trim()) return success(res, []);

  const users = db.prepare(`
    SELECT id, username, email, avatar FROM user
    WHERE (username LIKE ? OR email LIKE ?) AND id != ?
    LIMIT 10
  `).all(`%${q}%`, `%${q}%`, req.user.id);

  return success(res, users);
});

module.exports = router;
