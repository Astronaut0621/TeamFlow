const express = require('express');
const cors = require('cors');
require('./db');

const authRoutes = require('./routes/auth');
const teamRoutes = require('./routes/teams');
const projectRoutes = require('./routes/projects');
const taskRoutes = require('./routes/tasks');
const notificationRoutes = require('./routes/notifications');
const dashboardRoutes = require('./routes/dashboard');
const userRoutes = require('./routes/users');
const commentRoutes = require('./routes/comments');
const adminRoutes = require('./routes/admin');
const logRoutes = require('./routes/logs');
const riskRoutes = require('./routes/risk');
const acceptanceRoutes = require('./routes/acceptance');
const { projectRouter: milestoneProjectRouter, milestoneRouter } = require('./routes/milestones');
const { graphRouter: depGraphRouter, taskRouter: depTaskRouter } = require('./routes/dependencies');
const { projectRouter: fileProjectRouter, fileRouter } = require('./routes/files');
const eventRoutes = require('./routes/events');
const noteRoutes = require('./routes/notes');
const { setupSwagger } = require('./swagger/setup');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ code: 200, message: 'TeamFlow API is running', data: { version: '0.3.0' } });
});

setupSwagger(app);

app.use('/api/auth', authRoutes);
app.use('/api/user', authRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/projects/:id/milestones', milestoneProjectRouter);
app.use('/api/projects/:id/dependency-graph', depGraphRouter);
app.use('/api/projects/:id/files', fileProjectRouter);
app.use('/api/projects/:id/events', eventRoutes);
app.use('/api/projects/:id/notes', noteRoutes);
app.use('/api/milestones', milestoneRouter);
app.use('/api/tasks', taskRoutes);
app.use('/api/tasks', depTaskRouter);
app.use('/api/tasks', acceptanceRoutes);
app.use('/api/files', fileRouter);
app.use('/api/notifications', notificationRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/users', userRoutes);
app.use('/api/comments', commentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/logs', logRoutes);
app.use('/api/projects', riskRoutes);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ code: 500, message: '服务器内部错误', data: null });
});

module.exports = app;
