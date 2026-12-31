require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDatabase = require('./config/database');
const firebaseService = require('./services/firebase.service');
const { getSecurityConfigErrors } = require('./config/security');
const { requireAuth, requireAdmin } = require('./middleware/auth');

// Import routes
const jobRoutes = require('./routes/job.routes');
const tripRoutes = require('./routes/trip.routes');
const vehicleRoutes = require('./routes/vehicle.routes');

// Initialize Express app
const app = express();

// Number of proxies in front of the API, so rate limits see each visitor's own address.
// Railway adds one. Leave at 0 when the API is reached directly.
app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? (process.env.RAILWAY_PROJECT_ID ? 1 : 0)));

// Middleware
app.use(cors());
// Request logging middleware
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
    next();
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'SmartLogix API is running',
        timestamp: new Date().toISOString(),
        services: {
            database: 'MongoDB Connected',
            firebase: 'Firebase Initialized'
        }
    });
});

// Public routes: no login needed. They only accept small requests.
const smallJson = express.json({ limit: '20kb' });
app.use('/api/auth', smallJson, require('./routes/auth.routes'));
app.use('/api/customer-portal', smallJson, require('./routes/customerPortal.routes'));
app.post(['/api/drivers/check-status', '/api/drivers/login'], smallJson);
app.use('/api/drivers', require('./routes/driverAuth.routes'));

// Everything below needs a login. Only signed-in users can send large requests (delivery photos).
app.use('/api', requireAuth);
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Admin only
app.use('/api/jobs', requireAdmin, jobRoutes);
app.use('/api/vehicles', requireAdmin, vehicleRoutes);

// Shared with drivers: each route sets its own rule
app.use('/api/trips', tripRoutes);
app.use('/api/drivers', require('./routes/driver.routes'));
app.use('/api/notifications', require('./routes/notification.routes'));
app.use('/api/trip-costs', require('./routes/tripCost.routes'));
app.use('/api/proof-of-delivery', require('./routes/proofOfDelivery.routes'));

// Welcome route
app.get('/', (req, res) => {
    res.json({
        message: 'Welcome to SmartLogix API',
        version: '1.0.0',
        component: 'Smart Job Booking & Route Optimizer',
        endpoints: {
            jobs: {
                'POST /api/jobs/book': 'Book a new job with automatic vehicle matching',
                'GET /api/jobs/backhaul': 'Find backhaul opportunities',
                'POST /api/jobs/match': 'Get vehicle matches for a job',
                'GET /api/jobs/:jobId': 'Get job details',
                'GET /api/jobs': 'List all jobs'
            },
            trips: {
                'GET /api/trips/:tripId': 'Get trip details',
                'PATCH /api/trips/:tripId/status': 'Update trip status',
                'POST /api/trips/:tripId/position': 'Update driver position'
            },
            vehicles: {
                'GET /api/vehicles': 'List all vehicles',
                'POST /api/vehicles': 'Create new vehicle',
                'GET /api/vehicles/:id': 'Get vehicle details',
                'PATCH /api/vehicles/:id/location': 'Update vehicle location',
                'PATCH /api/vehicles/:id/status': 'Update vehicle status'
            }
        }
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: 'Endpoint not found',
        path: req.path
    });
});

// Global error handler
app.use((err, req, res, next) => {
    console.error('Error:', err);
    res.status(err.status || 500).json({
        success: false,
        error: err.message || 'Internal server error',
        stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });
});

// Initialize services and start server
const PORT = process.env.PORT || 5000;

async function startServer() {
    const configErrors = getSecurityConfigErrors();
    if (configErrors.length > 0) {
        console.error('The API did not start because its login settings are not safe:');
        configErrors.forEach((message) => console.error(`  - ${message}`));
        console.error('Set them in backend/.env or in your hosting settings. See .env.example.');
        process.exit(1);
    }

    try {
        // Connect to MongoDB
        await connectDatabase();

        // Initialize Firebase
        firebaseService.initializeFirebase();

        // Start Express server
        app.listen(PORT, () => {
            console.log(`\n${'='.repeat(60)}`);
            console.log(`SmartLogix API Server`);
            console.log(`Server running on port ${PORT}`);
            console.log(`API: http://localhost:${PORT}`);
            console.log(`Health: http://localhost:${PORT}/health`);
            console.log(`${'='.repeat(60)}\n`);
        });
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
}

// Handle graceful shutdown
process.on('SIGTERM', async () => {
    console.log('SIGTERM received. Shutting down gracefully...');
    process.exit(0);
});

process.on('SIGINT', async () => {
    console.log('\nSIGINT received. Shutting down gracefully...');
    process.exit(0);
});

// Start the server, unless a test is importing the app
if (require.main === module) {
    startServer();
}

module.exports = app;
