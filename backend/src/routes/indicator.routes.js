const { Router } = require('express');
const ctrl = require('../controllers/objectives.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const s = require('../validators/schemas');

const router = Router();

// All indicator endpoints are ADMIN only.
router.use(authenticate, authorize('ADMIN'));

router.patch('/:id', validate({ params: s.idParam, body: s.updateIndicatorSchema }), ctrl.updateIndicator);
router.delete('/:id', validate({ params: s.idParam }), ctrl.removeIndicator);

module.exports = router;
