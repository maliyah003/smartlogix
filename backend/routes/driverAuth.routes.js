const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const Driver = require('../models/driver.model');
const { safeEqual } = require('../config/security');
const { signDriverToken } = require('../middleware/auth');
const { loginLimiter, statusLimiter } = require('../middleware/rateLimit');

const MIN_PASSWORD_LENGTH = 8;
const LOGIN_FIELDS = '+password +setupCodeHash +setupCodeExpiresAt +tokenVersion';

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const findByEmail = (email) => Driver.findOne({ email: email.trim().toLowerCase() }).select(LOGIN_FIELDS);

// POST check driver status (new vs existing login)
router.post('/check-status', statusLimiter, async (req, res) => {
    try {
        const { email } = req.body || {};
        if (!isText(email)) {
            return res.status(400).json({ success: false, error: 'Email is required' });
        }

        const driver = await findByEmail(email);
        if (!driver) {
            return res.status(404).json({ success: false, error: 'Driver not found. Please contact admin.' });
        }

        // isNew is true if there's no password set yet
        return res.json({ success: true, exists: true, isNew: !driver.password });
    } catch (error) {
        console.error('Driver status error:', error);
        return res.status(500).json({ success: false, error: 'Failed to check driver status' });
    }
});

/**
 * POST driver login (Mobile App Authentication)
 * A driver without a password must also send the setupCode their admin gave them.
 */
router.post('/login', loginLimiter, async (req, res) => {
    try {
        const { email, password, setupCode } = req.body || {};
        if (!isText(email) || !isText(password)) {
            return res.status(400).json({ success: false, error: 'Email and password are required' });
        }

        const driver = await findByEmail(email);
        if (!driver) {
            return res.status(401).json({ success: false, error: 'Incorrect email or password.' });
        }

        if (!driver.password) {
            const codeOk =
                isText(setupCode) &&
                driver.setupCodeHash &&
                driver.setupCodeExpiresAt > new Date() &&
                safeEqual(Driver.hashSetupCode(setupCode), driver.setupCodeHash);
            if (!codeOk) {
                return res.status(401).json({
                    success: false,
                    error: 'Setup code is missing, wrong or expired. Ask your admin for a new one.'
                });
            }
            if (password.length < MIN_PASSWORD_LENGTH) {
                return res.status(400).json({
                    success: false,
                    error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`
                });
            }
            // Match on the code as well, so it can only ever be used once.
            const claimed = await Driver.updateOne(
                { _id: driver._id, setupCodeHash: driver.setupCodeHash },
                {
                    $set: { password: await bcrypt.hash(password, 10) },
                    $unset: { setupCodeHash: 1, setupCodeExpiresAt: 1 }
                }
            );
            if (claimed.modifiedCount !== 1) {
                return res.status(401).json({ success: false, error: 'This setup code was already used.' });
            }
        } else if (!(await bcrypt.compare(password, driver.password))) {
            return res.status(401).json({ success: false, error: 'Incorrect email or password.' });
        }

        return res.json({ success: true, token: signDriverToken(driver), driver });
    } catch (error) {
        console.error('Driver login error:', error);
        return res.status(500).json({ success: false, error: 'Failed to sign in' });
    }
});

module.exports = router;
