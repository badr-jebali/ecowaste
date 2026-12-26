const { Router } = require('express');
const ctrl = require('../controllers/users.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const s = require('../validators/schemas');

const router = Router();

// Authenticated user's own profile (any role)
router.get('/me', authenticate, ctrl.getMe);
router.patch('/me', authenticate, validate({ body: s.updateMeSchema }), ctrl.updateMe);

// Admin user management
router.get('/', authenticate, authorize('ADMIN'), validate({ query: s.listUsersQuery }), ctrl.list);
router.post('/', authenticate, authorize('ADMIN'), validate({ body: s.createUserSchema }), ctrl.create);
router.get('/:id', authenticate, authorize('ADMIN'), validate({ params: s.idParam }), ctrl.get);
router.patch(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  validate({ params: s.idParam, body: s.updateUserSchema }),
  ctrl.update
);
router.delete('/:id', authenticate, authorize('ADMIN'), validate({ params: s.idParam }), ctrl.deactivate);

module.exports = router;
