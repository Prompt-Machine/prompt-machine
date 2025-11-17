// Prompt Machine SAAS v3.5.0rc - Main API Server with RBAC
// Dynamic permission-based routing system

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');
const crypto = require('crypto');
const cookieParser = require('cookie-parser');
require('dotenv').config();

// Import middleware
const { authenticate, authorize } = require('./middleware/auth');
const { checkPermission, checkAnyPermission } = require('./middleware/permissions');
const { errorHandler } = require('./middleware/errorHandler');
const { validateRequest } = require('./middleware/validation');
const { csrfProtection, csrfTokenMiddleware } = require('./middleware/csrf');
const session = require('express-session');

// Import migration and dynamic routing
const { runMigration } = require('./migrations/migrateToPermissions');
const { initializeDynamicRoutes } = require('./services/dynamicRouter');

// Import routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const dashboardRoutes = require('./routes/dashboard');
const toolRoutes = require('./routes/tools');
const expertiseRoutes = require('./routes/expertise');
const deploymentRoutes = require('./routes/deployments');
const clientRoutes = require('./routes/clients');
const billingRoutes = require('./routes/billing');
const subscriptionRoutes = require('./routes/subscriptions');
const analyticsRoutes = require('./routes/analytics');
const marketplaceRoutes = require('./routes/marketplace');
const supportRoutes = require('./routes/support');
const settingsRoutes = require('./routes/settings');
const moduleRoutes = require('./routes/modules');
const packageRoutes = require('./routes/packages');
const customPackageRoutes = require('./routes/customPackages');
const expertOptionsRoutes = require('./routes/expertOptions');
const waitlistRoutes = require('./routes/waitlist');
const promptEngineerV2Routes = require('./routes/prompt-engineer-v2');
const enhancedDemoRoutes = require('./routes/enhanced-demo');
const aiConfigRoutes = require('./routes/ai-config');

// Import services
const { initializeDatabase } = require('./config/database');
const { initializeRedis } = require('./config/redis');
const { logger } = require('./utils/logger');

// Create Express app
const app = express();
const PORT = process.env.PORT || 3001;

// Trust proxy configuration
const getTrustProxySetting = () => {
    if (process.env.TRUST_PROXY_HOPS !== undefined) {
        const hops = parseInt(process.env.TRUST_PROXY_HOPS);
        return hops === 0 ? false : hops;
    }

    if (process.env.NODE_ENV === 'production') {
        return 1;
    }

    if (process.env.REPL_ID || process.env.REPLIT_DB_URL) {
        return 1;
    }

    return false;
};

const trustProxySetting = getTrustProxySetting();
app.set('trust proxy', trustProxySetting);

logger.info(`Trust proxy configured: ${trustProxySetting === false ? 'disabled (direct connection)' : `${trustProxySetting} hop(s)`}`);

// Security middleware
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://cdn.tailwindcss.com"],
            scriptSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net"],
            imgSrc: ["'self'", "data:", "https:"],
            connectSrc: ["'self'", "https://api.stripe.com", "https://api.square.com", "https://api.paypal.com"],
        },
    },
    crossOriginEmbedderPolicy: false,
}));

// CORS configuration
const corsOptions = {
    origin: function (origin, callback) {
        if (process.env.NODE_ENV === 'development') {
            callback(null, true);
        } else {
            const allowedOrigins = [
                process.env.APP_URL || 'https://app.prompt-machine.ca',
                'https://prompt-machine.ca',
                'https://app.prompt-machine.com',
                'https://prompt-machine.com',
                'http://localhost:3000',
                'http://localhost:3001'
            ];

            if (!origin) return callback(null, true);

            if (allowedOrigins.indexOf(origin) !== -1 ||
                origin.endsWith('.tool.prompt-machine.ca') ||
                origin.endsWith('.tool.prompt-machine.com')) {
                callback(null, true);
            } else {
                callback(new Error('Not allowed by CORS'));
            }
        }
    },
    credentials: true,
    optionsSuccessStatus: 200
};

app.use(cors(corsOptions));

// Session configuration
app.use(session({
    secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production',
        httpOnly: true,
        sameSite: 'strict',
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
}));

// Body parsing middleware
app.use(express.json({
    limit: '10mb',
    verify: (req, res, buf) => {
        req.rawBody = buf.toString('utf8');
    }
}));
app.use(express.urlencoded({
    extended: true,
    limit: '10mb',
    parameterLimit: 10000
}));

// Compression middleware
app.use(compression());

// Cookie parser middleware
app.use(cookieParser());

// CSRF Protection middleware
if (process.env.NODE_ENV === 'production') {
    app.use(csrfProtection());
    app.use(csrfTokenMiddleware);
} else {
    app.use((req, res, next) => {
        req.csrfToken = () => 'development-csrf-token';
        res.locals.csrfToken = 'development-csrf-token';
        res.setHeader('X-CSRF-Token', 'development-csrf-token');
        next();
    });
}

// Logging middleware
if (process.env.NODE_ENV !== 'test') {
    app.use(morgan('combined', {
        stream: { write: message => logger.info(message.trim()) }
    }));
}

// Rate limiting configuration
const getClientIp = (req) => {
    const directConnection = req.socket.remoteAddress;
    const isLocalConnection = directConnection === '127.0.0.1' ||
                             directConnection === '::1' ||
                             directConnection === '::ffff:127.0.0.1';

    if (isLocalConnection && req.headers['x-forwarded-for']) {
        logger.warn(`Potential IP spoofing attempt from localhost with X-Forwarded-For: ${req.headers['x-forwarded-for']}`);
        return directConnection;
    }

    return req.ip || directConnection;
};

// General rate limiter
const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100,
    keyGenerator: getClientIp,
    message: 'Too many requests from this IP, please try again later.',
    handler: (req, res) => {
        logger.warn(`Rate limit exceeded for IP: ${getClientIp(req)}`);
        res.status(429).json({
            error: 'Too many requests',
            message: 'Rate limit exceeded. Please try again later.'
        });
    }
});

// Strict limiter for authentication
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: process.env.NODE_ENV === 'production' ? 5 : 100,
    keyGenerator: getClientIp,
    skipSuccessfulRequests: true,
    message: 'Too many failed login attempts. Please try again later.'
});

// Apply rate limiting
app.use('/api/', generalLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// Public routes (no authentication required)
app.use('/api/auth', authRoutes);
app.use('/api/waitlist', waitlistRoutes);
app.use('/api/public', require('./routes/public'));

// Webhook routes (signature-based authentication)
app.use('/api/webhooks/stripe', require('./routes/webhooks/stripe'));
app.use('/api/webhooks/square', require('./routes/webhooks/square'));
app.use('/api/webhooks/paypal', require('./routes/webhooks/paypal'));

// Initialize dynamic routing system and migrations
async function initializePermissionSystem() {
    try {
        // Run migration to set up redirects and permission-based routes
        await runMigration(app);

        // Initialize dynamic routes from database
        await initializeDynamicRoutes(app);

        logger.info('Permission-based routing system initialized successfully');
    } catch (error) {
        logger.error('Failed to initialize permission system:', error);
    }
}

// PERMISSION-BASED ROUTES (Replacing role-based authorization)

// Tool management routes
app.use('/api/tools', authenticate, (req, res, next) => {
    // Route-specific permission checking
    if (req.method === 'GET') {
        return checkPermission('tools', 'view')(req, res, next);
    } else if (req.method === 'POST') {
        return checkPermission('tools', 'create')(req, res, next);
    } else if (req.method === 'PUT' || req.method === 'PATCH') {
        return checkPermission('tools', 'edit')(req, res, next);
    } else if (req.method === 'DELETE') {
        return checkPermission('tools', 'delete')(req, res, next);
    }
    next();
}, toolRoutes);

// User profile routes
app.use('/api/users', authenticate, (req, res, next) => {
    if (req.path.includes('/profile')) {
        return checkPermission('users', 'view_profile')(req, res, next);
    }
    next();
}, userRoutes);

// Billing routes
app.use('/api/billing', authenticate, checkPermission('billing', 'view'), billingRoutes);
app.use('/api/subscriptions', authenticate, checkPermission('billing', 'view'), subscriptionRoutes);

// Client management routes
app.use('/api/clients', authenticate, checkPermission('clients', 'view'), clientRoutes);

// Module routes
app.use('/api/modules', authenticate, checkPermission('modules', 'view'), moduleRoutes);

// Admin routes with granular permissions
app.use('/api/packages', authenticate, checkPermission('system', 'packages'), packageRoutes);
app.use('/api/settings', authenticate, checkPermission('system', 'settings'), settingsRoutes);

// Deployment routes
app.use('/api/deployments', authenticate, checkPermission('tools', 'deploy'), deploymentRoutes);

// Analytics routes
app.use('/api/analytics', authenticate, analyticsRoutes);

// Marketplace routes
app.use('/api/marketplace', authenticate, marketplaceRoutes);

// Support routes
app.use('/api/support', authenticate, supportRoutes);

// AI routes
app.use('/api/expertise', authenticate, expertiseRoutes);
app.use('/api/expert-options', authenticate, expertOptionsRoutes);
app.use('/api/prompt-engineer/v2', authenticate, promptEngineerV2Routes);
app.use('/api/enhanced-demo', authenticate, enhancedDemoRoutes);
app.use('/api/ai-config', authenticate, aiConfigRoutes);

// Custom package builder
app.use('/api/custom-packages', authenticate, customPackageRoutes);

// Dashboard route (unified for all roles)
app.use('/api/dashboard', authenticate, dashboardRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date(),
        version: '3.5.0rc',
        permissionSystem: 'enabled'
    });
});

// Serve static files for unified frontend
app.use(express.static(path.join(__dirname, '../../frontend/public')));

// Unified dashboard route (replaces /admin and /user)
app.get('/dashboard*', (req, res) => {
    res.sendFile(path.join(__dirname, '../../frontend/dashboard.html'));
});

// Catch-all route for frontend
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../../frontend/index.html'));
});

// Error handling middleware (must be last)
app.use(errorHandler);

// Initialize services and start server
async function startServer() {
    try {
        // Initialize database
        await initializeDatabase();
        logger.info('Database connected');

        // Initialize Redis (optional)
        await initializeRedis();

        // Initialize permission system
        await initializePermissionSystem();

        // Start server
        app.listen(PORT, () => {
            logger.info(`🚀 Prompt Machine API Server v3.5.0rc`);
            logger.info(`📍 Running on port ${PORT}`);
            logger.info(`🔒 Permission-based security: ENABLED`);
            logger.info(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
            logger.info(`🔐 Trust proxy: ${trustProxySetting}`);
            logger.info(`✅ Ready to accept requests`);
        });
    } catch (error) {
        logger.error('Failed to start server:', error);
        process.exit(1);
    }
}

// Start the server
startServer();

// Handle graceful shutdown
process.on('SIGTERM', () => {
    logger.info('SIGTERM signal received: closing HTTP server');
    process.exit(0);
});

process.on('SIGINT', () => {
    logger.info('SIGINT signal received: closing HTTP server');
    process.exit(0);
});

module.exports = app;