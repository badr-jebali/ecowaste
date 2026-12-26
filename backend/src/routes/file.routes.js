const { Router } = require('express');
const ctrl = require('../controllers/files.controller');
const { authenticate } = require('../middleware/auth');

const router = Router();

// Uploaded images are only served to authenticated users (never statically public).
router.get('/:filename', authenticate, ctrl.serve);

module.exports = router;
