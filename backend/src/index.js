const app = require('./app');
const { runScheduledJobs } = require('./utils/scheduler');
const { execSync } = require('node:child_process');
const path = require('node:path');
const db = require('./db');

const PORT = process.env.PORT || 3000;

// 数据库无用户时自动初始化演示数据
const userCount = db.prepare('SELECT COUNT(*) AS c FROM user').get().c;
if (userCount === 0) {
  console.log('[TeamFlow] 数据库为空，正在自动初始化演示数据...');
  execSync('node --disable-warning=ExperimentalWarning src/seed.js', {
    cwd: path.join(__dirname, '..'),
    stdio: 'inherit',
  });
}

runScheduledJobs();
setInterval(runScheduledJobs, 60 * 60 * 1000);

const server = app.listen(PORT, () => {
  console.log(`TeamFlow API running at http://localhost:${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n[错误] 端口 ${PORT} 已被占用。请先关闭其他后端进程，或执行：`);
    console.error(`  netstat -ano | findstr :${PORT}`);
    console.error(`  taskkill /PID <进程ID> /F\n`);
    process.exit(1);
  }
  throw err;
});
