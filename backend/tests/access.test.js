/**
 * Every API route must refuse visitors who are not signed in, unless it is listed here.
 * Runs without a database: requests must be refused before one is needed.
 */
process.env.JWT_SECRET = 'test-only-secret-'.repeat(3);
process.env.ADMIN_USERNAME = 'test-admin';
process.env.ADMIN_PASSWORD = 'test-only-password';

const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const app = require('../server');
const { getSecurityConfigErrors } = require('../config/security');

const PUBLIC = [
    'POST /api/auth/login',
    'POST /api/drivers/check-status',
    'POST /api/drivers/login',
    'GET /api/customer-portal/track/:jobId',
    'PATCH /api/customer-portal/notes/:jobId'
];
const MOUNTS = {
    'auth.routes.js': '/api/auth',
    'customerPortal.routes.js': '/api/customer-portal',
    'driver.routes.js': '/api/drivers',
    'driverAuth.routes.js': '/api/drivers',
    'job.routes.js': '/api/jobs',
    'notification.routes.js': '/api/notifications',
    'proofOfDelivery.routes.js': '/api/proof-of-delivery',
    'trip.routes.js': '/api/trips',
    'tripCost.routes.js': '/api/trip-costs',
    'vehicle.routes.js': '/api/vehicles'
};

const routesDir = path.join(__dirname, '../routes');
const routes = fs.readdirSync(routesDir).flatMap((file) =>
    require(path.join(routesDir, file)).stack
        .filter((layer) => layer.route)
        .flatMap((layer) =>
            Object.keys(layer.route.methods).map(
                (method) => `${method.toUpperCase()} ${MOUNTS[file]}${layer.route.path.replace(/^\/$/, '')}`
            )
        )
);
const locked = routes.filter((route) => !PUBLIC.includes(route));

let server;
let base;
beforeAll((done) => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    server = app.listen(0, '127.0.0.1', () => {
        base = `http://127.0.0.1:${server.address().port}`;
        done();
    });
});
afterAll(() => new Promise((resolve) => server.close(resolve)));

const call = (route, token) => {
    const [method, url] = route.split(' ');
    return fetch(base + url.replace(/:\w+/g, '000000000000000000000000'), {
        method,
        headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
};

test('every route file and public route is accounted for', () => {
    expect(fs.readdirSync(routesDir).sort()).toEqual(Object.keys(MOUNTS).sort());
    PUBLIC.forEach((route) => expect(routes).toContain(route));
});

test.each(locked)('%s needs a login', async (route) => {
    expect((await call(route)).status).toBe(401);
});

test.each([
    ['signed with another secret', () => jwt.sign({ role: 'admin' }, 'another-secret')],
    ['unsigned', () => jwt.sign({ role: 'admin' }, null, { algorithm: 'none' })],
    ['from an older admin password', () => jwt.sign({ role: 'admin', version: 'old' }, process.env.JWT_SECRET)],
    ['with an unknown role', () => jwt.sign({ role: 'owner' }, process.env.JWT_SECRET)]
])('refuses a token %s', async (_name, makeToken) => {
    expect((await call('GET /api/drivers', makeToken())).status).toBe(401);
});

test('refuses to start with missing or placeholder login settings', () => {
    expect(getSecurityConfigErrors({})).toHaveLength(3);
    expect(getSecurityConfigErrors({
        JWT_SECRET: 'your_jwt_secret_key_that_is_long_enough_here',
        ADMIN_USERNAME: 'a',
        ADMIN_PASSWORD: 'your_admin_password_here'
    })).toHaveLength(2);
    expect(getSecurityConfigErrors()).toEqual([]);
});
