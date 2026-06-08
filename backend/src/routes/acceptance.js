const express = require('express');
const { auth } = require('../middleware/auth');
const acceptanceController = require('../controllers/acceptanceController');

const router = express.Router();
router.use(auth);

router.post('/:id/submit-review', acceptanceController.submitReview);
router.post('/:id/accept', acceptanceController.accept);
router.post('/:id/reject', acceptanceController.reject);
router.get('/:id/acceptance-history', acceptanceController.history);

module.exports = router;
