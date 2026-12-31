const { rateLimit } = require('express-rate-limit');

const limiter = (options) =>
    rateLimit({
        windowMs: 15 * 60 * 1000,
        standardHeaders: true,
        legacyHeaders: false,
        message: { success: false, error: 'Too many attempts. Please try again in 15 minutes.' },
        ...options
    });

module.exports = {
    // Only failed attempts count, so normal sign-ins are never blocked by this.
    loginLimiter: limiter({ limit: 10, skipSuccessfulRequests: true }),
    statusLimiter: limiter({ limit: 30 }),
    noteLimiter: limiter({ limit: 10, skipSuccessfulRequests: true }),
    // The tracking page refreshes every 6 seconds (150 times in 15 minutes).
    trackingLimiter: limiter({ limit: 400 }),
    // Job IDs are sequential, so slow down anyone guessing them.
    trackingMissLimiter: limiter({ limit: 20, skipSuccessfulRequests: true })
};
