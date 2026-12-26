const { Router } = require('express');
const ctrl = require('../controllers/schedules.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const s = require('../validators/schemas');

const router = Router();

router.get('/', authenticate, validate({ query: s.scheduleListQuery }), ctrl.list);
router.get('/:id', authenticate, validate({ params: s.idParam }), ctrl.get);
router.post('/', authenticate, authorize('ADMIN'), validate({ body: s.createScheduleSchema }), ctrl.create);
router.patch(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  validate({ params: s.idParam, body: s.updateScheduleSchema }),
  ctrl.update
);
router.delete('/:id', authenticate, authorize('ADMIN'), validate({ params: s.idParam }), ctrl.cancel);

module.exports = router;
