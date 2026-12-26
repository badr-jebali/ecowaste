const { Router } = require('express');
const ctrl = require('../controllers/statistics.controller');
const { authenticate, authorize } = require('../middleware/auth');

const router = Router();

router.get('/dashboard', authenticate, authorize('ADMIN'), ctrl.dashboard);
router.get('/citizen', authenticate, ctrl.citizen);

module.exports = router;
