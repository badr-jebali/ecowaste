const { Router } = require('express');
const ctrl = require('../controllers/objectives.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const s = require('../validators/schemas');

const router = Router();

// All objective endpoints are ADMIN only.
router.use(authenticate, authorize('ADMIN'));

router.get('/', ctrl.list);
router.post('/', validate({ body: s.createObjectiveSchema }), ctrl.create);
router.get('/:id', validate({ params: s.idParam }), ctrl.get);
router.patch('/:id', validate({ params: s.idParam, body: s.updateObjectiveSchema }), ctrl.update);
router.delete('/:id', validate({ params: s.idParam }), ctrl.remove);
router.post(
  '/:objectiveId/indicators',
  validate({ params: s.objectiveIdParam, body: s.createIndicatorSchema }),
  ctrl.addIndicator
);

module.exports = router;
