const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { auth, signToken } = require('../middleware/auth');
const { success, fail } = require('../utils/response');

const router = express.Router();

function sanitizeUser(user) {
  const { password, ...rest } = user;
  return rest;
}

router.post('/register', (req, res) => {
  const { username, email, password, confirmPassword } = req.body;
  if (!username?.trim()) return fail(res, 400, '用户名不能为空');
  if (!email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return fail(res, 400, '邮箱格式不正确');
  }
  if (!password || password.length < 6) return fail(res, 400, '密码至少 6 位');
  if (password !== confirmPassword) return fail(res, 400, '两次密码不一致');

  const exists = db.prepare('SELECT id FROM user WHERE username = ? OR email = ?').get(username, email);
  if (exists) return fail(res, 400, '用户名或邮箱已存在');

  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare(
    'INSERT INTO user (username, email, password) VALUES (?, ?, ?)'
  ).run(username.trim(), email.trim(), hash);

  const user = db.prepare('SELECT * FROM user WHERE id = ?').get(result.lastInsertRowid);
  const token = signToken(user);
  return success(res, { token, userInfo: sanitizeUser(user) }, '注册成功');
});

router.post('/login', (req, res) => {
  const account = req.body.account?.trim();
  const password = req.body.password;
  if (!account || !password) return fail(res, 400, '账号和密码不能为空');

  const user = db.prepare(
    'SELECT * FROM user WHERE username = ? OR email = ?'
  ).get(account, account);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    const userCount = db.prepare('SELECT COUNT(*) AS c FROM user').get().c;
    if (userCount === 0) {
      return fail(res, 400, '系统尚未初始化，请在 backend 目录运行 npm run seed');
    }
    return fail(res, 400, '账号或密码错误');
  }
  if (user.status !== 1) return fail(res, 403, '账号已被禁用');

  const token = signToken(user);
  return success(res, { token, userInfo: sanitizeUser(user) });
});

router.post('/logout', auth, (_req, res) => success(res, null, '退出成功'));

router.get('/profile', auth, (req, res) => {
  const user = db.prepare('SELECT * FROM user WHERE id = ?').get(req.user.id);
  if (!user) return fail(res, 404, '用户不存在');
  return success(res, sanitizeUser(user));
});

router.put('/profile', auth, (req, res) => {
  const { avatar, phone } = req.body;
  db.prepare(
    "UPDATE user SET avatar = COALESCE(?, avatar), phone = COALESCE(?, phone), updated_at = datetime('now') WHERE id = ?"
  ).run(avatar ?? null, phone ?? null, req.user.id);
  const user = db.prepare('SELECT * FROM user WHERE id = ?').get(req.user.id);
  return success(res, sanitizeUser(user), '更新成功');
});

router.put('/password', auth, (req, res) => {
  const { oldPassword, newPassword } = req.body;
  const user = db.prepare('SELECT * FROM user WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(oldPassword, user.password)) {
    return fail(res, 400, '原密码错误');
  }
  if (!newPassword || newPassword.length < 6) return fail(res, 400, '新密码至少 6 位');
  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare("UPDATE user SET password = ?, updated_at = datetime('now') WHERE id = ?").run(hash, req.user.id);
  return success(res, null, '密码修改成功');
});

module.exports = router;
