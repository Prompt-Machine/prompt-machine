// Prompt Machine SAAS v4.4.0 - Main API Server
// Complete RBAC implementation with granular permissions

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
const { errorHandler } = require('./middleware/errorHandler');
const { validateRequest } = require('./middleware/validation');
const { csrfProtection, csrfTokenMiddleware } = require('./middleware/csrf');
const { identifyTenant, enforceTenantIsolation } = require('./middleware/tenantContext');
const { assignPackageContext } = require('./middleware/packageContext');
const session = require('express-session');
const RedisStore = require('connect-redis').default;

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
const advertisingRoutes = require('./routes/advertising');
const toolsOptimizeRoutes = require('./routes/tools-optimize');
const modelsRoutes = require('./routes/models');
const aiSettingsRoutes = require('./routes/ai-settings');
const aiSettingsUnifiedRoutes = require('./routes/ai-settings-unified');
const aiModelsRoutes = require('./routes/ai-models');
const outputGalleryRoutes = require('./routes/output-gallery');
const tenantRoutes = require('./routes/tenant');
const filesRoutes = require('./routes/files');
const mediaRoutes = require('./routes/media');
const apiKeysRoutes = require('./routes/apiKeys');
const scheduledJobsRoutes = require('./routes/scheduledJobs');
const pdfStorageRoutes = require('./routes/pdf-storage');
const batchProcessingRoutes = require('./routes/batchProcessing');
const modelRouterRoutes = require('./routes/modelRouter');
const workflowsRoutes = require('./routes/workflows');
const pe2Routes = require('./routes/pe2');
const pe25Routes = require('./routes/pe25'); // PE2.5 Unified AI Tool Builder
const userStorageRoutes = require('./routes/user-storage');
const aiAnalyticsRoutes = require('./routes/ai-analytics');
const permissionsRoutes = require('./routes/permissions');
const freemiumRoutes = require('./routes/freemium');
const adminSystemRoutes = require('./routes/admin-system');
const paymentsRoutes = require('./routes/payments'); // Payment gateway settings and checkout
const capabilitiesRoutes = require('./routes/capabilities'); // Capability system for PE 2.5
const toolAuthRoutes = require('./routes/tool-auth'); // Tool-specific user authentication
const toolUsersRoutes = require('./routes/tool-users'); // Tool user management (admin)
const toolRolesRoutes = require('./routes/tool-roles'); // Tool role management (admin)

// Import services
const { initializeDatabase } = require('./config/database');
const { initializeRedis } = require('./config/redis');
const { logger } = require('./utils/logger');
const fileStorage = require('./services/fileStorage');
const scheduledJobsService = require('./services/scheduledJobsService');
const freemiumCleanupService = require('./services/freemiumCleanupService');

// Create Express app
const app = express();
const PORT = process.env.PORT || 3001;

// Trust proxy configuration
// This setting is critical for security to prevent IP spoofing
// We need to be very specific about when to trust proxy headers
const getTrustProxySetting = () => {
    // Allow environment variable override for specific deployments
    if (process.env.TRUST_PROXY_HOPS !== undefined) {
        const hops = parseInt(process.env.TRUST_PROXY_HOPS);
        return hops === 0 ? false : hops;
    }
    
    // Production: trust 1 proxy (nginx reverse proxy)
    if (process.env.NODE_ENV === 'production') {
        return 1;
    }
    
    // Development on Replit: trust 1 proxy (Replit's proxy)
    // Detect Replit environment by checking for REPL_ID or REPLIT_DB_URL
    if (process.env.REPL_ID || process.env.REPLIT_DB_URL) {
        return 1;
    }
    
    // Local development with no proxy: don't trust any proxy headers
    return false;
};

const trustProxySetting = getTrustProxySetting();
app.set('trust proxy', trustProxySetting);

// Log the trust proxy configuration for debugging
logger.info(`Trust proxy configured: ${trustProxySetting === false ? 'disabled (direct connection)' : `${trustProxySetting} hop(s)`}`);

// Security middleware
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://cdn.tailwindcss.com", "https://cdnjs.cloudflare.com", "https://fonts.googleapis.com"],
            scriptSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net", "https://cdn.tailwindcss.com", "https://cdnjs.cloudflare.com"],
            fontSrc: ["'self'", "https://cdnjs.cloudflare.com", "https://fonts.gstatic.com", "data:"],
            imgSrc: ["'self'", "data:", "https:", "blob:"],
            connectSrc: ["'self'", "https://api.stripe.com", "https://api.square.com", "https://api.paypal.com", "https://api.anthropic.com", "https://api.openai.com"],
            frameSrc: ["'self'", "https://js.stripe.com"],
            workerSrc: ["'self'", "blob:"],
        },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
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

            // Allow configured domains and tool subdomains for both .ca and .com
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
    // Explicitly allow CSRF token header for cross-origin requests
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'x-csrf-token'],
    // Expose CSRF token header in responses so frontend can read it
    exposedHeaders: ['X-CSRF-Token'],
    optionsSuccessStatus: 200
};

app.use(cors(corsOptions));

// Session configuration with Redis store for production
const sessionConfig = {
    secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production',
        httpOnly: true,
        sameSite: 'strict',
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
};

// Use Redis store in production to avoid memory leaks
if (process.env.REDIS_ENABLED === 'true') {
    const redis = require('redis');
    const redisClient = redis.createClient({
        socket: {
            host: process.env.REDIS_HOST || 'localhost',
            port: parseInt(process.env.REDIS_PORT) || 6379
        },
        password: process.env.REDIS_PASSWORD || undefined
    });

    // Connect Redis client (async but store handles it gracefully)
    redisClient.connect().catch(err => {
        logger.error('Redis session store connection error:', err);
    });

    redisClient.on('error', (err) => {
        logger.error('Redis session client error:', err);
    });

    redisClient.on('connect', () => {
        logger.info('Redis session store connected');
    });

    sessionConfig.store = new RedisStore({ client: redisClient, prefix: 'sess:' });
    logger.info('Session store: Redis');
} else {
    logger.warn('Session store: MemoryStore (not recommended for production)');
}

app.use(session(sessionConfig));

// Body parsing middleware with enhanced limits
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

// Cookie parser middleware (required for CSRF)
app.use(cookieParser());

// CSRF Protection middleware (disabled in development)
if (process.env.NODE_ENV === 'production') {
    app.use(csrfProtection());
    app.use(csrfTokenMiddleware);
} else {
    // In development, provide a dummy CSRF token function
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

// Custom IP key generator for rate limiting
// This ensures proper IP extraction and prevents spoofing
const getClientIp = (req) => {
    const trustProxy = req.app.get('trust proxy');

    // If trust proxy is enabled, use req.ip which Express populates from X-Forwarded-For
    if (trustProxy !== false && trustProxy !== 'false') {
        let ip = req.ip || req.socket.remoteAddress;

        // Normalize IPv6 addresses
        if (ip === '::1' || ip === '::ffff:127.0.0.1') {
            ip = '127.0.0.1';
        }

        // Handle IPv4-mapped IPv6 addresses (::ffff:192.168.1.1)
        if (ip && ip.startsWith('::ffff:')) {
            ip = ip.substring(7);
        }

        // Validate IP format to prevent injection attacks
        const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;
        const ipv6Regex = /^([0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}$/;

        if (!ipv4Regex.test(ip) && !ipv6Regex.test(ip)) {
            logger.warn(`Invalid IP format from trusted proxy: ${ip}, using socket address`);
            ip = req.socket.remoteAddress || 'unknown';
        }

        return ip;
    }

    // Trust proxy is disabled - use anti-spoofing logic
    const directConnection = req.socket.remoteAddress;
    const isLocalConnection = directConnection === '127.0.0.1' ||
                             directConnection === '::1' ||
                             directConnection === '::ffff:127.0.0.1';

    // If it's a direct localhost connection and has X-Forwarded-For,
    // it's likely a spoofing attempt (localhost shouldn't proxy when trust proxy is disabled)
    if (isLocalConnection && req.headers['x-forwarded-for']) {
        logger.warn(`IP spoofing attempt detected (trust proxy disabled) - ignoring X-Forwarded-For: ${req.headers['x-forwarded-for']}`);
        return '127.0.0.1';
    }

    // Use direct connection IP
    let ip = req.socket.remoteAddress;

    // Normalize IPv6 addresses
    if (ip === '::1' || ip === '::ffff:127.0.0.1') {
        ip = '127.0.0.1';
    }

    // Handle IPv4-mapped IPv6 addresses
    if (ip && ip.startsWith('::ffff:')) {
        ip = ip.substring(7);
    }

    return ip;
};

// Rate limiting with secure IP detection
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 500, // Increased from 100 - allows normal browsing without hitting limit
    message: { error: 'Too many requests from this IP, please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
    // Custom key generator to properly extract IP
    keyGenerator: (req) => {
        return getClientIp(req);
    },
    // Skip failed requests from counting against the limit
    skipFailedRequests: false,
    // Skip successful requests from counting (disabled by default)
    skipSuccessfulRequests: false,
    // Skip rate limiting for high-frequency endpoints
    skip: (req) => {
        // Exempt public settings endpoint (called on every page load)
        if (req.path === '/settings/public') {
            return true;
        }
        // Exempt InstaVibe project status checks for authenticated users
        if (req.path.match(/^\/instavibe\/projects\/[a-f0-9-]+$/) && req.method === 'GET' && req.headers.authorization) {
            return true;
        }
        return false;
    }
});

app.use('/api/', limiter);

// Request timeout middleware for AI-heavy endpoints (3 minutes)
// PE 2.5 wizard tools with many fields can take 90+ seconds for AI to generate
const aiTimeoutMiddleware = (req, res, next) => {
    // Set timeout for AI endpoints to 3 minutes (matches Anthropic SDK timeout)
    req.setTimeout(180000);
    res.setTimeout(180000);

    // Set a backup timeout that sends error if response not sent
    const timeoutId = setTimeout(() => {
        if (!res.headersSent) {
            logger.error(`Request timeout: ${req.method} ${req.path}`);
            res.status(504).json({
                success: false,
                error: 'Request timeout',
                message: 'The AI request took too long to process. Please try again with a simpler request.'
            });
        }
    }, 175000); // 175s to give 5s buffer before socket timeout

    // Clear timeout on response finish
    res.on('finish', () => clearTimeout(timeoutId));
    res.on('close', () => clearTimeout(timeoutId));

    next();
};

// Apply AI timeout to PE2.5 and PE2 chat endpoints
app.use('/api/pe25/chat', aiTimeoutMiddleware);
app.use('/api/pe25/analyze', aiTimeoutMiddleware);
app.use('/api/pe2/generate', aiTimeoutMiddleware);
app.use('/api/instavibe', aiTimeoutMiddleware);

// Stricter rate limit for auth endpoints
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: process.env.NODE_ENV === 'production' ? 20 : 100, // Increased from 5 to 20 for production
    message: { error: 'Too many authentication attempts, please try again later.' },
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    // Use the same secure IP extraction
    keyGenerator: (req) => {
        return getClientIp(req);
    },
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);

// Even stricter rate limit for registration (prevent mass account creation)
const registrationLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour window
    max: process.env.NODE_ENV === 'production' ? 5 : 50, // 5 registrations per hour per IP
    message: {
        error: 'Too many accounts created',
        message: 'Too many registration attempts from this IP address. Please try again later.'
    },
    skipSuccessfulRequests: false, // Count all attempts, not just failures
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        return getClientIp(req);
    },
});
app.use('/api/auth/register', registrationLimiter);

// Static files (for uploaded content)
app.use('/uploads', express.static(path.join(__dirname, '../../uploads')));

// Static files for SDK (public)
app.use('/sdk', express.static(path.join(__dirname, '../../public/sdk')));

// Protected dashboard route (requires superadmin authentication)
const fs = require('fs').promises;

app.get('/dashboard/freemium-analytics', authenticate, async (req, res) => {
    try {
        // Only allow superadmin to access dashboard
        if (req.user.role !== 'superadmin') {
            return res.status(403).send(`
                <!DOCTYPE html>
                <html>
                <head>
                    <title>Access Denied</title>
                    <style>
                        body { font-family: Arial, sans-serif; text-align: center; padding: 50px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; }
                        .error-box { background: rgba(255,255,255,0.1); padding: 40px; border-radius: 10px; max-width: 500px; margin: 0 auto; }
                        h1 { font-size: 48px; margin: 0; }
                        p { font-size: 18px; }
                        a { color: white; text-decoration: underline; }
                    </style>
                </head>
                <body>
                    <div class="error-box">
                        <h1>403</h1>
                        <p>Access Denied - Superadmin Only</p>
                        <p style="font-size: 14px; margin-top: 20px;">This dashboard is restricted to system administrators.</p>
                        <p style="font-size: 14px; margin-top: 20px;"><a href="https://prompt-machine.com">Return to Home</a></p>
                    </div>
                </body>
                </html>
            `);
        }

        // Serve the dashboard HTML
        const dashboardPath = path.join(__dirname, '../../public/dashboard/freemium-analytics.html');
        const dashboardHTML = await fs.readFile(dashboardPath, 'utf-8');

        res.setHeader('Content-Type', 'text/html');
        res.send(dashboardHTML);
    } catch (error) {
        logger.error('Dashboard serve error:', error);
        res.status(500).send('Error loading dashboard');
    }
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: process.env.NODE_ENV || 'development'
    });
});

// Multi-Tenant SAAS Middleware
// CRITICAL: These must run BEFORE authentication middleware
// 1. Identify tenant from subdomain
app.use('/api/', identifyTenant);

// 2. Assign package context (anonymous for unauthenticated, user package for authenticated)
// This runs AFTER authenticate where it exists, but handles unauthenticated gracefully
app.use('/api/', assignPackageContext);

// 3. Enforce tenant isolation (prevents cross-tenant data access)
app.use('/api/', enforceTenantIsolation);

// API Routes
app.use('/api/tenant', tenantRoutes);  // Tenant information and branding (public)
app.use('/api/auth', authRoutes);

// Tools router (mounted early to handle public endpoints without auth)
// Note: routes/tools.js has public endpoints (execute, public/:slug) without authentication
app.use('/api/tools', toolRoutes);

// Mount permissions routes BEFORE user routes to avoid :id param conflicts
app.use('/api', permissionsRoutes); // Permission management (auth handled internally)
app.use('/api/users', authenticate, userRoutes);
app.use('/api/user', authenticate, userRoutes)
app.use('/api/dashboard', authenticate, dashboardRoutes);
app.use('/api/expertise', authenticate, expertiseRoutes);
app.use('/api/deployments', authenticate, deploymentRoutes);
app.use('/api/clients', authenticate, clientRoutes);
app.use('/api/billing', authenticate, billingRoutes);
app.use('/api/subscriptions', subscriptionRoutes); // Some endpoints require auth
app.use('/api/analytics', analyticsRoutes); // Some endpoints public
app.use('/api/marketplace', marketplaceRoutes); // Some endpoints public
app.use('/api/output-gallery', outputGalleryRoutes); // Public gallery for tool outputs (some endpoints require auth)
app.use('/api/storage', userStorageRoutes); // User file storage management (requires auth)
app.use('/api/support', authenticate, supportRoutes);
app.use('/api/settings', settingsRoutes); // Public /public endpoint, auth handled internally for admin endpoints
app.use('/api/admin/system', adminSystemRoutes); // System operations (API testing, DB info, backups) - superadmin only
app.use('/api/maintenance', require('./routes/maintenance')); // Maintenance tools (superadmin only)
app.use('/api/modules', moduleRoutes); // Some endpoints public, some require auth
app.use('/api/packages', packageRoutes); // Some endpoints public, admin endpoints require auth
app.use('/api/custom-packages', authenticate, customPackageRoutes);
app.use('/api/expert-options', expertOptionsRoutes);
app.use('/api/waitlist', waitlistRoutes); // Public endpoint for waitlist signups
app.use('/api/prompt-engineer/v2', promptEngineerV2Routes); // Prompt Engineer v2 Universal Generator
app.use('/api/prompt-engineer/enhanced-demo', enhancedDemoRoutes); // Enhanced Demo v4.0.1
app.use('/api/version', require('./routes/version')); // Semantic Versioning System
app.use('/api/api-config', authenticate, aiConfigRoutes); // AI Configuration (admin only)
app.use('/api/ai-models', aiModelsRoutes); // Dynamic AI model management
app.use('/api/advertising', advertisingRoutes); // Advertising configuration (requires auth)
app.use('/api/freemium', freemiumRoutes); // Freemium features and usage limits (auth handled internally)
app.use('/api/tools', authenticate, toolsOptimizeRoutes); // Tool AI optimization endpoints
app.use('/api/models', authenticate, modelsRoutes); // AI model management endpoints
app.use('/api/ai-settings', authenticate, aiSettingsRoutes); // AI optimization global settings (admin only)
app.use('/api/ai-settings-unified', authenticate, aiSettingsUnifiedRoutes); // Unified AI settings management (super admin only)
app.use('/api/ai-analytics', aiAnalyticsRoutes); // AI cost monitoring and analytics (auth handled internally) v4.0.1
app.use('/api/files', filesRoutes); // File management (auth handled internally)
app.use('/api/media', mediaRoutes); // Media generation (PDF, images, GIFs) - auth handled internally
app.use('/api/pdf-storage', authenticate, pdfStorageRoutes); // PDF storage management (requires auth) v4.0.1
app.use('/api/api-keys', authenticate, apiKeysRoutes); // API key management (requires auth)
app.use('/api/scheduled-jobs', authenticate, scheduledJobsRoutes); // Scheduled jobs automation (requires auth)
app.use('/api/batch', authenticate, batchProcessingRoutes); // Batch processing (requires auth)
app.use('/api/model-router', authenticate, modelRouterRoutes); // AI model router for cost optimization (requires auth)
app.use('/api/workflows', authenticate, workflowsRoutes); // Workflow engine for tool chaining (requires auth)
app.use('/api/pe2', authenticate, pe2Routes); // Prompt Engineer 2 v1.0.0-beta - Advanced AI Tool Builder (requires auth)
app.use('/api/pe25', authenticate, pe25Routes); // PE2.5 Unified AI Tool Builder v2.5.0-beta (requires auth)
app.use('/api/pe2-runtime', require('./routes/pe2-runtime')); // PE2 Runtime for executing deployed PE2 tools (public)
app.use('/api/subtool', require('./routes/subtool')); // Sub-tool management API (auth required for creation)
app.use('/api/subtool-runtime', require('./routes/subtool-runtime')); // Sub-tool runtime for nested deployments (public access)
app.use('/api/instavibe', require('./routes/instavibe')); // InstaVibe AI web app builder v1.0.0-beta (auth handled per endpoint)
app.use('/api/payments', paymentsRoutes); // Payment gateway settings and checkout (auth handled per endpoint)
app.use('/api/capabilities', capabilitiesRoutes); // Capability system for PE 2.5 AI (auth handled internally)
app.use('/api/monetizer', require('./routes/monetizer')); // AI Content Monetizer module (auth handled per endpoint)
app.use('/api/directory', require('./routes/directory')); // Public SEO directory (no auth - public)
app.use('/api/tool-auth', toolAuthRoutes); // Tool-specific user authentication (public endpoints)
app.use('/api/tool-admin', toolUsersRoutes); // Tool user management (requires tool admin)
app.use('/api/tool-admin', toolRolesRoutes); // Tool role and permission management (requires tool admin)

// Webhook endpoints (no auth required, validated by signature)
app.use('/api/webhooks/stripe', express.raw({ type: 'application/json' }), require('./routes/webhooks/stripe'));
app.use('/api/webhooks/square', require('./routes/webhooks/square'));
app.use('/api/webhooks/paypal', require('./routes/webhooks/paypal'));

// Dynamic sitemap endpoint - auto-updates when tools are created/deleted
app.get('/sitemap.xml', async (req, res) => {
    try {
        const directoryService = require('./services/directoryService');
        const today = new Date().toISOString().split('T')[0];

        // Static pages
        const staticPages = [
            { loc: 'https://prompt-machine.com/', priority: '1.0', changefreq: 'weekly' },
            { loc: 'https://prompt-machine.com/login.html', priority: '0.7', changefreq: 'monthly' },
            { loc: 'https://prompt-machine.com/register.html', priority: '0.7', changefreq: 'monthly' },
            { loc: 'https://prompt-machine.com/directory/', priority: '0.9', changefreq: 'daily' },
            { loc: 'https://prompt-machine.com/directory/pe25/', priority: '0.9', changefreq: 'daily' },
            { loc: 'https://prompt-machine.com/directory/pe2/', priority: '0.9', changefreq: 'daily' },
            { loc: 'https://prompt-machine.com/directory/instavibe/', priority: '0.9', changefreq: 'daily' },
            { loc: 'https://prompt-machine.com/directory/monetizer/', priority: '0.9', changefreq: 'daily' },
            { loc: 'https://prompt-machine.com/gallery/', priority: '0.8', changefreq: 'daily' },
            { loc: 'https://prompt-machine.com/legal/about.html', priority: '0.6', changefreq: 'monthly' },
            { loc: 'https://prompt-machine.com/legal/privacy-policy.html', priority: '0.6', changefreq: 'monthly' },
            { loc: 'https://prompt-machine.com/legal/terms-of-service.html', priority: '0.6', changefreq: 'monthly' },
            { loc: 'https://prompt-machine.com/legal/cookie-policy.html', priority: '0.5', changefreq: 'monthly' },
            { loc: 'https://prompt-machine.com/legal/disclaimer.html', priority: '0.5', changefreq: 'monthly' },
            { loc: 'https://prompt-machine.com/legal/contact.html', priority: '0.6', changefreq: 'monthly' }
        ];

        // Get all directory items
        const directory = await directoryService.getDirectory();

        let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
        xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

        // Add static URLs
        for (const page of staticPages) {
            xml += `  <url>\n`;
            xml += `    <loc>${page.loc}</loc>\n`;
            xml += `    <priority>${page.priority}</priority>\n`;
            xml += `    <changefreq>${page.changefreq}</changefreq>\n`;
            xml += `    <lastmod>${today}</lastmod>\n`;
            xml += `  </url>\n`;
        }

        // Add dynamic URLs from directory (all deployed tools/content)
        for (const category of Object.keys(directory)) {
            for (const item of directory[category]) {
                const lastmod = item.updated_at ? new Date(item.updated_at).toISOString().split('T')[0] : today;
                xml += `  <url>\n`;
                xml += `    <loc>${item.url}</loc>\n`;
                xml += `    <priority>0.7</priority>\n`;
                xml += `    <changefreq>weekly</changefreq>\n`;
                xml += `    <lastmod>${lastmod}</lastmod>\n`;
                xml += `  </url>\n`;
            }
        }

        xml += '</urlset>';

        res.set('Content-Type', 'application/xml');
        res.set('Cache-Control', 'public, max-age=3600'); // Cache for 1 hour
        res.send(xml);
    } catch (error) {
        logger.error('Sitemap generation error:', error);
        res.status(500).send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>');
    }
});

// 404 handler
app.use((req, res, next) => {
    res.status(404).json({
        error: 'Not Found',
        message: `The requested resource ${req.originalUrl} was not found on this server.`,
        timestamp: new Date().toISOString()
    });
});

// Global error handler
app.use(errorHandler);

// Initialize services and start server
async function startServer() {
    try {
        // Initialize database connection
        await initializeDatabase();
        logger.info('Database connected successfully');

        // Initialize Redis (optional, will work without it)
        try {
            await initializeRedis();
            logger.info('Redis connected successfully');
        } catch (redisError) {
            logger.warn('Redis connection failed, continuing without cache:', redisError.message);
        }

        // Initialize file storage directories
        try {
            await fileStorage.initialize();
            logger.info('File storage initialized successfully');
        } catch (storageError) {
            logger.error('File storage initialization failed:', storageError.message);
            throw storageError;
        }

        // Initialize scheduled jobs service
        try {
            await scheduledJobsService.initializeScheduler();
            logger.info('Scheduled jobs service initialized successfully');
        } catch (schedulerError) {
            logger.warn('Scheduler initialization failed, continuing without automation:', schedulerError.message);
        }

        // Initialize AI model sync job
        try {
            const modelSyncJob = require('./jobs/modelSyncJob');
            modelSyncJob.init();
            logger.info('AI model sync job initialized');
        } catch (modelSyncError) {
            logger.warn('Model sync job initialization failed:', modelSyncError.message);
        }

        // Initialize freemium cleanup job (runs daily at 2 AM)
        try {
            // Schedule daily cleanup at 2 AM
            const cleanupTime = new Date();
            cleanupTime.setHours(2, 0, 0, 0);

            // Calculate time until next 2 AM
            const now = new Date();
            let msUntilCleanup = cleanupTime - now;
            if (msUntilCleanup < 0) {
                // If 2 AM already passed today, schedule for tomorrow
                msUntilCleanup += 24 * 60 * 60 * 1000;
            }

            // Schedule first run
            setTimeout(async () => {
                // Run cleanup with error handling
                try {
                    await freemiumCleanupService.runCleanup();
                } catch (error) {
                    logger.error('Scheduled cleanup job failed:', error);
                }

                // Then run every 24 hours
                setInterval(async () => {
                    try {
                        await freemiumCleanupService.runCleanup();
                    } catch (error) {
                        logger.error('Scheduled cleanup job failed:', error);
                    }
                }, 24 * 60 * 60 * 1000); // 24 hours
            }, msUntilCleanup);

            logger.info(`🧹 Freemium cleanup job scheduled`, {
                firstRun: new Date(Date.now() + msUntilCleanup).toISOString(),
                schedule: 'Daily at 2:00 AM'
            });
        } catch (cleanupError) {
            logger.warn('Freemium cleanup job initialization failed:', cleanupError.message);
        }

        // Start server on localhost (backend)
        const server = app.listen(PORT, 'localhost', () => {
            logger.info(`🚀 Prompt Machine API Server v4.3.1`);
            logger.info(`🔐 RBAC Permission System Active`);
            logger.info(`📡 Server running on localhost:${PORT}`);
            logger.info(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
            logger.info(`🔗 API URL: ${process.env.API_URL || `http://localhost:${PORT}`}`);

            if (process.env.NODE_ENV === 'production') {
                logger.info('✅ Production mode - all security features enabled');
            } else {
                logger.warn('⚠️  Development mode - some security features may be relaxed');
            }
        });

        // Configure server timeouts for long-running AI requests
        // PE 2.5 wizard tools can take 90+ seconds to generate
        server.timeout = 200000;        // 200 seconds overall request timeout
        server.keepAliveTimeout = 65000; // Keep-alive timeout (slightly higher than nginx)
        server.headersTimeout = 70000;   // Headers timeout (must be > keepAliveTimeout)
        logger.info(`Server timeouts configured: request=${server.timeout}ms, keepAlive=${server.keepAliveTimeout}ms`);

        // Graceful shutdown
        process.on('SIGTERM', shutDown);
        process.on('SIGINT', shutDown);

        async function shutDown() {
            logger.info('Received shutdown signal, closing server gracefully...');

            // Shutdown scheduler first
            try {
                await scheduledJobsService.shutdownScheduler();
                logger.info('Scheduler shutdown complete');
            } catch (schedulerError) {
                logger.warn('Scheduler shutdown failed:', schedulerError.message);
            }

            server.close(() => {
                logger.info('HTTP server closed');

                // Close database connections
                const { pool } = require('./config/database');
                pool.end(() => {
                    logger.info('Database connections closed');
                    process.exit(0);
                });
            });

            // Force close after 30 seconds
            setTimeout(() => {
                logger.error('Could not close connections in time, forcefully shutting down');
                process.exit(1);
            }, 30000);
        }

    } catch (error) {
        logger.error('Failed to start server:', error);
        process.exit(1);
    }
}

// Start the server
startServer();

module.exports = app;
