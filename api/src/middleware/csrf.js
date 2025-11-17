// CSRF Protection Middleware
// Implements Cross-Site Request Forgery protection using double-submit cookies

const crypto = require('crypto');
const { logger } = require('../utils/logger');
const { generateCSRFToken, validateCSRFToken } = require('../utils/security');

// CSRF configuration
const CSRF_COOKIE_NAME = 'csrf-token';
const CSRF_HEADER_NAME = 'x-csrf-token';
const CSRF_FIELD_NAME = '_csrf';
const CSRF_TOKEN_LENGTH = 32;
const CSRF_COOKIE_MAX_AGE = 86400000; // 24 hours

// Methods that require CSRF protection
const PROTECTED_METHODS = ['POST', 'PUT', 'DELETE', 'PATCH'];

// Paths to exclude from CSRF protection (webhooks need to be excluded)
// NOTE: Paths are checked AFTER Express routing, so /api prefix is often stripped
// Include both versions for compatibility
const EXCLUDED_PATHS = [
    // With /api prefix (for req.originalUrl)
    '/api/webhooks/stripe',
    '/api/webhooks/square',
    '/api/webhooks/paypal',
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/forgot-password',
    '/api/auth/reset-password',
    '/api/auth/verify-email',
    '/api/tools/execute', // Public tool execution endpoint (for deployed tools)
    '/api/analytics/track', // Public tracking endpoint
    '/api/output-gallery/vote', // Public voting endpoint (anonymous engagement)
    '/api/output-gallery/share', // Public share tracking endpoint
    '/api/output-gallery/favorite', // Public favorites endpoint
    '/api/output-gallery/save', // Public endpoint for saving tool outputs from deployed tools
    '/api/prompt-engineer/enhanced-demo/update-all-descriptions', // Admin bulk update (protected by auth + authorize)
    '/api/pe2-runtime/execute', // Public PE2 tool execution endpoint (for deployed PE2 tools)
    '/api/pe2-runtime/generate-pdf', // Public PE2 PDF generation endpoint
    '/api/pe2-runtime/generate-image', // Public PE2 image generation endpoint
    '/api/pe2-runtime/download-temp', // Public PE2 temp file download endpoint
    '/api/freemium/check-feature', // Public freemium feature checking (for deployed tools)
    '/api/freemium/check-limit', // Public usage limit checking (for deployed tools)
    '/api/freemium/track-usage', // Public usage tracking (for deployed tools)
    '/api/freemium/track-conversion', // Public conversion tracking (for deployed tools)
    '/api/freemium/atomic-check-track', // ATOMIC check-and-track (RECOMMENDED - prevents race conditions)
    '/api/advertising/track', // Public ad tracking endpoint (for deployed tools)
    // Without /api prefix (for req.path after routing)
    '/webhooks/stripe',
    '/webhooks/square',
    '/webhooks/paypal',
    '/auth/login',
    '/auth/register',
    '/auth/forgot-password',
    '/auth/reset-password',
    '/auth/verify-email',
    '/tools/execute',
    '/analytics/track',
    '/output-gallery/vote',
    '/output-gallery/share',
    '/output-gallery/favorite',
    '/output-gallery/save',
    '/pe2-runtime/execute',
    '/pe2-runtime/generate-pdf',
    '/pe2-runtime/generate-image',
    '/pe2-runtime/download-temp',
    '/freemium/check-feature',
    '/freemium/check-limit',
    '/freemium/track-usage',
    '/freemium/track-conversion',
    '/freemium/atomic-check-track',
    '/advertising/track'
];

// Generate and attach CSRF token to request
function generateToken(req, res) {
    const token = generateCSRFToken();
    
    // Store token in session
    if (req.session) {
        req.session.csrfToken = token;
    }
    
    // Set token in cookie (double-submit pattern)
    res.cookie(CSRF_COOKIE_NAME, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: CSRF_COOKIE_MAX_AGE,
        path: '/'
    });
    
    // Attach token to request for API responses
    req.csrfToken = () => token;
    
    return token;
}

// Get CSRF token from request
function getTokenFromRequest(req) {
    // Check header first (preferred for API)
    const headerToken = req.headers[CSRF_HEADER_NAME];
    if (headerToken) return headerToken;
    
    // Check body (for form submissions)
    if (req.body && req.body[CSRF_FIELD_NAME]) {
        return req.body[CSRF_FIELD_NAME];
    }
    
    // Check query (less secure, but sometimes necessary)
    if (req.query && req.query[CSRF_FIELD_NAME]) {
        return req.query[CSRF_FIELD_NAME];
    }
    
    return null;
}

// CSRF Protection Middleware
function csrfProtection(options = {}) {
    const config = {
        cookie: true,
        ignoreMethods: ['GET', 'HEAD', 'OPTIONS'],
        excludedPaths: EXCLUDED_PATHS,
        ...options
    };
    
    return function csrfMiddleware(req, res, next) {
        // Check if path is excluded (check both path and originalUrl without query strings)
        const pathWithoutQuery = req.originalUrl.split('?')[0];
        const isExcluded = config.excludedPaths.some(path => {
            const matches = req.path.startsWith(path) ||
                           req.originalUrl.startsWith(path) ||
                           pathWithoutQuery.startsWith(path) ||
                           req.path === path ||
                           pathWithoutQuery === path;

            if (matches && process.env.DEBUG_CSRF) {
                logger.info(`CSRF: Excluded ${req.method} ${req.originalUrl}`);
            }

            return matches;
        });

        if (isExcluded) {
            return next();
        }
        
        // Skip CSRF for safe methods
        if (config.ignoreMethods.includes(req.method)) {
            // Generate token for GET requests (to be included in forms)
            if (!req.cookies[CSRF_COOKIE_NAME]) {
                generateToken(req, res);
            } else {
                req.csrfToken = () => req.cookies[CSRF_COOKIE_NAME];
            }
            return next();
        }
        
        // For protected methods, validate CSRF token
        if (PROTECTED_METHODS.includes(req.method)) {
            const cookieToken = req.cookies[CSRF_COOKIE_NAME];
            const requestToken = getTokenFromRequest(req);
            
            // Check if tokens exist
            if (!cookieToken || !requestToken) {
                logger.warn(`CSRF token missing for ${req.method} ${req.path} from ${req.ip}`);
                return res.status(403).json({
                    error: 'CSRF token missing',
                    message: 'This request requires a valid CSRF token'
                });
            }
            
            // Validate tokens match (timing-safe comparison)
            if (!validateCSRFToken(cookieToken, requestToken)) {
                logger.warn(`CSRF token mismatch for ${req.method} ${req.path} from ${req.ip}`);
                return res.status(403).json({
                    error: 'CSRF token invalid',
                    message: 'The CSRF token is invalid or expired'
                });
            }
            
            // Token is valid, regenerate for next request
            generateToken(req, res);
        }
        
        next();
    };
}

// Middleware to add CSRF token to all responses
function csrfTokenMiddleware(req, res, next) {
    // Add CSRF token to response locals for templates
    if (req.csrfToken) {
        res.locals.csrfToken = req.csrfToken();
        
        // Add token to response headers for API clients
        res.setHeader('X-CSRF-Token', req.csrfToken());
    }
    
    next();
}

// Helper to get CSRF token for API responses
function getCSRFToken(req, res) {
    const token = generateToken(req, res);
    
    res.json({
        success: true,
        csrfToken: token
    });
}

// Error handler for CSRF failures
function csrfErrorHandler(err, req, res, next) {
    if (err.code === 'EBADCSRFTOKEN') {
        logger.warn(`CSRF error for ${req.method} ${req.path} from ${req.ip}`);
        res.status(403).json({
            error: 'CSRF validation failed',
            message: 'Form submission failed. Please refresh and try again.'
        });
    } else {
        next(err);
    }
}

module.exports = {
    csrfProtection,
    csrfTokenMiddleware,
    getCSRFToken,
    csrfErrorHandler,
    generateToken,
    CSRF_COOKIE_NAME,
    CSRF_HEADER_NAME
};