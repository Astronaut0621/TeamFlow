const express = require('express');
const { auth } = require('../middleware/auth');
const { requireProjectMember, requireProjectLeader } = require('../middleware/permission');
const milestoneController = require('../controllers/milestoneController');

const projectRouter = express.Router({ mergeParams: true });
projectRouter.use(auth);
projectRouter.get('/', requireProjectMember('id'), milestoneController.list);
projectRouter.post('/', requireProjectLeader('id'), milestoneController.create);

const milestoneRouter = express.Router();
milestoneRouter.use(auth);
milestoneRouter.put('/:id', milestoneController.update);
milestoneRouter.delete('/:id', milestoneController.remove);

module.exports = { projectRouter, milestoneRouter };
