const express = require('express');
const { auth } = require('../middleware/auth');
const { requireProjectMember } = require('../middleware/permission');
const dependencyController = require('../controllers/dependencyController');

const graphRouter = express.Router({ mergeParams: true });
graphRouter.use(auth);
graphRouter.get('/', requireProjectMember('id'), dependencyController.graph);

const taskRouter = express.Router();
taskRouter.use(auth);
taskRouter.get('/:id/dependencies', dependencyController.listByTask);
taskRouter.post('/:id/dependencies', dependencyController.add);
taskRouter.delete('/:id/dependencies/:dependencyId', dependencyController.remove);

module.exports = { graphRouter, taskRouter };
