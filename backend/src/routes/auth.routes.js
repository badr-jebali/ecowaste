const { Router } = require('express');
const ctrl = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const s = require('../validators/schemas');

const router = Router();

router.post('/register', validate({ body: s.registerSchema }), ctrl.register);
router.post('/login', validate({ body: s.loginSchema }), ctrl.login);
router.get('/me', authenticate, ctrl.me);
router.post('/logout', authenticate, ctrl.logout);

module.exports = router;
