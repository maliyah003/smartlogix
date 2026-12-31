const express = require('express');
const router = express.Router();
const { safeEqual } = require('../config/security');
const { signAdminToken } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimit');

/**
 * POST /api/auth/login
 * Admin dashboard login
 */
router.post('/login', loginLimiter, (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ success: false, error: 'Username and password are required' });
    }

    const usernameOk = safeEqual(username, process.env.ADMIN_USERNAME);
    const passwordOk = safeEqual(password, process.env.ADMIN_PASSWORD);
    if (!usernameOk || !passwordOk) {
        return res.status(401).json({ success: false, error: 'Invalid username or password.' });
    }
    return res.json({ success: true, token: signAdminToken() });
});

module.exports = router;
