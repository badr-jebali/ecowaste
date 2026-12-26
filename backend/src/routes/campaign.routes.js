const { Router } = require('express');
const ctrl = require('../controllers/campaigns.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const { uploadSingleImage } = require('../middleware/upload');
const s = require('../validators/schemas');

const router = Router();

router.get('/', authenticate, validate({ query: s.campaignListQuery }), ctrl.list);
router.post(
  '/',
  authenticate,
  authorize('ADMIN'),
  uploadSingleImage,
  validate({ body: s.createCampaignSchema }),
  ctrl.create
);
router.get('/:id', authenticate, validate({ params: s.idParam }), ctrl.get);
router.patch(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  uploadSingleImage,
  validate({ params: s.idParam, body: s.updateCampaignSchema }),
  ctrl.update
);
router.delete('/:id', authenticate, authorize('ADMIN'), validate({ params: s.idParam }), ctrl.deactivate);
router.post('/:id/join', authenticate, authorize('CITIZEN'), validate({ params: s.idParam }), ctrl.join);
router.get(
  '/:id/participants',
  authenticate,
  authorize('ADMIN'),
  validate({ params: s.idParam, query: s.paginationQuery }),
  ctrl.listParticipants
);

module.exports = router;
