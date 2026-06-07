const app = require('./app');
const { runScheduledJobs } = require('./utils/scheduler');

const PORT = process.env.PORT || 3000;

runScheduledJobs();
setInterval(runScheduledJobs, 60 * 60 * 1000);

app.listen(PORT, () => {
  console.log(`TeamFlow API running at http://localhost:${PORT}`);
});
