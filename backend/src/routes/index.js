const { Router } = require('express');
const healthController = require('../controllers/health.controller');

const router = Router();

router.get('/health', healthController.check);

router.use('/auth', require('./auth.routes'));
router.use('/users', require('./user.routes'));
router.use('/categories', require('./category.routes'));
router.use('/collection-points', require('./collectionPoint.routes'));
router.use('/schedules', require('./schedule.routes'));
router.use('/reports', require('./report.routes'));
router.use('/interventions', require('./intervention.routes'));
router.use('/campaigns', require('./campaign.routes'));
router.use('/objectives', require('./objective.routes'));
router.use('/indicators', require('./indicator.routes'));
router.use('/notifications', require('./notification.routes'));
router.use('/statistics', require('./statistics.routes'));
router.use('/files', require('./file.routes'));

module.exports = router;
