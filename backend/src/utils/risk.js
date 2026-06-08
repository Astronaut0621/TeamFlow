const db = require('../db');

// ============================================================
// 1. 项目健康分
// ============================================================
function calcHealthScore(projectId) {
  const tasks = db.prepare('SELECT * FROM task WHERE project_id = ?').all(projectId);
  const total = tasks.length;
  if (total === 0) return { score: 100, details: {} };

  const now = Date.now();
  const sevenDaysAgo = new Date(now - 7 * 86400000).toISOString();

  const overdue = tasks.filter(t => t.status === 'OVERDUE');
  const blocked = tasks.filter(t => {
    return db.prepare(`SELECT COUNT(*) AS c FROM task_dependency td
      JOIN task dep ON dep.id = td.depends_on
      WHERE td.task_id = ? AND dep.status != 'DONE'`).get(t.id).c > 0;
  });
  const stagnant = tasks.filter(t =>
    t.status !== 'DONE' && t.status !== 'CANCELLED' && t.updated_at < sevenDaysAgo
  );
  const nearDeadline = tasks.filter(t => {
    if (!t.due_date || t.status === 'DONE' || t.status === 'CANCELLED') return false;
    const diff = new Date(t.due_date).getTime() - now;
    return diff > 0 && diff <= 3 * 86400000;
  });
  const unverified = tasks.filter(t => t.status === 'DONE' && !t.description);

  const overdueRatio = overdue.length / total;
  const blockedRatio = blocked.length / total;
  const stagnantRatio = stagnant.length / total;
  const deadlineRatio = nearDeadline.length / total;
  const unverifiedRatio = unverified.length / total;
  const loadImbalance = calcLoadImbalance(projectId);

  const score = Math.max(0, Math.round(
    100
    - overdueRatio * 25
    - blockedRatio * 20
    - stagnantRatio * 15
    - loadImbalance * 15
    - deadlineRatio * 15
    - unverifiedRatio * 10
  ));

  return {
    score,
    details: {
      overdue_ratio: r10(overdueRatio),
      blocked_ratio: r10(blockedRatio),
      stagnant_ratio: r10(stagnantRatio),
      load_imbalance: r10(loadImbalance),
      deadline_ratio: r10(deadlineRatio),
      unverified_ratio: r10(unverifiedRatio),
      overdue_tasks: overdue.map(t => ({ id: t.id, title: t.title })),
      blocked_tasks: blocked.map(t => ({ id: t.id, title: t.title })),
      stagnant_tasks: stagnant.map(t => ({ id: t.id, title: t.title })),
      near_deadline_tasks: nearDeadline.map(t => ({ id: t.id, title: t.title })),
      unverified_tasks: unverified.map(t => ({ id: t.id, title: t.title })),
    },
  };
}

function r10(v) { return Math.round(v * 1000) / 10; }

function calcLoadImbalance(projectId) {
  const members = db.prepare(`
    SELECT pm.user_id, COUNT(t.id) AS task_count
    FROM project_member pm
    LEFT JOIN task t ON t.assignee_id = pm.user_id AND t.project_id = ? AND t.status NOT IN ('DONE','CANCELLED')
    WHERE pm.project_id = ?
    GROUP BY pm.user_id
  `).all(projectId, projectId);
  if (members.length <= 1) return 0;
  const counts = members.map(m => m.task_count);
  const avg = counts.reduce((a, b) => a + b, 0) / counts.length;
  if (avg === 0) return 0;
  const variance = counts.reduce((s, c) => s + Math.pow(c - avg, 2), 0) / counts.length;
  return Math.min(1, Math.sqrt(variance) / avg);
}

function saveRiskSnapshot(projectId, hr) {
  db.prepare(`INSERT INTO risk_snapshot (project_id,health_score,overdue_ratio,blocked_ratio,stagnant_ratio,load_imbalance,deadline_ratio,unverified_ratio,risk_radar) VALUES (?,?,?,?,?,?,?,?,?)`).run(
    projectId, hr.score,
    hr.details.overdue_ratio||0, hr.details.blocked_ratio||0, hr.details.stagnant_ratio||0,
    hr.details.load_imbalance||0, hr.details.deadline_ratio||0, hr.details.unverified_ratio||0,
    JSON.stringify(hr.details)
  );
}

// ============================================================
// 2. 协作风险雷达（6类）
// ============================================================
function calcRiskRadar(projectId) {
  const tasks = db.prepare('SELECT * FROM task WHERE project_id = ?').all(projectId);
  const total = tasks.length;
  if (total === 0) return { risks: [], overall_level: 'LOW' };

  const now = Date.now();
  const sevenDaysAgo = new Date(now - 7 * 86400000).toISOString();

  // 时间风险
  const nearDL = tasks.filter(t => {
    if (!t.due_date || t.status === 'DONE' || t.status === 'CANCELLED') return false;
    const diff = new Date(t.due_date).getTime() - now;
    return diff > 0 && diff <= 3 * 86400000;
  });
  const overdueT = tasks.filter(t => t.status === 'OVERDUE');
  const timeTasks = [...nearDL, ...overdueT];

  // 阻塞风险
  const blockedT = tasks.filter(t =>
    db.prepare(`SELECT COUNT(*) AS c FROM task_dependency td JOIN task dep ON dep.id=td.depends_on WHERE td.task_id=? AND dep.status!='DONE'`).get(t.id).c > 0
  );

  // 负载风险
  const memberLoads = calcMemberLoadList(projectId);
  const overloaded = memberLoads.filter(m => m.load_index >= 15);

  // 沟通风险
  const unanswered = db.prepare(`
    SELECT c.task_id, t.assignee_id
    FROM comment c JOIN task t ON t.id=c.task_id
    WHERE t.project_id=? AND t.status NOT IN ('DONE','CANCELLED')
    GROUP BY c.task_id HAVING MAX(c.created_at) < ?
  `).all(projectId, sevenDaysAgo);

  // 质量风险
  const lowClarity = tasks.filter(t => calcTaskClarity(t).score < 60);

  // 活跃风险
  const lastUpdate = db.prepare('SELECT MAX(updated_at) AS latest FROM task WHERE project_id = ?').get(projectId);
  const isStagnant = lastUpdate?.latest && new Date(lastUpdate.latest) < new Date(sevenDaysAgo);

  const risks = [
    mkRisk('TIME','时间风险', timeTasks.map(t=>({id:t.id,title:t.title,reason:t.status==='OVERDUE'?'已延期':'临近截止'})), total, timeTasks.length, 150,
      '建议重新评估延期任务的截止时间，或增加人力资源'),
    mkBlockedRisk('BLOCKED','阻塞风险', blockedT, total),
    {
      type:'LOAD', name:'负载风险',
      score: Math.min(100, overloaded.length>0 ? Math.round((overloaded.length/memberLoads.length)*150) : 0),
      level: 'LOW',
      sources: overloaded.map(m=>({user_id:m.user_id,username:m.username,reason:`负载指数${m.load_index}`})),
      tasks: overloaded.flatMap(m=>m.task_ids||[]),
      members: overloaded.map(m=>m.user_id),
      suggestion: '建议重新分配过载成员的任务',
    },
    mkRisk('COMMUNICATION','沟通风险', unanswered.map(c=>({task_id:c.task_id,reason:'评论长期未回复'})), total, unanswered.length, 200,
      '建议及时回复未处理的问题和评论'),
    mkRisk('QUALITY','质量风险', lowClarity.map(t=>({id:t.id,title:t.title,reason:`清晰度仅${calcTaskClarity(t).score}分`})), total, lowClarity.length, 150,
      '建议补充缺失的任务描述、验收标准和负责人'),
    {
      type:'ACTIVITY', name:'活跃风险',
      score: isStagnant ? 80 : 0,
      level: 'LOW',
      sources: isStagnant ? [{reason:'项目近7天无任务更新'}] : [],
      tasks: [], members: [],
      suggestion: isStagnant ? '项目活跃度过低，建议推进任务或召开项目会议' : '项目活跃度正常',
    },
  ];

  risks.forEach(r => r.level = riskLevel(r.score));
  const maxScore = Math.max(...risks.map(r=>r.score), 0);

  return { risks, overall_level: riskLevel(maxScore) };
}

function mkRisk(type, name, sources, total, count, factor, suggestion) {
  const score = Math.min(100, Math.round((count / total) * factor));
  return { type, name, score, level: riskLevel(score), sources, tasks: sources.map(s=>s.id||s.task_id).filter(Boolean), members: [], suggestion };
}

function mkBlockedRisk(type, name, tasks, total) {
  const score = Math.min(100, Math.round((tasks.length / total) * 200));
  return {
    type, name, score, level: riskLevel(score),
    sources: tasks.map(t => {
      const blockedBy = db.prepare('SELECT depends_on FROM task_dependency WHERE task_id=?').all(t.id)
        .filter(d => db.prepare("SELECT status FROM task WHERE id=?").get(d.depends_on)?.status !== 'DONE').map(d=>d.depends_on);
      return { id: t.id, title: t.title, reason: '存在未完成的前置任务', blocked_by: blockedBy };
    }),
    tasks: tasks.map(t=>t.id),
    members: [...new Set(tasks.filter(t=>t.assignee_id).map(t=>t.assignee_id))],
    suggestion: '建议优先处理关键路径上的阻塞任务',
  };
}

function riskLevel(score) {
  if (score >= 70) return 'HIGH';
  if (score >= 40) return 'MEDIUM';
  return 'LOW';
}

// ============================================================
// 3. 成员负载画像
// ============================================================
function calcMemberLoadList(projectId) {
  const members = db.prepare(`
    SELECT pm.user_id, u.username FROM project_member pm JOIN user u ON u.id=pm.user_id WHERE pm.project_id=?
  `).all(projectId);

  return members.map(m => {
    const tasks = db.prepare('SELECT t.*, (SELECT COUNT(*) FROM comment WHERE task_id=t.id) AS comment_count FROM task t WHERE t.assignee_id=? AND t.project_id=?').all(m.user_id, projectId);
    const todo = tasks.filter(t=>t.status==='TODO').length;
    const inProgress = tasks.filter(t=>t.status==='IN_PROGRESS').length;
    const urgent = tasks.filter(t=>t.priority==='URGENT'||t.priority==='HIGH').length;
    const nearDeadline = tasks.filter(t=>{
      if(!t.due_date||t.status==='DONE'||t.status==='CANCELLED') return false;
      return new Date(t.due_date).getTime()-Date.now()<=3*86400000;
    }).length;
    const overdue = tasks.filter(t=>t.status==='OVERDUE').length;
    const done = tasks.filter(t=>t.status==='DONE').length;
    const blocked = tasks.filter(t=>db.prepare(`SELECT COUNT(*) AS c FROM task_dependency td JOIN task dep ON dep.id=td.depends_on WHERE td.task_id=? AND dep.status!='DONE'`).get(t.id).c>0).length;

    const totalComments = db.prepare('SELECT COUNT(*) AS c FROM comment WHERE user_id=? AND task_id IN (SELECT id FROM task WHERE project_id=?)').get(m.user_id, projectId).c;
    const projComments = db.prepare('SELECT COUNT(*) AS c FROM comment WHERE task_id IN (SELECT id FROM task WHERE project_id=?)').get(projectId).c;
    const commentEngagement = projComments>0 ? Math.round((totalComments/projComments)*100) : 0;

    const completedTasks = tasks.filter(t=>t.status==='DONE'&&t.completed_at&&t.created_at);
    const avgDuration = completedTasks.length>0
      ? Math.round(completedTasks.reduce((s,t)=>s+(new Date(t.completed_at)-new Date(t.created_at))/3600000,0)/completedTasks.length)
      : 0;

    const loadIndex = todo*1 + inProgress*2 + urgent*3 + nearDeadline*4 + overdue*5;

    return {
      user_id: m.user_id, username: m.username, total_tasks: tasks.length,
      todo, in_progress: inProgress, urgent, near_deadline: nearDeadline,
      overdue, blocked, done,
      avg_duration_hours: avgDuration,
      comment_engagement: commentEngagement,
      acceptance_rate: tasks.length>0 ? Math.round((done/tasks.length)*100) : 0,
      load_index: loadIndex,
      task_ids: tasks.filter(t=>t.status!=='DONE'&&t.status!=='CANCELLED').map(t=>t.id),
      is_overloaded: loadIndex >= 15,
    };
  });
}

// ============================================================
// 4. 任务清晰度检测
// ============================================================
function calcTaskClarity(task) {
  let score = 100;
  const deductions = [];
  if (!task.description || task.description.trim().length === 0) { score -= 20; deductions.push({item:'无描述',deduction:20}); }
  if (!task.assignee_id) { score -= 25; deductions.push({item:'无负责人',deduction:25}); }
  if (!task.due_date) { score -= 20; deductions.push({item:'无截止时间',deduction:20}); }
  if (!task.description || (!task.description.includes('验收') && !task.description.includes('标准') && !task.description.includes('完成条件'))) {
    score -= 20; deductions.push({item:'无验收标准',deduction:20});
  }
  if (!task.priority || task.priority === 'MEDIUM') { score -= 10; deductions.push({item:'无明确优先级',deduction:10}); }
  if (!task.title || task.title.trim().length < 4) { score -= 5; deductions.push({item:'标题过短',deduction:5}); }
  return { score: Math.max(0, score), deductions };
}

function getProjectTasksClarity(projectId) {
  return db.prepare('SELECT * FROM task WHERE project_id = ?').all(projectId).map(t => {
    const c = calcTaskClarity(t);
    return { id:t.id, title:t.title, clarity_score:c.score, deductions:c.deductions, assignee_id:t.assignee_id, status:t.status };
  });
}

// ============================================================
// 5. 协作债务模型
// ============================================================
function calcCollaborationDebt(projectId) {
  const tasks = db.prepare('SELECT * FROM task WHERE project_id = ?').all(projectId);
  const sevenDaysAgo = new Date(Date.now()-7*86400000).toISOString();

  const stagnant = tasks.filter(t=>t.status!=='DONE'&&t.status!=='CANCELLED'&&t.updated_at<sevenDaysAgo);
  const unanswered = db.prepare(`
    SELECT c.task_id FROM comment c JOIN task t ON t.id=c.task_id AND t.project_id=?
    WHERE c.created_at<? AND (t.assignee_id IS NULL OR c.user_id!=t.assignee_id)
    AND NOT EXISTS (SELECT 1 FROM comment c2 WHERE c2.task_id=c.task_id AND c2.created_at>c.created_at AND (t.assignee_id IS NULL OR c2.user_id=t.assignee_id))
    GROUP BY c.task_id
  `).all(projectId, sevenDaysAgo);
  const unassigned = tasks.filter(t=>!t.assignee_id&&t.status!=='DONE'&&t.status!=='CANCELLED');
  const blockedUnhandled = tasks.filter(t=>{
    if(t.status==='DONE'||t.status==='CANCELLED') return false;
    return db.prepare(`SELECT COUNT(*) AS c FROM task_dependency td JOIN task dep ON dep.id=td.depends_on WHERE td.task_id=? AND dep.status!='DONE'`).get(t.id).c>0;
  });
  const missingDeliverables = tasks.filter(t=>t.status==='DONE'&&(!t.description||t.description.trim().length<10));

  const debtScore = stagnant.length*2 + unanswered.length*2 + unassigned.length*3 + blockedUnhandled.length*4 + missingDeliverables.length*3;

  const result = {
    debt_score: debtScore,
    stagnant_tasks: stagnant.length, unanswered_questions: unanswered.length,
    unassigned_tasks: unassigned.length, blocked_unhandled: blockedUnhandled.length,
    missing_deliverables: missingDeliverables.length,
    detail: {
      stagnant: stagnant.map(t=>({id:t.id,title:t.title,last_update:t.updated_at})),
      unanswered: unanswered.map(u=>({task_id:u.task_id})),
      unassigned: unassigned.map(t=>({id:t.id,title:t.title})),
      blocked_unhandled: blockedUnhandled.map(t=>({id:t.id,title:t.title})),
      missing_deliverables: missingDeliverables.map(t=>({id:t.id,title:t.title})),
    },
  };
  return result;
}

function saveDebtSnapshot(projectId, dr) {
  db.prepare('INSERT INTO collaboration_debt_snapshot (project_id,debt_score,stagnant_tasks,unanswered_questions,unassigned_tasks,blocked_unhandled,missing_deliverables,detail) VALUES (?,?,?,?,?,?,?,?)').run(
    projectId, dr.debt_score, dr.stagnant_tasks, dr.unanswered_questions, dr.unassigned_tasks, dr.blocked_unhandled, dr.missing_deliverables, JSON.stringify(dr.detail)
  );
}

// ============================================================
// 6. 关键路径与影响传播
// ============================================================
function calcCriticalPath(projectId) {
  const tasks = db.prepare("SELECT * FROM task WHERE project_id=? AND status NOT IN ('DONE','CANCELLED')").all(projectId);
  const deps = db.prepare(`SELECT td.task_id, td.depends_on FROM task_dependency td
    JOIN task t1 ON t1.id=td.task_id JOIN task t2 ON t2.id=td.depends_on
    WHERE t1.project_id=?`).all(projectId);

  const taskSet = new Set(tasks.map(t=>t.id));
  const adj = new Map(tasks.map(t=>[t.id,[]]));
  const inDeg = new Map(tasks.map(t=>[t.id,0]));

  for(const d of deps) {
    if(taskSet.has(d.task_id) && taskSet.has(d.depends_on)) {
      adj.get(d.depends_on).push(d.task_id);
      inDeg.set(d.task_id,(inDeg.get(d.task_id)||0)+1);
    }
  }

  const dist = new Map(tasks.map(t=>[t.id,1]));
  const queue = [];
  for(const [id,deg] of inDeg) if(deg===0) queue.push(id);

  while(queue.length>0) {
    const node = queue.shift();
    for(const next of (adj.get(node)||[])) {
      dist.set(next, Math.max(dist.get(next), dist.get(node)+1));
      inDeg.set(next, inDeg.get(next)-1);
      if(inDeg.get(next)===0) queue.push(next);
    }
  }

  const maxDist = Math.max(...dist.values(),0);
  const critical = new Set();
  for(const [id,d] of dist) if(d>=maxDist-1) critical.add(id);

  // Trace back predecessors
  const depMap = new Map();
  for(const d of deps) { if(!depMap.has(d.task_id)) depMap.set(d.task_id,[]); depMap.get(d.task_id).push(d.depends_on); }
  function traceBack(id) {
    for(const p of (depMap.get(id)||[])) {
      if(!critical.has(p)&&taskSet.has(p)) { critical.add(p); traceBack(p); }
    }
  }
  [...critical].forEach(id=>traceBack(id));

  return {
    critical_tasks: tasks.filter(t=>critical.has(t.id)).map(t=>({id:t.id,title:t.title,status:t.status,priority:t.priority,due_date:t.due_date,assignee_id:t.assignee_id})),
    critical_path_length: maxDist,
    total_active_tasks: tasks.length,
  };
}

function calcImpactSpread(projectId, taskId) {
  const tasks = db.prepare("SELECT * FROM task WHERE project_id=? AND status NOT IN ('DONE','CANCELLED')").all(projectId);
  const deps = db.prepare('SELECT td.task_id, td.depends_on FROM task_dependency td JOIN task t ON t.id=td.task_id WHERE t.project_id=?').all(projectId);

  const forward = new Map();
  for(const d of deps) { if(!forward.has(d.depends_on)) forward.set(d.depends_on,[]); forward.get(d.depends_on).push(d.task_id); }

  const visited = new Set([taskId]);
  const q = [taskId];
  while(q.length>0) { const c=q.shift(); for(const s of (forward.get(c)||[])) if(!visited.has(s)){visited.add(s);q.push(s);} }

  const affected = tasks.filter(t=>visited.has(t.id)&&t.id!==taskId);
  const unlockedTasks = db.prepare('SELECT td.task_id FROM task_dependency td WHERE td.depends_on=?').all(taskId)
    .map(td=>{
      const rem = db.prepare(`SELECT COUNT(*) AS c FROM task_dependency td2 JOIN task t ON t.id=td2.depends_on AND t.status!='DONE' WHERE td2.task_id=? AND td2.depends_on!=?`).get(td.task_id,taskId);
      if(rem.c===0) { const t=db.prepare('SELECT id,title,status FROM task WHERE id=?').get(td.task_id); if(t&&t.status!=='DONE') return t; }
      return null;
    }).filter(Boolean);

  return {
    source_task: taskId,
    affected_tasks: affected.map(t=>({id:t.id,title:t.title,status:t.status,assignee_id:t.assignee_id})),
    affected_members: [...new Set(affected.filter(t=>t.assignee_id).map(t=>t.assignee_id))],
    unlocked_tasks: unlockedTasks,
  };
}

// ============================================================
// 7. 自适应任务编排建议
// ============================================================
function generateSuggestions(projectId) {
  const tasks = db.prepare("SELECT * FROM task WHERE project_id=? AND status NOT IN ('DONE','CANCELLED')").all(projectId);
  const sevenDaysAgo = new Date(Date.now()-7*86400000).toISOString();
  const suggestions = [];

  // 无负责人
  tasks.filter(t=>!t.assignee_id).forEach(t=>{
    suggestions.push({type:'REASSIGN',title:`为任务「${t.title}」分配负责人`,reason:'该任务尚无负责人',affected_tasks:[t.id],affected_members:[],action_data:JSON.stringify({task_id:t.id,action:'assign'})});
  });

  // 延期
  tasks.filter(t=>t.status==='OVERDUE').forEach(t=>{
    suggestions.push({type:'ADJUST_DEADLINE',title:`调整延期任务「${t.title}」的截止时间`,reason:'该任务已延期',affected_tasks:[t.id],affected_members:t.assignee_id?[t.assignee_id]:[],action_data:JSON.stringify({task_id:t.id,action:'reschedule'})});
  });

  // 长期停滞
  tasks.filter(t=>t.updated_at<sevenDaysAgo&&t.status==='IN_PROGRESS').forEach(t=>{
    suggestions.push({type:'SPLIT',title:`拆分长期停滞任务「${t.title}」`,reason:'任务进行中但超7天无更新',affected_tasks:[t.id],affected_members:t.assignee_id?[t.assignee_id]:[],action_data:JSON.stringify({task_id:t.id,action:'split'})});
  });

  // 临近截止但低优先级
  tasks.filter(t=>{
    if(!t.due_date||t.status==='DONE'||t.status==='CANCELLED') return false;
    const diff=new Date(t.due_date).getTime()-Date.now();
    return diff>0&&diff<=3*86400000&&(t.priority==='LOW'||t.priority==='MEDIUM');
  }).forEach(t=>{
    suggestions.push({type:'RAISE_PRIORITY',title:`提高任务「${t.title}」的优先级`,reason:'临近截止但优先级较低',affected_tasks:[t.id],affected_members:t.assignee_id?[t.assignee_id]:[],action_data:JSON.stringify({task_id:t.id,action:'raise_priority'})});
  });

  // 关键路径
  const cp = calcCriticalPath(projectId);
  const nonUrgent = cp.critical_tasks.filter(t=>t.priority!=='URGENT');
  if(nonUrgent.length>0) {
    suggestions.push({type:'FOCUS_CRITICAL',title:'优先处理关键路径任务',reason:`${nonUrgent.length}个关键路径任务未被标记为紧急`,affected_tasks:nonUrgent.map(t=>t.id),affected_members:[...new Set(nonUrgent.filter(t=>t.assignee_id).map(t=>t.assignee_id))],action_data:JSON.stringify({task_ids:nonUrgent.map(t=>t.id),action:'focus'})});
  }

  // 延后低优先级
  const lowP = tasks.filter(t=>t.priority==='LOW'&&t.status!=='OVERDUE');
  if(lowP.length>=3) {
    suggestions.push({type:'DEFER_LOW',title:'延后低优先级任务',reason:`有${lowP.length}个低优先级任务可延后`,affected_tasks:lowP.map(t=>t.id),affected_members:[...new Set(lowP.filter(t=>t.assignee_id).map(t=>t.assignee_id))],action_data:JSON.stringify({task_ids:lowP.map(t=>t.id),action:'defer'})});
  }

  // 缺少验收标准
  tasks.filter(t=>!t.description||(!t.description.includes('验收')&&!t.description.includes('标准')&&!t.description.includes('完成条件'))).forEach(t=>{
    suggestions.push({type:'ADD_ACCEPTANCE',title:`为任务「${t.title}」补充验收标准`,reason:'缺少验收标准',affected_tasks:[t.id],affected_members:t.assignee_id?[t.assignee_id]:[],action_data:JSON.stringify({task_id:t.id,action:'add_acceptance'})});
  });

  // 负载均衡
  const loads = calcMemberLoadList(projectId);
  const overloaded = loads.filter(m=>m.is_overloaded);
  const underloaded = loads.filter(m=>m.load_index<=3&&m.total_tasks<3);
  for(const o of overloaded) {
    const light = underloaded[0];
    if(light) {
      suggestions.push({type:'BALANCE_LOAD',title:`从${o.username}转移任务给${light.username}`,reason:`${o.username}负载过高(${o.load_index})`,affected_tasks:o.task_ids.slice(0,2),affected_members:[o.user_id,light.user_id],action_data:JSON.stringify({from:o.user_id,to:light.user_id,action:'transfer'})});
    }
  }

  return suggestions;
}

function saveSuggestions(projectId, suggestions) {
  db.prepare("DELETE FROM suggestion WHERE project_id=? AND status='PENDING'").run(projectId);
  for(const s of suggestions) {
    db.prepare('INSERT INTO suggestion (project_id,type,title,reason,affected_tasks,affected_members,action_data) VALUES (?,?,?,?,?,?,?)').run(
      projectId, s.type, s.title, s.reason||null, JSON.stringify(s.affected_tasks||[]), JSON.stringify(s.affected_members||[]), s.action_data||null
    );
  }
}

function applySuggestion(suggestionId, userId) {
  const s = db.prepare('SELECT * FROM suggestion WHERE id=?').get(suggestionId);
  if(!s) throw new Error('建议不存在');
  if(s.status!=='PENDING') throw new Error('建议已处理');
  db.prepare("UPDATE suggestion SET status='APPLIED', resolved_at=datetime('now') WHERE id=?").run(suggestionId);
  const { logOperation } = require('./operationLog');
  logOperation(userId, 'suggestion', suggestionId, 'APPLY_SUGGESTION', s.title);
}

function ignoreSuggestion(suggestionId, userId) {
  const s = db.prepare('SELECT * FROM suggestion WHERE id=?').get(suggestionId);
  if(!s) throw new Error('建议不存在');
  if(s.status!=='PENDING') throw new Error('建议已处理');
  db.prepare("UPDATE suggestion SET status='IGNORED', resolved_at=datetime('now') WHERE id=?").run(suggestionId);
  const { logOperation } = require('./operationLog');
  logOperation(userId, 'suggestion', suggestionId, 'IGNORE_SUGGESTION', s.title);
}

// ============================================================
// 8. 项目沙盘推演
// ============================================================
function runSimulation(projectId, sim) {
  switch(sim.type) {
    case 'TASK_DELAY': return simTaskDelay(projectId, sim.params);
    case 'MEMBER_UNAVAILABLE': return simMemberUnavail(projectId, sim.params);
    case 'URGENT_TASK': return simUrgentTask(projectId, sim.params);
    case 'COMPRESS_DEADLINE': return simCompressDeadline(projectId, sim.params);
    case 'DEFER_LOW_PRIORITY': return simDeferLow(projectId, sim.params);
    default: throw new Error('未知的推演类型');
  }
}

function simTaskDelay(projectId, params) {
  const { taskId, delayDays } = params;
  const task = db.prepare('SELECT * FROM task WHERE id=? AND project_id=?').get(taskId, projectId);
  if(!task) throw new Error('任务不存在');
  const impact = calcImpactSpread(projectId, taskId);
  const health = calcHealthScore(projectId);
  const delta = -Math.min(25, impact.affected_tasks.length * 3);
  return {
    type:'TASK_DELAY', description:`任务「${task.title}」延期${delayDays}天的影响推演`,
    health_change:{from:health.score,to:Math.max(0,health.score+delta),delta},
    affected_tasks:impact.affected_tasks, affected_members:impact.affected_members,
    new_risks:[{type:'TIME',description:`${impact.affected_tasks.length}个下游任务可能受影响`},{type:'BLOCKED',description:'依赖链上的任务可能出现阻塞'}],
    recommendations:['调整下游任务的截止时间','为关键路径任务分配更多资源','考虑拆分延期任务'],
  };
}

function simMemberUnavail(projectId, params) {
  const { userId, days } = params;
  const member = db.prepare('SELECT username FROM user WHERE id=?').get(userId);
  if(!member) throw new Error('成员不存在');
  const memberTasks = db.prepare("SELECT * FROM task WHERE assignee_id=? AND project_id=? AND status NOT IN ('DONE','CANCELLED')").all(userId, projectId);
  const health = calcHealthScore(projectId);
  const delta = -Math.min(20, memberTasks.length * 2);
  return {
    type:'MEMBER_UNAVAILABLE', description:`成员「${member.username}」不可用${days}天的影响推演`,
    health_change:{from:health.score,to:Math.max(0,health.score+delta),delta},
    affected_tasks:memberTasks.map(t=>({id:t.id,title:t.title,status:t.status})), affected_members:[userId],
    new_risks:[{type:'LOAD',description:`${memberTasks.length}个任务无人处理`},{type:'TIME',description:'相关任务可能延期'}],
    recommendations:['将紧急任务临时分配给其他成员','调整非紧急任务的截止时间','考虑暂停低优先级任务'],
  };
}

function simUrgentTask(projectId, params) {
  const { title, assigneeId, dueDays } = params;
  const health = calcHealthScore(projectId);
  const loads = calcMemberLoadList(projectId);
  const target = loads.find(m=>m.user_id===assigneeId);
  const delta = target&&target.is_overloaded ? -8 : -3;
  return {
    type:'URGENT_TASK', description:`新增紧急任务「${title}」的影响推演`,
    health_change:{from:health.score,to:Math.max(0,health.score+delta),delta},
    affected_tasks:[], affected_members:assigneeId?[assigneeId]:[],
    new_risks:[{type:'LOAD',description:target?.is_overloaded?'目标成员已过载':'目标成员负载增加'}],
    recommendations:['优先处理该紧急任务','调整其他任务的优先级','考虑延后低优先级任务'],
  };
}

function simCompressDeadline(projectId, params) {
  const { days } = params;
  const tasks = db.prepare("SELECT * FROM task WHERE project_id=? AND status NOT IN ('DONE','CANCELLED') AND due_date IS NOT NULL").all(projectId);
  const affected = tasks.filter(t=>{const d=new Date(t.due_date).getTime()-Date.now();return d>0&&d<=days*86400000;});
  const health = calcHealthScore(projectId);
  const delta = -Math.min(25, affected.length * 3);
  return {
    type:'COMPRESS_DEADLINE', description:`项目截止时间提前${days}天的影响推演`,
    health_change:{from:health.score,to:Math.max(0,health.score+delta),delta},
    affected_tasks:affected.map(t=>({id:t.id,title:t.title,due_date:t.due_date})),
    affected_members:[...new Set(affected.filter(t=>t.assignee_id).map(t=>t.assignee_id))],
    new_risks:[{type:'TIME',description:`${affected.length}个任务可能因截止时间缩短而延期`}],
    recommendations:['重新评估所有任务的优先级','考虑减少非核心任务','增加人力资源投入'],
  };
}

function simDeferLow(projectId, params) {
  const tasks = db.prepare("SELECT * FROM task WHERE project_id=? AND priority='LOW' AND status NOT IN ('DONE','CANCELLED')").all(projectId);
  const health = calcHealthScore(projectId);
  const delta = Math.min(10, tasks.length * 1);
  return {
    type:'DEFER_LOW_PRIORITY', description:`延后${tasks.length}个低优先级任务的影响推演`,
    health_change:{from:health.score,to:Math.min(100,health.score+delta),delta},
    affected_tasks:tasks.map(t=>({id:t.id,title:t.title})),
    affected_members:[...new Set(tasks.filter(t=>t.assignee_id).map(t=>t.assignee_id))],
    new_risks:[{type:'TIME',description:'延后任务可能错过原始截止时间'}],
    recommendations:['与相关成员沟通延后原因','重新规划优先级','确保关键路径不受影响'],
  };
}

module.exports = {
  calcHealthScore, saveRiskSnapshot,
  calcRiskRadar,
  calcMemberLoadList,
  calcTaskClarity, getProjectTasksClarity,
  calcCollaborationDebt, saveDebtSnapshot,
  calcCriticalPath, calcImpactSpread,
  generateSuggestions, saveSuggestions, applySuggestion, ignoreSuggestion,
  runSimulation,
};
