const bcrypt = require('bcryptjs');
require('./db');
const db = require('./db');

const users = [
  { username: 'admin', email: 'admin@teamflow.com', password: '123456', role: 'admin' },
  { username: 'zhangsan', email: 'zhangsan@teamflow.com', password: '123456' },
  { username: 'lisi', email: 'lisi@teamflow.com', password: '123456' },
  { username: 'wangwu', email: 'wangwu@teamflow.com', password: '123456' },
];

console.log('Seeding demo data...');

const existing = db.prepare('SELECT COUNT(*) AS c FROM user').get().c;
if (existing > 0) {
  console.log('Database already has data, skipping seed.');
  process.exit(0);
}

const insertUser = db.prepare(
  'INSERT INTO user (username, email, password, role) VALUES (?, ?, ?, ?)'
);
const userIds = [];
for (const u of users) {
  const hash = bcrypt.hashSync(u.password, 10);
  const r = insertUser.run(u.username, u.email, hash, u.role || 'user');
  userIds.push({ ...u, id: r.lastInsertRowid });
}

const teamResult = db.prepare(
  'INSERT INTO team (name, description, owner_id) VALUES (?, ?, ?)'
).run('软件工程课程小组', '2024 春季软件工程课程项目团队', userIds[1].id);
const teamId = teamResult.lastInsertRowid;

const insertMember = db.prepare('INSERT INTO team_member (team_id, user_id, role) VALUES (?, ?, ?)');
for (const [i, u] of userIds.entries()) {
  if (i === 0) continue;
  insertMember.run(teamId, u.id, i === 1 ? 'owner' : 'member');
}

const projectResult = db.prepare(`
  INSERT INTO project (team_id, name, description, owner_id, start_date, end_date)
  VALUES (?, ?, ?, ?, date('now'), date('now', '+60 days'))
`).run(teamId, 'TeamFlow 协作平台', '小组任务与协作管理平台开发项目', userIds[1].id);
const projectId = projectResult.lastInsertRowid;

const insertPm = db.prepare('INSERT INTO project_member (project_id, user_id, role) VALUES (?, ?, ?)');
insertPm.run(projectId, userIds[1].id, 'leader');
insertPm.run(projectId, userIds[2].id, 'member');
insertPm.run(projectId, userIds[3].id, 'member');

const insertTask = db.prepare(`
  INSERT INTO task (project_id, title, description, creator_id, assignee_id, status, priority, due_date)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

const tasks = [
  ['需求分析与文档', '完成需求分析文档和系统设计手册', userIds[1].id, userIds[1].id, 'DONE', 'HIGH', 7],
  ['数据库设计', '设计用户、团队、项目、任务等数据表', userIds[1].id, userIds[2].id, 'IN_PROGRESS', 'HIGH', 14],
  ['后端 API 开发', '实现用户认证、团队、项目、任务接口', userIds[1].id, userIds[2].id, 'IN_PROGRESS', 'URGENT', 21],
  ['前端页面开发', '实现登录、看板、统计等页面', userIds[1].id, userIds[3].id, 'TODO', 'HIGH', 28],
  ['系统测试', '编写测试用例并执行功能测试', userIds[1].id, userIds[3].id, 'TODO', 'MEDIUM', 45],
  ['论文撰写', '完成课程论文和答辩 PPT', userIds[1].id, userIds[1].id, 'TODO', 'MEDIUM', 55],
];

for (const t of tasks) {
  const dueDate = db.prepare(`SELECT datetime('now', '+' || ? || ' days') AS d`).get(t[6]).d;
  insertTask.run(projectId, t[0], t[1], t[2], t[3], t[4], t[5], dueDate);
}

console.log('Seed complete!');
console.log('Demo accounts (password: 123456):');
console.log('  admin / zhangsan / lisi / wangwu');
console.log('Login as zhangsan to see the demo project.');
