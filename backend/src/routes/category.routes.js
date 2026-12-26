const { Router } = require('express');
const ctrl = require('../controllers/categories.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const { uploadSingleImage } = require('../middleware/upload');
const s = require('../validators/schemas');

const router = Router();

router.get('/', authenticate, validate({ query: s.categoryListQuery }), ctrl.list);
router.get('/:id', authenticate, validate({ params: s.idParam }), ctrl.get);
router.post(
  '/',
  authenticate,
  authorize('ADMIN'),
  uploadSingleImage,
  validate({ body: s.createCategorySchema }),
  ctrl.create
);
router.patch(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  uploadSingleImage,
  validate({ params: s.idParam, body: s.updateCategorySchema }),
  ctrl.update
);
router.delete('/:id', authenticate, authorize('ADMIN'), validate({ params: s.idParam }), ctrl.remove);

module.exports = router;
