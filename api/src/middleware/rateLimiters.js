/**
 * Rate Limiting Middleware
 * Comprehensive rate limiting for different endpoint types
 *
 * Fixes Bug #8: No rate limiting on public endpoints
 *
 * @version 1.0.0
 * @date 2025-11-16
 */

const rateLimit = require('express-rate-limit');
const { logger } = require('../utils/logger');

/**
 * Rate limiter for public freemium endpoints
 * These endpoints are called frequently by deployed tools
 * Allow generous limits but prevent abuse
 */
const freemiumPublicLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute window
    max: 120, // 120 requests per minute per IP (2 per second)
    message: {
        error: 'Too many requests',
        message: 'You have exceeded the rate limit for this endpoint. Please try again in a minute.',
        retry_after: 60
    },
    standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
    legacyHeaders: false, // Disable `X-RateLimit-*` headers
    handler: (req, res) => {
        logger.warn(`Rate limit exceeded for freemium endpoint: ${req.ip} - ${req.path}`);
        res.status(429).json({
            error: 'Too many requests',
            message: 'You have exceeded the rate limit. Please try again in a minute.',
            retry_after: 60
        });
    },
    skip: (req) => {
        // Skip rate limiting for authenticated admins (for testing)
        if (req.user && req.user.role === 'super_admin') {
            return true;
        }
        return false;
    }
});

/**
 * Stricter rate limiter for tracking endpoints
 * These write to database and should have tighter limits
 */
const freemiumTrackingLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute window
    max: 60, // 60 requests per minute per IP (1 per second)
    message: {
        error: 'Too many tracking requests',
        message: 'You are sending tracking data too frequently. Please slow down.',
        retry_after: 60
    },
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
        logger.warn(`Rate limit exceeded for tracking endpoint: ${req.ip} - ${req.path} - tool_id: ${req.body?.tool_id}`);
        res.status(429).json({
            error: 'Too many tracking requests',
            message: 'Please slow down. You are sending tracking data too frequently.',
            retry_after: 60
        });
    },
    skip: (req) => {
        if (req.user && req.user.role === 'super_admin') {
            return true;
        }
        return false;
    }
});

/**
 * Rate limiter for analytics endpoints
 * Less strict since these are authenticated and read-only
 */
const analyticsLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute window
    max: 30, // 30 requests per minute
    message: {
        error: 'Too many analytics requests',
        message: 'Please wait before requesting analytics again.',
        retry_after: 60
    },
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => {
        if (req.user && req.user.role === 'super_admin') {
            return true;
        }
        return false;
    }
});

/**
 * General API rate limiter (fallback for all endpoints)
 */
const generalApiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 500, // 500 requests per 15 minutes
    message: {
        error: 'Too many requests',
        message: 'You have exceeded the general API rate limit. Please try again later.',
        retry_after: 900
    },
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => {
        // Skip for authenticated users (they have their own limits)
        if (req.user) {
            return true;
        }
        return false;
    }
});

/**
 * Very strict rate limiter for authentication endpoints
 * Prevent brute force attacks
 */
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10, // 10 attempts per 15 minutes
    message: {
        error: 'Too many authentication attempts',
        message: 'Too many login attempts. Please try again in 15 minutes.',
        retry_after: 900
    },
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
        logger.warn(`Rate limit exceeded for auth endpoint: ${req.ip} - ${req.path}`);
        res.status(429).json({
            error: 'Too many authentication attempts',
            message: 'Too many login attempts from this IP. Please try again in 15 minutes.',
            retry_after: 900
        });
    }
});

/**
 * Rate limiter for deployment/tool creation
 * These are resource-intensive operations
 */
const deploymentLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 20, // 20 deployments per hour
    message: {
        error: 'Too many deployment requests',
        message: 'You have reached the deployment limit. Please wait before deploying again.',
        retry_after: 3600
    },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        // Use user ID for authenticated users, IP for anonymous
        return req.user?.id || req.ip;
    }
});

/**
 * Helper to create custom rate limiter
 */
function createRateLimiter(options) {
    return rateLimit({
        windowMs: options.windowMs || 60 * 1000,
        max: options.max || 60,
        message: options.message || { error: 'Too many requests' },
        standardHeaders: true,
        legacyHeaders: false,
        ...options
    });
}

module.exports = {
    freemiumPublicLimiter,
    freemiumTrackingLimiter,
    analyticsLimiter,
    generalApiLimiter,
    authLimiter,
    deploymentLimiter,
    createRateLimiter
};
