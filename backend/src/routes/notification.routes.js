const { Router } = require('express');
const ctrl = require('../controllers/notifications.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const s = require('../validators/schemas');

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: s.notificationListQuery }), ctrl.list);
router.post('/read-all', ctrl.markAllRead);
router.patch('/:id/read', validate({ params: s.idParam }), ctrl.markRead);
router.delete('/:id', validate({ params: s.idParam }), ctrl.remove);

module.exports = router;
