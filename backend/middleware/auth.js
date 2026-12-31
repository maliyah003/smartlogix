const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Driver = require('../models/driver.model');
const Trip = require('../models/trip.model');
const { adminCredentialVersion } = require('../config/security');

const JWT_OPTIONS = { algorithm: 'HS256' };

function signAdminToken() {
    return jwt.sign(
        { role: 'admin', version: adminCredentialVersion() },
        process.env.JWT_SECRET,
        { ...JWT_OPTIONS, expiresIn: '12h' }
    );
}

function signDriverToken(driver) {
    return jwt.sign(
        { id: String(driver._id), role: 'driver', version: driver.tokenVersion || 0 },
        process.env.JWT_SECRET,
        { ...JWT_OPTIONS, expiresIn: '7d' }
    );
}

const unauthorized = (res) =>
    res.status(401).json({ success: false, error: 'Please sign in to continue' });
const forbidden = (res) =>
    res.status(403).json({ success: false, error: 'You do not have access to this' });

/** Requires a valid admin or driver token and sets req.user. */
async function requireAuth(req, res, next) {
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    if (scheme !== 'Bearer' || !token) return unauthorized(res);

    let payload;
    try {
        payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
        return unauthorized(res);
    }

    try {
        if (payload.role === 'admin' && payload.version === adminCredentialVersion()) {
            req.user = { role: 'admin' };
            return next();
        }
        if (payload.role === 'driver' && mongoose.isValidObjectId(payload.id)) {
            // Checked on every request so deleted drivers and reset logins lose access at once.
            const driver = await Driver.findById(payload.id).select('+tokenVersion');
            if (driver && (driver.tokenVersion || 0) === payload.version) {
                req.user = { role: 'driver', id: String(driver._id) };
                return next();
            }
        }
        return unauthorized(res);
    } catch (error) {
        return next(error);
    }
}

function requireAdmin(req, res, next) {
    return req.user?.role === 'admin' ? next() : forbidden(res);
}

/** Admins, or the driver whose id is in the given route parameter. */
const requireSelfOrAdmin = (param) => (req, res, next) =>
    req.user?.role === 'admin' || (req.user?.role === 'driver' && req.user.id === req.params[param])
        ? next()
        : forbidden(res);

/**
 * Admins, or the driver assigned to the trip in params.tripId or body.tripId.
 * Drivers get the same 404 for a missing trip and for somebody else's.
 */
async function requireTripAccess(req, res, next) {
    if (req.user?.role === 'admin') return next();
    if (req.user?.role !== 'driver') return forbidden(res);

    const tripId = req.params.tripId ?? req.body?.tripId;
    if (typeof tripId !== 'string' || !tripId) {
        return res.status(400).json({ success: false, error: 'tripId is required' });
    }
    try {
        const match = mongoose.isObjectIdOrHexString(tripId) ? { _id: tripId } : { tripId };
        const trip = await Trip.findOne({ ...match, driver: req.user.id }).select('_id');
        return trip ? next() : res.status(404).json({ success: false, error: 'Trip not found' });
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    signAdminToken,
    signDriverToken,
    requireAuth,
    requireAdmin,
    requireSelfOrAdmin,
    requireTripAccess
};
