const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
require('./db');
const db = require('./db');
const { recordActivityEvent } = require('./events');

const FORCE = process.env.SEED_FORCE === '1' || process.argv.includes('--force');

const users = [
  { username: 'admin', email: 'admin@teamflow.com', password: '123456', role: 'admin' },
  { username: 'zhangsan', email: 'zhangsan@teamflow.com', password: '123456' },
  { username: 'lisi', email: 'lisi@teamflow.com', password: '123456' },
  { username: 'wangwu', email: 'wangwu@teamflow.com', password: '123456' },
  { username: 'zhaoliu', email: 'zhaoliu@teamflow.com', password: '123456' },
];

function clearDatabase() {
  const tables = [
    'report_export', 'suggestion', 'collaboration_debt_snapshot', 'risk_snapshot',
    'notification_rule', 'activity_event', 'task_watcher', 'project_note',
    'file_version', 'project_file', 'task_acceptance', 'task_checklist',
    'task_dependency', 'comment', 'notification', 'operation_log', 'task',
    'milestone', 'project_member', 'project', 'team_member', 'team', 'user',
  ];
  for (const t of tables) {
    try { db.prepare(`DELETE FROM ${t}`).run(); } catch { /* table may not exist yet */ }
  }
}

console.log('Seeding demo data...');

const existing = db.prepare('SELECT COUNT(*) AS c FROM user').get().c;
if (existing > 0 && !FORCE) {
  console.log('Database already has data, skipping seed. Use SEED_FORCE=1 to reseed.');
  process.exit(0);
}

if (FORCE && existing > 0) {
  console.log('Force reseed: clearing existing data...');
  clearDatabase();
}

const insertUser = db.prepare(
  'INSERT INTO user (username, email, password, role) VALUES (?, ?, ?, ?)'
);
const userIds = {};
for (const u of users) {
  const hash = bcrypt.hashSync(u.password, 10);
  const r = insertUser.run(u.username, u.email, hash, u.role || 'user');
  userIds[u.username] = r.lastInsertRowid;
}

const zhangsan = userIds.zhangsan;
const lisi = userIds.lisi;
const wangwu = userIds.wangwu;
const zhaoliu = userIds.zhaoliu;

const teamId = db.prepare(
  'INSERT INTO team (name, description, owner_id) VALUES (?, ?, ?)'
).run('软件工程课程小组', '2024 春季软件工程课程项目团队', zhangsan).lastInsertRowid;

const insertMember = db.prepare('INSERT INTO team_member (team_id, user_id, role) VALUES (?, ?, ?)');
insertMember.run(teamId, zhangsan, 'owner');
insertMember.run(teamId, lisi, 'member');
insertMember.run(teamId, wangwu, 'member');
insertMember.run(teamId, zhaoliu, 'member');

function createProject(name, desc, ownerId, status, endOffsetDays) {
  const modifier = endOffsetDays >= 0 ? `+${endOffsetDays} days` : `${endOffsetDays} days`;
  const r = db.prepare(`
    INSERT INTO project (team_id, name, description, owner_id, status, start_date, end_date)
    VALUES (?, ?, ?, ?, ?, date('now'), date('now', ?))
  `).run(teamId, name, desc, ownerId, status, modifier);
  return r.lastInsertRowid;
}

function addPm(projectId, userId, role) {
  db.prepare('INSERT INTO project_member (project_id, user_id, role) VALUES (?, ?, ?)').run(projectId, userId, role);
}

// 1. 正常项目
const normalProjectId = createProject(
  'TeamFlow 协作平台',
  '小组任务与协作管理平台开发项目',
  zhangsan,
  'ACTIVE',
  60
);
addPm(normalProjectId, zhangsan, 'leader');
addPm(normalProjectId, lisi, 'member');
addPm(normalProjectId, wangwu, 'member');
addPm(normalProjectId, zhaoliu, 'observer');

// 2. 高风险项目
const riskProjectId = createProject(
  '高风险演示项目',
  '包含延期、阻塞、负载不均等风险场景',
  zhangsan,
  'ACTIVE',
  30
);
addPm(riskProjectId, zhangsan, 'leader');
addPm(riskProjectId, lisi, 'member');
addPm(riskProjectId, wangwu, 'member');

// 3. 已归档项目
const archivedProjectId = createProject(
  '已归档演示项目',
  '2023 秋季已完成并归档的项目',
  zhangsan,
  'ARCHIVED',
  -30
);
addPm(archivedProjectId, zhangsan, 'leader');
addPm(archivedProjectId, lisi, 'member');

const insertMilestone = db.prepare(`
  INSERT INTO milestone (project_id, name, description, due_date, status)
  VALUES (?, ?, ?, date('now', ?), ?)
`);

const ms1 = insertMilestone.run(normalProjectId, '需求与设计', '完成需求分析和系统设计', '+14 days', 'ACTIVE').lastInsertRowid;
const ms2 = insertMilestone.run(normalProjectId, '开发与测试', '完成前后端开发和测试', '+45 days', 'ACTIVE').lastInsertRowid;
insertMilestone.run(riskProjectId, '紧急交付', '高风险里程碑', '+3 days', 'ACTIVE');

const insertTask = db.prepare(`
  INSERT INTO task (project_id, title, description, creator_id, assignee_id, status, priority,
    due_date, milestone_id, acceptance_criteria, reviewer_id, blocked_reason, clarity_score)
  VALUES (?, ?, ?, ?, ?, ?, ?,
    date('now', ?), ?, ?, ?, ?, ?)
`);

function dayMod(n) {
  return n >= 0 ? `+${n} days` : `${n} days`;
}

function addTask(projectId, title, desc, creator, assignee, status, priority, dueOffsetDays, extra = {}) {
  return insertTask.run(
    projectId, title, desc || null, creator, assignee || null, status, priority,
    dayMod(dueOffsetDays), extra.milestoneId || null, extra.acceptanceCriteria || null,
    extra.reviewerId || null, extra.blockedReason || null, extra.clarityScore ?? 80
  ).lastInsertRowid;
}

// 正常项目任务
const t1 = addTask(normalProjectId, '需求分析与文档', '完成需求分析文档', zhangsan, zhangsan, 'DONE', 'HIGH', '-7');
const t2 = addTask(normalProjectId, '数据库设计', '设计数据表结构', zhangsan, lisi, 'IN_PROGRESS', 'HIGH', '+7', { milestoneId: ms1 });
const t3 = addTask(normalProjectId, '后端 API 开发', '实现 REST API', zhangsan, lisi, 'IN_PROGRESS', 'URGENT', '+14', { milestoneId: ms2, acceptanceCriteria: '所有接口通过测试' });
const t4 = addTask(normalProjectId, '前端页面开发', '实现 Vue 前端', zhangsan, wangwu, 'TODO', 'HIGH', '+21', { milestoneId: ms2 });
const t5 = addTask(normalProjectId, '系统测试', '编写自动化测试', zhangsan, wangwu, 'TODO', 'MEDIUM', '+35');
const t6 = addTask(normalProjectId, '联调部署', 'Docker 部署联调', zhangsan, lisi, 'TODO', 'HIGH', '+40', { milestoneId: ms2 });

// 依赖链: t2 -> t3 -> t4
db.prepare('INSERT INTO task_dependency (task_id, depends_on) VALUES (?, ?)').run(t3, t2);
db.prepare('INSERT INTO task_dependency (task_id, depends_on) VALUES (?, ?)').run(t4, t3);

// 待验收任务
const tReview = addTask(normalProjectId, '接口文档编写', '编写 OpenAPI 文档', zhangsan, wangwu, 'IN_REVIEW', 'HIGH', '+5', {
  acceptanceCriteria: 'Swagger 可访问且覆盖主要接口',
  reviewerId: zhangsan,
});
db.prepare('INSERT INTO task_acceptance (task_id, reviewer_id, status, comment) VALUES (?, ?, ?, ?)').run(
  tReview, zhangsan, 'PENDING', '等待验收'
);

// 返工任务
addTask(normalProjectId, '登录页 UI 优化', '优化登录页样式', zhangsan, wangwu, 'REWORK', 'MEDIUM', '+3', {
  acceptanceCriteria: '符合设计稿',
  reviewerId: zhangsan,
});
db.prepare(`
  INSERT INTO task_acceptance (task_id, reviewer_id, status, comment)
  SELECT id, ?, 'REJECTED', '配色不符合规范' FROM task WHERE title = '登录页 UI 优化'
`).run(zhangsan);

// 子任务清单
db.prepare('INSERT INTO task_checklist (task_id, title, is_required, is_completed, sort_order) VALUES (?, ?, ?, ?, ?)').run(t2, 'ER 图设计', 1, 1, 1);
db.prepare('INSERT INTO task_checklist (task_id, title, is_required, is_completed, sort_order) VALUES (?, ?, ?, ?, ?)').run(t2, '建表 SQL 编写', 1, 0, 2);

// 高风险项目任务
addTask(riskProjectId, '延期任务 A', '已超期未完成', zhangsan, lisi, 'OVERDUE', 'URGENT', '-5');
addTask(riskProjectId, '延期任务 B', '已超期未完成', zhangsan, wangwu, 'OVERDUE', 'HIGH', '-3');
const rt1 = addTask(riskProjectId, '阻塞前置任务', '阻塞链起点', zhangsan, lisi, 'IN_PROGRESS', 'HIGH', '+2');
const rt2 = addTask(riskProjectId, '被阻塞任务', '等待前置完成', zhangsan, wangwu, 'TODO', 'URGENT', '+5', {
  blockedReason: '等待阻塞前置任务完成',
});
db.prepare('INSERT INTO task_dependency (task_id, depends_on) VALUES (?, ?)').run(rt2, rt1);
addTask(riskProjectId, '无负责人任务', '缺少 assignee', zhangsan, null, 'TODO', 'MEDIUM', '+10', { clarityScore: 30 });
addTask(riskProjectId, '长期无更新任务', '7天未更新', zhangsan, lisi, 'TODO', 'LOW', '+20', { clarityScore: 45 });
db.prepare("UPDATE task SET updated_at = datetime('now', '-10 days') WHERE project_id = ? AND title = '长期无更新任务'").run(riskProjectId);

// 归档项目任务
addTask(archivedProjectId, '已完成任务', '归档项目示例', zhangsan, lisi, 'DONE', 'MEDIUM', '-60');
addTask(archivedProjectId, '历史延期任务', '归档时的延期记录', zhangsan, lisi, 'OVERDUE', 'LOW', '-45');

// 评论
db.prepare('INSERT INTO comment (task_id, user_id, content, comment_type) VALUES (?, ?, ?, ?)').run(
  t2, lisi, 'ER 图初稿已完成，请 review', 'progress'
);
db.prepare('INSERT INTO comment (task_id, user_id, content, comment_type) VALUES (?, ?, ?, ?)').run(
  t3, zhangsan, '建议优先完成认证模块', 'decision'
);

// 项目纪要
db.prepare(`
  INSERT INTO project_note (project_id, author_id, title, content, note_type)
  VALUES (?, ?, ?, ?, ?)
`).run(normalProjectId, zhangsan, '项目启动会', '确定分工：张三负责整体，李四后端，王五前端', 'meeting');
db.prepare(`
  INSERT INTO project_note (project_id, author_id, title, content, note_type)
  VALUES (?, ?, ?, ?, ?)
`).run(normalProjectId, lisi, '技术选型决策', '后端 Node.js + SQLite，前端 Vue 3', 'decision');

// 文件与版本
const uploadDir = path.join(__dirname, '../data/uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const fileId = db.prepare(`
  INSERT INTO project_file (project_id, task_id, name, file_type, uploaded_by, status)
  VALUES (?, ?, ?, ?, ?, 'ACTIVE')
`).run(normalProjectId, t1, '需求规格说明书', 'requirement', zhangsan).lastInsertRowid;

const v1Path = path.join(uploadDir, `${fileId}_v1.txt`);
fs.writeFileSync(v1Path, '# 需求规格说明书 v1\n\nTeamFlow 小组协作平台需求文档', 'utf8');
const v1Id = db.prepare(`
  INSERT INTO file_version (file_id, version_number, storage_path, size, mime_type, change_note, uploaded_by)
  VALUES (?, 1, ?, ?, 'text/markdown', '初始版本', ?)
`).run(fileId, v1Path, fs.statSync(v1Path).size, zhangsan).lastInsertRowid;

const v2Path = path.join(uploadDir, `${fileId}_v2.txt`);
fs.writeFileSync(v2Path, '# 需求规格说明书 v2\n\n新增风险智能与事件流需求', 'utf8');
const v2Id = db.prepare(`
  INSERT INTO file_version (file_id, version_number, storage_path, size, mime_type, change_note, uploaded_by)
  VALUES (?, 2, ?, ?, 'text/markdown', '补充风险模块需求', ?)
`).run(fileId, v2Path, fs.statSync(v2Path).size, zhangsan).lastInsertRowid;

db.prepare('UPDATE project_file SET current_version_id = ? WHERE id = ?').run(v2Id, fileId);

// 通知规则示例
db.prepare(`
  INSERT INTO notification_rule (project_id, name, rule_config, enabled)
  VALUES (?, ?, ?, 1)
`).run(normalProjectId, '临近截止提醒', JSON.stringify({
  when: { entity: 'task', conditions: [{ field: 'due_date', operator: 'within_hours', value: 24 }] },
  then: [{ action: 'notify', targets: ['assignee'] }],
}));

// 事件流
const events = [
  { projectId: normalProjectId, actorId: zhangsan, entityType: 'project', entityId: normalProjectId, eventType: 'PROJECT_CREATED', payload: { name: 'TeamFlow 协作平台' } },
  { projectId: normalProjectId, actorId: zhangsan, entityType: 'milestone', entityId: ms1, eventType: 'MILESTONE_CREATED', payload: { name: '需求与设计' } },
  { projectId: normalProjectId, actorId: lisi, entityType: 'task', entityId: t2, eventType: 'TASK_STATUS_CHANGED', payload: { status: 'IN_PROGRESS' } },
  { projectId: normalProjectId, actorId: wangwu, entityType: 'task', entityId: tReview, eventType: 'TASK_SUBMITTED_REVIEW', payload: {} },
  { projectId: riskProjectId, actorId: zhangsan, entityType: 'project', entityId: riskProjectId, eventType: 'PROJECT_CREATED', payload: { name: '高风险演示项目' } },
];
for (const e of events) recordActivityEvent(e);

// 任务关注人
db.prepare('INSERT INTO task_watcher (task_id, user_id) VALUES (?, ?)').run(t3, zhangsan);
db.prepare('INSERT INTO task_watcher (task_id, user_id) VALUES (?, ?)').run(t3, zhaoliu);

console.log('Seed complete!');
console.log('Demo accounts (password: 123456):');
console.log('  admin     - 系统管理员');
console.log('  zhangsan  - 项目负责人（含 3 个演示项目）');
console.log('  lisi      - 后端开发 / 普通成员');
console.log('  wangwu    - 前端开发 / 普通成员');
console.log('  zhaoliu   - 观察者');
console.log('');
console.log('Projects:');
console.log('  1. TeamFlow 协作平台 (正常)');
console.log('  2. 高风险演示项目');
console.log('  3. 已归档演示项目');
