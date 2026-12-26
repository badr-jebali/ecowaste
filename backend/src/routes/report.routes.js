const { Router } = require('express');
const ctrl = require('../controllers/reports.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const { uploadReportImages } = require('../middleware/upload');
const s = require('../validators/schemas');

const router = Router();

router.post(
  '/',
  authenticate,
  authorize('CITIZEN'),
  uploadReportImages,
  validate({ body: s.createReportSchema }),
  ctrl.create
);
router.get('/', authenticate, validate({ query: s.reportListQuery }), ctrl.list);
router.get('/:id', authenticate, validate({ params: s.idParam }), ctrl.get);
router.patch(
  '/:id/status',
  authenticate,
  authorize('ADMIN'),
  validate({ params: s.idParam, body: s.updateReportStatusSchema }),
  ctrl.updateStatus
);

module.exports = router;
