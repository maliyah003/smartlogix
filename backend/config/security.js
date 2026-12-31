const crypto = require('crypto');

const MIN_SECRET_LENGTH = 32;
const MIN_ADMIN_PASSWORD_LENGTH = 12;

/**
 * Problems that make it unsafe to start the API. Empty when everything is set.
 * There are deliberately no fallback values: this repository is public.
 */
function getSecurityConfigErrors(env = process.env) {
    const errors = [];
    const isPlaceholder = (value) => /^your_|_here$/i.test(value);

    const secret = env.JWT_SECRET || '';
    if (secret.length < MIN_SECRET_LENGTH || isPlaceholder(secret)) {
        errors.push(`JWT_SECRET must be a private random value of at least ${MIN_SECRET_LENGTH} characters`);
    }
    if (!env.ADMIN_USERNAME) {
        errors.push('ADMIN_USERNAME must be set');
    }
    const password = env.ADMIN_PASSWORD || '';
    if (password.length < MIN_ADMIN_PASSWORD_LENGTH || isPlaceholder(password)) {
        errors.push(`ADMIN_PASSWORD must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters`);
    }
    return errors;
}

/** Compare two strings without revealing where they differ. */
function safeEqual(a, b) {
    const hash = (value) => crypto.createHash('sha256').update(String(value)).digest();
    return crypto.timingSafeEqual(hash(a), hash(b));
}

/** Changes whenever the admin login changes, so older admin tokens stop working. */
function adminCredentialVersion() {
    return crypto
        .createHmac('sha256', process.env.JWT_SECRET)
        .update(JSON.stringify([process.env.ADMIN_USERNAME, process.env.ADMIN_PASSWORD]))
        .digest('hex')
        .slice(0, 16);
}

module.exports = { getSecurityConfigErrors, safeEqual, adminCredentialVersion };
