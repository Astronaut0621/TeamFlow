const express = require('express');
const db = require('../db');
const { auth } = require('../middleware/auth');
const { success } = require('../utils/response');

const router = express.Router();

router.use(auth);

router.get('/', (req, res) => {
  const userId = req.user.id;

  const projectCount = db.prepare(`
    SELECT COUNT(*) AS c FROM project_member WHERE user_id = ?
  `).get(userId).c;

  const myTasks = db.prepare(`
    SELECT COUNT(*) AS c FROM task
    WHERE assignee_id = ? AND status IN ('TODO', 'IN_PROGRESS')
    AND project_id IN (SELECT project_id FROM project_member WHERE user_id = ?)
  `).get(userId, userId).c;

  const upcomingTasks = db.prepare(`
    SELECT t.*, p.name AS project_name, u.username AS assignee_name
    FROM task t
    JOIN project p ON p.id = t.project_id
    LEFT JOIN user u ON u.id = t.assignee_id
    WHERE t.assignee_id = ? AND t.status NOT IN ('DONE', 'CANCELLED')
    AND t.due_date IS NOT NULL AND t.due_date >= datetime('now')
    AND t.project_id IN (SELECT project_id FROM project_member WHERE user_id = ?)
    ORDER BY t.due_date ASC LIMIT 5
  `).all(userId, userId);

  const recentProjects = db.prepare(`
    SELECT p.*, u.username AS owner_name
    FROM project p
    JOIN project_member pm ON pm.project_id = p.id
    JOIN user u ON u.id = p.owner_id
    WHERE pm.user_id = ?
    ORDER BY p.updated_at DESC LIMIT 5
  `).all(userId).map((p) => {
    const stats = db.prepare(`
      SELECT COUNT(*) AS total,
        SUM(CASE WHEN status = 'DONE' THEN 1 ELSE 0 END) AS done
      FROM task WHERE project_id = ?
    `).get(p.id);
    return {
      ...p,
      completion_rate: stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0,
    };
  });

  const notifications = db.prepare(`
    SELECT * FROM notification WHERE user_id = ? ORDER BY created_at DESC LIMIT 5
  `).all(userId);

  const unreadCount = db.prepare(
    'SELECT COUNT(*) AS c FROM notification WHERE user_id = ? AND is_read = 0'
  ).get(userId).c;

  return success(res, {
    project_count: projectCount,
    my_todo_tasks: myTasks,
    upcoming_tasks: upcomingTasks,
    recent_projects: recentProjects,
    recent_notifications: notifications,
    unread_notification_count: unreadCount,
  });
});

module.exports = router;
