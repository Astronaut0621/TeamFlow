const express = require('express');
const { auth } = require('../middleware/auth');
const { requireProjectMember } = require('../middleware/permission');
const eventController = require('../controllers/eventController');

const router = express.Router({ mergeParams: true });
router.use(auth);
router.get('/', requireProjectMember('id'), eventController.list);

module.exports = router;
