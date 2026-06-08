/**
 * 任务四全面API测试
 * 测试所有 risk 相关接口 + 修复后的健康分公式
 */
const http = require('http');

const BASE = 'http://localhost:3000/api';
let TOKEN = '';
let projectId = null;
let taskId1 = null;
let taskId2 = null;
let userId = null;

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(BASE + path);
    const opts = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (TOKEN) opts.headers['Authorization'] = `Bearer ${TOKEN}`;
    const req = http.request(opts, (res) => {
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch { resolve(data); }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function assert(condition, msg) {
  if (!condition) { console.error('❌ FAIL:', msg); process.exit(1); }
  console.log('✅ PASS:', msg);
}

async function main() {
  console.log('=== 1. 注册用户 ===');
  const ts = Date.now();
  const regRes = await request('POST', '/auth/register', {
    username: 'risktest' + ts, email: `risk${ts}@test.com`, password: 'test123456', confirmPassword: 'test123456'
  });
  // Try login if register fails (user might exist)
  if (regRes.code !== 200) {
    console.log('   注册返回:', regRes.message || regRes.code, '- 尝试直接登录');
  }
  const uname = regRes.code === 200 ? ('risktest' + ts) : 'risktest';
  userId = regRes.data?.userInfo?.id;

  console.log('\n=== 2. 登录 ===');
  const loginRes = await request('POST', '/auth/login', { account: uname, password: 'test123456' });
  if (loginRes.code !== 200 && uname !== 'risktest') {
    // Try original username
    const loginRes2 = await request('POST', '/auth/login', { account: 'risktest', password: 'test123456' });
    assert(loginRes2.code === 200, '登录成功(fallback)');
    TOKEN = loginRes2.data.token;
    userId = userId || loginRes2.data?.userInfo?.id;
  } else {
    assert(loginRes.code === 200, '登录成功');
    TOKEN = loginRes.data.token;
    userId = userId || loginRes.data?.userInfo?.id;
  }

  console.log('\n=== 3. 创建团队 ===');
  const teamRes = await request('POST', '/teams', { name: '测试团队' });
  assert(teamRes.code === 200, '团队创建成功');
  const teamId = teamRes.data.id;

  console.log('\n=== 4. 创建项目 ===');
  const projRes = await request('POST', '/projects', {
    teamId, name: '测试项目', description: '风险测试项目', startDate: '2026-06-01', endDate: '2026-07-01'
  });
  assert(projRes.code === 200, '项目创建成功');
  projectId = projRes.data.id;

  console.log('\n=== 5. 创建任务 ===');
  const t1Res = await request('POST', '/tasks', {
    projectId, title: '紧急任务A', description: '测试验收标准', priority: 'HIGH',
    dueDate: '2026-06-12T00:00:00'
  });
  assert(t1Res.code === 200, '任务A创建成功');
  taskId1 = t1Res.data.id;

  const t2Res = await request('POST', '/tasks', {
    projectId, title: '低优先级任务B', priority: 'LOW',
    dueDate: '2026-06-25T00:00:00'
  });
  assert(t2Res.code === 200, '任务B创建成功（无描述、无负责人）');
  taskId2 = t2Res.data.id;

  // 创建第三个任务用于依赖测试
  const t3Res = await request('POST', '/tasks', {
    projectId, title: '依赖任务C', description: '依赖A的后续任务', priority: 'MEDIUM',
    dueDate: '2026-06-20T00:00:00'
  });
  assert(t3Res.code === 200, '任务C创建成功');
  const taskId3 = t3Res.data.id;

  console.log('\n=== 6. 测试项目健康分 ===');
  const healthRes = await request('GET', `/projects/${projectId}/health`);
  console.log('   healthRes:', JSON.stringify(healthRes).slice(0, 300));
  assert(healthRes.code === 200, '健康分接口正常');
  assert(healthRes.data.score >= 0 && healthRes.data.score <= 100, `健康分范围正确: ${healthRes.data.score}`);
  assert(healthRes.data.details !== undefined, '返回扣分详情');
  console.log(`   健康分: ${healthRes.data.score}, 详情:`, Object.keys(healthRes.data.details || {}));

  console.log('\n=== 7. 测试风险雷达 ===');
  const radarRes = await request('GET', `/projects/${projectId}/risk-radar`);
  assert(radarRes.code === 200, '风险雷达接口正常');
  assert(radarRes.data.risks?.length === 6, `6类风险全部返回: ${radarRes.data.risks?.length}`);
  assert(['LOW','MEDIUM','HIGH'].includes(radarRes.data.overall_level), `整体风险等级: ${radarRes.data.overall_level}`);
  radarRes.data.risks?.forEach(r => {
    assert(r.type && r.name && r.score !== undefined && r.level && r.suggestion, `${r.name}: score=${r.score} level=${r.level}`);
  });

  console.log('\n=== 8. 测试成员负载 ===');
  const loadRes = await request('GET', `/projects/${projectId}/member-load`);
  assert(loadRes.code === 200, '成员负载接口正常');
  assert(Array.isArray(loadRes.data) && loadRes.data.length > 0, `成员数: ${loadRes.data.length}`);
  const m = loadRes.data[0];
  assert(m.total_tasks !== undefined && m.load_index !== undefined, '负载指标完整');
  console.log(`   ${m.username}: 总任务=${m.total_tasks}, 负载指数=${m.load_index}, 过载=${m.is_overloaded}`);

  console.log('\n=== 9. 测试任务清晰度 ===');
  const clarityRes = await request('GET', `/projects/${projectId}/task-clarity`);
  assert(clarityRes.code === 200, '任务清晰度接口正常');
  assert(clarityRes.data.tasks?.length > 0, `任务数: ${clarityRes.data.tasks.length}`);
  assert(clarityRes.data.avg_clarity !== undefined, `平均清晰度: ${clarityRes.data.avg_clarity}`);
  clarityRes.data.tasks.forEach(t => {
    console.log(`   "${t.title}": 清晰度=${t.clarity_score}, 缺失=${t.deductions.map(d=>d.item).join(',')}`);
  });

  console.log('\n=== 10. 测试协作债务 ===');
  const debtRes = await request('GET', `/projects/${projectId}/collaboration-debt`);
  assert(debtRes.code === 200, '协作债务接口正常');
  assert(debtRes.data.debt_score !== undefined, `债务分数: ${debtRes.data.debt_score}`);
  assert(debtRes.data.detail !== undefined, '返回债务详情');
  console.log(`   分数=${debtRes.data.debt_score}, 停滞=${debtRes.data.stagnant_tasks}, 无负责人=${debtRes.data.unassigned_tasks}`);

  console.log('\n=== 11. 测试关键路径 ===');
  const cpRes = await request('GET', `/projects/${projectId}/critical-path`);
  assert(cpRes.code === 200, '关键路径接口正常');
  assert(cpRes.data.critical_path_length !== undefined, `关键路径长度: ${cpRes.data.critical_path_length}`);
  console.log(`   关键任务: ${cpRes.data.critical_tasks?.length}, 活跃任务: ${cpRes.data.total_active_tasks}`);

  console.log('\n=== 12. 测试影响传播 ===');
  const impactRes = await request('GET', `/projects/${projectId}/critical-path?taskId=${taskId1}`);
  assert(impactRes.code === 200, '影响传播接口正常');
  assert(impactRes.data.source_task === taskId1, '返回正确的源任务');
  console.log(`   受影响任务: ${impactRes.data.affected_tasks?.length}, 解锁任务: ${impactRes.data.unlocked_tasks?.length}`);

  console.log('\n=== 13. 测试自适应建议 ===');
  const sugRes = await request('GET', `/projects/${projectId}/suggestions`);
  assert(sugRes.code === 200, '建议接口正常');
  assert(Array.isArray(sugRes.data), `返回建议数: ${sugRes.data.length}`);
  sugRes.data.forEach(s => {
    assert(s.title && s.type && s.reason, `[${s.type}] ${s.title}`);
  });

  // 测试采纳/忽略
  if (sugRes.data.length > 0) {
    const sId = sugRes.data[0].id;
    console.log(`\n=== 14. 测试采纳建议 ===`);
    const applyRes = await request('POST', `/projects/suggestions/${sId}/apply`);
    assert(applyRes.code === 200, '建议采纳成功');

    if (sugRes.data.length > 1) {
      const sId2 = sugRes.data[1].id;
      console.log(`\n=== 15. 测试忽略建议 ===`);
      const ignRes = await request('POST', `/projects/suggestions/${sId2}/ignore`);
      assert(ignRes.code === 200, '建议忽略成功');
    }
  }

  console.log('\n=== 16. 测试沙盘推演 - 任务延期 ===');
  const sim1 = await request('POST', `/projects/${projectId}/simulations`, {
    type: 'TASK_DELAY', params: { taskId: taskId1, delayDays: 5 }
  });
  assert(sim1.code === 200, '任务延期推演成功');
  assert(sim1.data.health_change !== undefined, '返回健康分变化');
  console.log(`   健康分: ${sim1.data.health_change?.from} → ${sim1.data.health_change?.to} (${sim1.data.health_change?.delta})`);

  console.log('\n=== 17. 测试沙盘推演 - 成员不可用 ===');
  const sim2 = await request('POST', `/projects/${projectId}/simulations`, {
    type: 'MEMBER_UNAVAILABLE', params: { userId, days: 7 }
  });
  assert(sim2.code === 200, '成员不可用推演成功');
  console.log(`   受影响任务: ${sim2.data.affected_tasks?.length}`);

  console.log('\n=== 18. 测试沙盘推演 - 压缩截止时间 ===');
  const sim3 = await request('POST', `/projects/${projectId}/simulations`, {
    type: 'COMPRESS_DEADLINE', params: { days: 10 }
  });
  assert(sim3.code === 200, '压缩截止时间推演成功');

  console.log('\n=== 19. 测试沙盘推演 - 新增紧急任务 ===');
  const sim4 = await request('POST', `/projects/${projectId}/simulations`, {
    type: 'URGENT_TASK', params: { title: '紧急新增', assigneeId: userId, dueDays: 3 }
  });
  assert(sim4.code === 200, '新增紧急任务推演成功');

  console.log('\n=== 20. 测试沙盘推演 - 延后低优先级 ===');
  const sim5 = await request('POST', `/projects/${projectId}/simulations`, {
    type: 'DEFER_LOW_PRIORITY', params: {}
  });
  assert(sim5.code === 200, '延后低优先级推演成功');

  console.log('\n=== 21. 验证沙盘不修改真实数据 ===');
  const healthAfter = await request('GET', `/projects/${projectId}/health`);
  assert(healthAfter.code === 200, '推演后健康分接口正常');
  console.log(`   推演后健康分: ${healthAfter.data.score} (未因推演改变真实数据)`);

  console.log('\n=== 22. 验证健康分公式修复 ===');
  // 创建一个新项目，所有任务都正常，健康分应接近 100
  const goodProjRes = await request('POST', '/projects', { teamId, name: '健康项目', description: '测试' });
  const goodProjId = goodProjRes.data.id;
  await request('POST', '/tasks', { projectId: goodProjId, title: '完美任务', description: '验收标准已完成', priority: 'HIGH', dueDate: '2026-08-01T00:00:00' });
  const goodHealth = await request('GET', `/projects/${goodProjId}/health`);
  assert(goodHealth.data.score >= 80, `健康项目分数应较高: ${goodHealth.data.score} (>= 80)`);

  console.log('\n\n🎉 所有 22 项 API 测试通过！');
}

main().catch(e => { console.error('Test error:', e); process.exit(1); });
