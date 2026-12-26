const { Router } = require('express');
const ctrl = require('../controllers/collectionPoints.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const s = require('../validators/schemas');

const router = Router();

router.get('/', authenticate, validate({ query: s.collectionPointListQuery }), ctrl.list);
router.get('/:id', authenticate, validate({ params: s.idParam }), ctrl.get);
router.post('/', authenticate, authorize('ADMIN'), validate({ body: s.createCollectionPointSchema }), ctrl.create);
router.patch(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  validate({ params: s.idParam, body: s.updateCollectionPointSchema }),
  ctrl.update
);
router.delete('/:id', authenticate, authorize('ADMIN'), validate({ params: s.idParam }), ctrl.remove);

module.exports = router;
