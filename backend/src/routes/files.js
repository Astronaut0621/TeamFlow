const express = require('express');
const { auth } = require('../middleware/auth');
const { requireProjectMember } = require('../middleware/permission');
const fileController = require('../controllers/fileController');

const projectRouter = express.Router({ mergeParams: true });
projectRouter.use(auth);
projectRouter.get('/', requireProjectMember('id'), fileController.list);
projectRouter.post('/', requireProjectMember('id'), fileController.upload);

const fileRouter = express.Router();
fileRouter.use(auth);
fileRouter.get('/:id/versions', fileController.versions);
fileRouter.post('/:id/versions', fileController.addVersion);
fileRouter.get('/:id/download', fileController.download);

module.exports = { projectRouter, fileRouter };
