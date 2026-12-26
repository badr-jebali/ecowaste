const { Router } = require('express');
const ctrl = require('../controllers/interventions.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const s = require('../validators/schemas');

const router = Router();
const adminOrOperator = [authenticate, authorize('ADMIN', 'OPERATOR')];

router.get('/', ...adminOrOperator, validate({ query: s.interventionListQuery }), ctrl.list);
router.get('/:id', ...adminOrOperator, validate({ params: s.idParam }), ctrl.get);
router.post('/', authenticate, authorize('ADMIN'), validate({ body: s.createInterventionSchema }), ctrl.create);
router.patch(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  validate({ params: s.idParam, body: s.updateInterventionSchema }),
  ctrl.update
);
router.patch(
  '/:id/status',
  ...adminOrOperator,
  validate({ params: s.idParam, body: s.updateInterventionStatusSchema }),
  ctrl.updateStatus
);
router.patch(
  '/:id/notes',
  ...adminOrOperator,
  validate({ params: s.idParam, body: s.addInterventionNoteSchema }),
  ctrl.addNote
);
router.delete('/:id', authenticate, authorize('ADMIN'), validate({ params: s.idParam }), ctrl.cancel);

module.exports = router;
