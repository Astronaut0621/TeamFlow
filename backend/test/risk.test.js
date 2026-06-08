const db = require('../src/db');
const risk = require('../src/utils/risk');

// Seed
const uid = db.prepare("INSERT INTO user (username,email,password) VALUES ('test4','t4@t.com','x')").run().lastInsertRowid;
const tid = db.prepare("INSERT INTO team (name,owner_id) VALUES ('team4',?)").run(uid).lastInsertRowid;
db.prepare("INSERT INTO team_member (team_id,user_id,role) VALUES (?,?,'owner')").run(tid, uid);
const pid = db.prepare("INSERT INTO project (team_id,name,owner_id) VALUES (?,'proj4',?)").run(tid, uid).lastInsertRowid;
db.prepare("INSERT INTO project_member (project_id,user_id,role) VALUES (?,?,'leader')").run(pid, uid);
db.prepare("INSERT INTO task (project_id,title,creator_id,assignee_id,status,priority) VALUES (?,?,?,?, 'TODO','HIGH')").run(pid, 'Task A', uid, uid);
db.prepare("INSERT INTO task (project_id,title,creator_id,status,priority,due_date) VALUES (?,?,?,?, 'LOW','2026-06-10')").run(pid, 'Task B', uid, 'URGENT');

console.log('=== Health Score ===');
console.log(JSON.stringify(risk.calcHealthScore(pid), null, 2));

console.log('\n=== Risk Radar ===');
const radar = risk.calcRiskRadar(pid);
console.log('Overall:', radar.overall_level, '| Risks:', radar.risks.length);
radar.risks.forEach(r => console.log(`  ${r.name}: ${r.score} (${r.level})`));

console.log('\n=== Member Load ===');
console.log(JSON.stringify(risk.calcMemberLoadList(pid), null, 2));

console.log('\n=== Collaboration Debt ===');
console.log(JSON.stringify(risk.calcCollaborationDebt(pid), null, 2));

console.log('\n=== Critical Path ===');
console.log(JSON.stringify(risk.calcCriticalPath(pid), null, 2));

console.log('\n=== Task Clarity ===');
console.log(JSON.stringify(risk.getProjectTasksClarity(pid), null, 2));

console.log('\n=== Suggestions ===');
const suggestions = risk.generateSuggestions(pid);
console.log(`Total: ${suggestions.length}`);
suggestions.forEach(s => console.log(`  [${s.type}] ${s.title}`));

console.log('\n=== Simulation ===');
const simResult = risk.runSimulation(pid, { type: 'COMPRESS_DEADLINE', params: { days: 7 } });
console.log(JSON.stringify(simResult, null, 2));

// Cleanup
db.prepare('DELETE FROM task WHERE project_id=?').run(pid);
db.prepare('DELETE FROM project_member WHERE project_id=?').run(pid);
db.prepare('DELETE FROM project WHERE id=?').run(pid);
db.prepare('DELETE FROM team_member WHERE team_id=?').run(tid);
db.prepare('DELETE FROM team WHERE id=?').run(tid);
db.prepare('DELETE FROM user WHERE id=?').run(uid);
db.prepare('DELETE FROM risk_snapshot WHERE project_id=?').run(pid);
db.prepare('DELETE FROM collaboration_debt_snapshot WHERE project_id=?').run(pid);
db.prepare('DELETE FROM suggestion WHERE project_id=?').run(pid);

console.log('\n✅ All risk module functions passed!');
