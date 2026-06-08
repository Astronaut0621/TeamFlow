const db = require('../db');
const { createNotification } = require('./notify');
const { calcHealthScore, saveRiskSnapshot, calcCollaborationDebt, saveDebtSnapshot, generateSuggestions, saveSuggestions } = require('./risk');

function markOverdueTasks() {
  const overdueTasks = db.prepare(`
    SELECT id, title, assignee_id FROM task
    WHERE status IN ('TODO', 'IN_PROGRESS')
    AND due_date IS NOT NULL AND due_date < datetime('now')
  `).all();

  for (const task of overdueTasks) {
    db.prepare("UPDATE task SET status = 'OVERDUE', updated_at = datetime('now') WHERE id = ?").run(task.id);
    if (task.assignee_id) {
      const recent = db.prepare(`
        SELECT id FROM notification
        WHERE user_id = ? AND type = 'DEADLINE_REMINDER' AND target_id = ?
        AND content LIKE '%已超过%'
        AND created_at > datetime('now', '-1 day')
      `).get(task.assignee_id, task.id);
      if (!recent) {
        createNotification(
          task.assignee_id,
          'DEADLINE_REMINDER',
          '任务已延期',
          `任务「${task.title}」已超过截止时间`,
          'task',
          task.id
        );
      }
    }
  }
  return overdueTasks.length;
}

function sendUpcomingDeadlineReminders() {
  const upcoming = db.prepare(`
    SELECT id, title, assignee_id FROM task
    WHERE status IN ('TODO', 'IN_PROGRESS', 'OVERDUE')
    AND assignee_id IS NOT NULL
    AND due_date IS NOT NULL
    AND due_date > datetime('now')
    AND due_date <= datetime('now', '+1 day')
  `).all();

  for (const task of upcoming) {
    const recent = db.prepare(`
      SELECT id FROM notification
      WHERE user_id = ? AND type = 'DEADLINE_REMINDER' AND target_id = ?
      AND content LIKE '%即将截止%'
      AND created_at > datetime('now', '-12 hours')
    `).get(task.assignee_id, task.id);
    if (!recent) {
      createNotification(
        task.assignee_id,
        'DEADLINE_REMINDER',
        '任务即将截止',
        `任务「${task.title}」即将截止，请及时处理`,
        'task',
        task.id
      );
    }
  }
  return upcoming.length;
}

function runScheduledJobs() {
  markOverdueTasks();
  sendUpcomingDeadlineReminders();
  // 定期计算活跃项目的风险快照和协作债务
  const activeProjects = db.prepare("SELECT id FROM project WHERE status = 'ACTIVE'").all();
  for (const p of activeProjects) {
    const hr = calcHealthScore(p.id);
    saveRiskSnapshot(p.id, hr);
    const debt = calcCollaborationDebt(p.id);
    saveDebtSnapshot(p.id, debt);
    const suggestions = generateSuggestions(p.id);
    saveSuggestions(p.id, suggestions);
  }
}

module.exports = { runScheduledJobs, markOverdueTasks, sendUpcomingDeadlineReminders };
