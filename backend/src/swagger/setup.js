const path = require('path');
const fs = require('fs');

function setupSwagger(app) {
  let swaggerUi;
  try {
    swaggerUi = require('swagger-ui-express');
  } catch {
    app.get('/api/docs', (_req, res) => {
      res.json({ code: 200, message: 'Swagger UI 未安装，请运行 npm install', data: null });
    });
    return;
  }

  const specPath = path.join(__dirname, 'openapi.json');
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(spec, {
    customSiteTitle: 'TeamFlow API Docs',
  }));
  app.get('/api/openapi.json', (_req, res) => {
    res.json(spec);
  });
}

module.exports = { setupSwagger };
