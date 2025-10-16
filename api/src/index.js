// Prompt Machine SAAS v3.5.0rc - Main API Server
// Complete, working implementation with all features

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
const session = require('express-session');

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
const apiConfigRoutes = require('./routes/api-config');

// Import services
const { initializeDatabase } = require('./config/database');
const { initializeRedis } = require('./config/redis');
const { logger } = require('./utils/logger');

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
    optionsSuccessStatus: 200
};

app.use(cors(corsOptions));

// Session configuration (required for CSRF)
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
    // Security check: If connection is from localhost directly (not through proxy),
    // ignore any X-Forwarded-For headers to prevent spoofing
    const directConnection = req.socket.remoteAddress;
    const isLocalConnection = directConnection === '127.0.0.1' || 
                             directConnection === '::1' || 
                             directConnection === '::ffff:127.0.0.1';
    
    // If it's a direct localhost connection and has X-Forwarded-For,
    // it's likely a spoofing attempt (localhost shouldn't proxy)
    if (isLocalConnection && req.headers['x-forwarded-for']) {
        // Log potential spoofing attempt
        logger.warn(`Potential IP spoofing attempt from localhost with X-Forwarded-For: ${req.headers['x-forwarded-for']}`);
        // Use the actual connection IP, ignoring spoofed headers
        return '127.0.0.1';
    }
    
    // For non-localhost connections, use Express's req.ip which respects trust proxy
    let ip = req.ip || req.socket.remoteAddress;
    
    // Normalize IPv6 addresses
    if (ip === '::1' || ip === '::ffff:127.0.0.1') {
        ip = '127.0.0.1'; // Normalize localhost
    }
    
    // Handle IPv4-mapped IPv6 addresses (::ffff:192.168.1.1)
    if (ip && ip.startsWith('::ffff:')) {
        ip = ip.substring(7);
    }
    
    // Validate IP format to prevent injection attacks
    const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;
    const ipv6Regex = /^([0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}$/;
    
    if (!ipv4Regex.test(ip) && !ipv6Regex.test(ip)) {
        // Log suspicious IP format
        logger.warn(`Suspicious IP format detected: ${ip}, using fallback`);
        // Use a safe fallback that still allows rate limiting to work
        ip = req.socket.remoteAddress || 'unknown';
    }
    
    // Log IP extraction for debugging in development
    if (process.env.NODE_ENV === 'development' && process.env.DEBUG_RATE_LIMIT) {
        logger.debug(`Rate limit IP extraction: ${ip} from ${req.headers['x-forwarded-for'] || 'direct connection'}`);
    }
    
    return ip;
};

// Rate limiting with secure IP detection
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    message: 'Too many requests from this IP, please try again later.',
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
});

app.use('/api/', limiter);

// Stricter rate limit for auth endpoints
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: process.env.NODE_ENV === 'production' ? 5 : 100, // More reasonable dev limit
    message: 'Too many authentication attempts, please try again later.',
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    // Use the same secure IP extraction
    keyGenerator: (req) => {
        return getClientIp(req);
    },
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);

// Static files (for uploaded content)
app.use('/uploads', express.static(path.join(__dirname, '../../uploads')));

// Health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: process.env.NODE_ENV || 'development'
    });
});

// API Routes
app.use('/api/auth', authRoutes);

// Public tool endpoints (no authentication required)
app.post('/api/tools/execute', async (req, res) => {
    try {
        const { tool_id, inputs, subdomain } = req.body;
        
        if (!tool_id || !inputs) {
            return res.status(400).json({
                error: 'Missing required fields',
                message: 'tool_id and inputs are required'
            });
        }
        
        const { query } = require('./config/database');
        const { generateToolFromAI } = require('./services/aiService');
        const { logger } = require('./utils/logger');
        
        const toolResult = await query(`
            SELECT p.*, 
                   array_agg(
                       json_build_object(
                           'field_name', pf.field_name,
                           'field_label', pf.field_label,
                           'field_type', pf.field_type,
                           'field_required', pf.field_required
                       ) ORDER BY pf.sort_order
                   ) as fields
            FROM projects p
            LEFT JOIN project_fields pf ON pf.project_id = p.id
            WHERE p.id = $1
            GROUP BY p.id
        `, [tool_id]);
        
        if (toolResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found',
                message: 'The specified tool does not exist'
            });
        }
        
        const tool = toolResult.rows[0];
        
        let userPrompt = tool.prompt_template || '';
        Object.keys(inputs).forEach(key => {
            const regex = new RegExp(`{{${key}}}`, 'g');
            userPrompt = userPrompt.replace(regex, inputs[key]);
        });
        
        if (!userPrompt) {
            userPrompt = Object.entries(inputs)
                .map(([key, value]) => `${key.replace(/_/g, ' ')}: ${value}`)
                .join('\n');
        }
        
        const result = await generateToolFromAI({
            systemPrompt: tool.prompt_system || 'You are a helpful AI assistant.',
            userPrompt: userPrompt,
            temperature: tool.settings?.temperature || 0.7,
            maxTokens: tool.settings?.max_tokens || 2000
        });
        
        await query(
            `INSERT INTO tool_executions (project_id, subdomain, inputs, response, created_at)
             VALUES ($1, $2, $3, $4, NOW())
             ON CONFLICT DO NOTHING`,
            [tool_id, subdomain, JSON.stringify(inputs), result]
        ).catch(err => logger.warn('Failed to track execution:', err));
        
        res.json({
            success: true,
            result: result,
            tool_name: tool.name
        });
        
    } catch (error) {
        console.error('Tool execution error:', error);
        res.status(500).json({
            error: 'Execution failed',
            message: 'Failed to generate response'
        });
    }
});

app.get('/api/public/tools/:slug', async (req, res) => {
    try {
        const { slug } = req.params;
        const { query } = require('./config/database');
        
        const toolResult = await query(`
            SELECT p.id, p.name, p.slug, p.description, 
                   p.category, p.is_public, p.version,
                   p.settings,
                   COALESCE(
                       jsonb_agg(
                           jsonb_build_object(
                               'id', pf.id,
                               'field_name', pf.field_name,
                               'field_label', pf.field_label,
                               'field_type', pf.field_type,
                               'field_placeholder', pf.field_placeholder,
                               'field_description', pf.field_description,
                               'field_required', pf.field_required,
                               'field_default_value', pf.field_default_value
                           ) ORDER BY pf.sort_order
                       ) FILTER (WHERE pf.id IS NOT NULL),
                       '[]'::jsonb
                   ) as fields
            FROM projects p
            LEFT JOIN project_fields pf ON pf.project_id = p.id
            WHERE p.slug = $1 AND (p.is_public = true OR p.is_published = true)
            GROUP BY p.id, p.settings
        `, [slug]);
        
        if (toolResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found',
                message: 'The requested tool does not exist or is not public'
            });
        }
        
        const tool = toolResult.rows[0];
        
        const deploymentResult = await query(`
            SELECT subdomain, custom_domain, status
            FROM deployments
            WHERE project_id = $1 AND status = 'active'
            ORDER BY deployed_at DESC
            LIMIT 1
        `, [tool.id]);
        
        if (deploymentResult.rows.length > 0) {
            tool.deployment = deploymentResult.rows[0];
        }
        
        res.json({
            success: true,
            tool: tool
        });
        
    } catch (error) {
        console.error('Get public tool error:', error);
        res.status(500).json({
            error: 'Failed to retrieve tool',
            message: 'Could not load tool information'
        });
    }
});

app.use('/api/users', authenticate, userRoutes);
app.use('/api/user', authenticate, userRoutes);
app.use('/api/dashboard', authenticate, dashboardRoutes);
app.use('/api/tools', authenticate, toolRoutes);
app.use('/api/expertise', authenticate, expertiseRoutes);
app.use('/api/deployments', authenticate, deploymentRoutes);
app.use('/api/clients', authenticate, clientRoutes);
app.use('/api/billing', authenticate, billingRoutes);
app.use('/api/subscriptions', subscriptionRoutes); // Some endpoints require auth
app.use('/api/analytics', analyticsRoutes); // Some endpoints public
app.use('/api/marketplace', marketplaceRoutes); // Some endpoints public
app.use('/api/support', authenticate, supportRoutes);
app.use('/api/settings', authenticate, authorize('admin', 'superadmin'), settingsRoutes);
app.use('/api/modules', moduleRoutes); // Some endpoints public, some require auth
app.use('/api/packages', packageRoutes); // Some endpoints public, admin endpoints require auth
app.use('/api/custom-packages', authenticate, customPackageRoutes);
app.use('/api/expert-options', expertOptionsRoutes);
app.use('/api/waitlist', waitlistRoutes); // Public endpoint for waitlist signups
app.use('/api/prompt-engineer/v2', promptEngineerV2Routes); // Prompt Engineer v2 Universal Generator
app.use('/api/api-config', authenticate, apiConfigRoutes); // AI Configuration (admin only)

// Webhook endpoints (no auth required, validated by signature)
app.use('/api/webhooks/stripe', express.raw({ type: 'application/json' }), require('./routes/webhooks/stripe'));
app.use('/api/webhooks/square', require('./routes/webhooks/square'));
app.use('/api/webhooks/paypal', require('./routes/webhooks/paypal'));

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

        // Start server on localhost (backend)
        const server = app.listen(PORT, 'localhost', () => {
            logger.info(`🚀 Prompt Machine API Server v3.5.0rc`);
            logger.info(`📡 Server running on localhost:${PORT}`);
            logger.info(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
            logger.info(`🔗 API URL: ${process.env.API_URL || `http://localhost:${PORT}`}`);
            
            if (process.env.NODE_ENV === 'production') {
                logger.info('✅ Production mode - all security features enabled');
            } else {
                logger.warn('⚠️  Development mode - some security features may be relaxed');
            }
        });

        // Graceful shutdown
        process.on('SIGTERM', shutDown);
        process.on('SIGINT', shutDown);

        async function shutDown() {
            logger.info('Received shutdown signal, closing server gracefully...');
            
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
