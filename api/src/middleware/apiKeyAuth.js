/**
 * API Key Authentication Middleware
 *
 * Enables authentication via API keys for programmatic access
 * Supports both Bearer tokens and X-API-Key header
 */

const apiKeyService = require('../services/apiKeyService');
const { logger } = require('../utils/logger');

/**
 * Authenticate requests using API keys
 * Can be used as an alternative to JWT authentication
 */
async function authenticateWithApiKey(req, res, next) {
    try {
        // Check for API key in headers
        let apiKey = null;

        // Support Bearer format: Authorization: Bearer pm_xxxxx
        if (req.headers.authorization && req.headers.authorization.startsWith('Bearer pm_')) {
            apiKey = req.headers.authorization.substring(7); // Remove 'Bearer '
        }

        // Support X-API-Key header
        if (!apiKey && req.headers['x-api-key']) {
            apiKey = req.headers['x-api-key'];
        }

        if (!apiKey) {
            return res.status(401).json({
                success: false,
                error: 'Unauthorized',
                message: 'API key required. Provide via Authorization: Bearer YOUR_KEY or X-API-Key header'
            });
        }

        // Validate API key
        const validation = await apiKeyService.validateApiKey(apiKey);

        if (!validation.valid) {
            return res.status(401).json({
                success: false,
                error: 'Unauthorized',
                message: validation.reason || 'Invalid API key'
            });
        }

        // Check rate limit
        const rateLimitCheck = await apiKeyService.checkRateLimit(validation.keyId);

        if (!rateLimitCheck.allowed) {
            return res.status(429).json({
                success: false,
                error: 'Rate limit exceeded',
                message: rateLimitCheck.message,
                retryAfter: rateLimitCheck.retryAfter
            });
        }

        // Attach user and API key info to request
        req.user = {
            id: validation.userId,
            role: validation.userRole || 'user',
            apiKeyId: validation.keyId,
            permissions: validation.permissions || [],
            authMethod: 'api_key'
        };

        req.apiKey = {
            id: validation.keyId,
            name: validation.keyName,
            permissions: validation.permissions
        };

        // Log API usage (async, don't wait)
        setImmediate(() => {
            apiKeyService.logApiUsage(
                validation.keyId,
                req.path,
                req.method,
                res.statusCode,
                null, // response time will be set later
                req.ip
            ).catch(err => {
                logger.error('Failed to log API usage:', err);
            });
        });

        next();
    } catch (error) {
        logger.error('API key authentication error:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: 'Authentication failed'
        });
    }
}

/**
 * Flexible authentication middleware
 * Accepts either JWT tokens OR API keys
 * Use this for endpoints that support both authentication methods
 */
async function authenticateFlexible(req, res, next) {
    // Check if request has API key
    const hasApiKey = req.headers['x-api-key'] ||
                     (req.headers.authorization && req.headers.authorization.startsWith('Bearer pm_'));

    if (hasApiKey) {
        // Use API key authentication
        return authenticateWithApiKey(req, res, next);
    }

    // Fall back to JWT authentication
    const jwtAuth = require('./auth').authenticate;
    return jwtAuth(req, res, next);
}

/**
 * Check if API key has specific permission
 */
function requireApiPermission(permission) {
    return (req, res, next) => {
        // If authenticated via API key, check permissions
        if (req.user && req.user.authMethod === 'api_key') {
            if (!req.user.permissions || !req.user.permissions.includes(permission)) {
                return res.status(403).json({
                    success: false,
                    error: 'Forbidden',
                    message: `API key does not have required permission: ${permission}`
                });
            }
        }

        next();
    };
}

/**
 * Check if API key has any of the specified permissions
 */
function requireAnyApiPermission(permissions) {
    return (req, res, next) => {
        // If authenticated via API key, check permissions
        if (req.user && req.user.authMethod === 'api_key') {
            if (!req.user.permissions) {
                return res.status(403).json({
                    success: false,
                    error: 'Forbidden',
                    message: 'API key has no permissions'
                });
            }

            const hasPermission = permissions.some(p => req.user.permissions.includes(p));
            if (!hasPermission) {
                return res.status(403).json({
                    success: false,
                    error: 'Forbidden',
                    message: `API key must have one of: ${permissions.join(', ')}`
                });
            }
        }

        next();
    };
}

module.exports = {
    authenticateWithApiKey,
    authenticateFlexible,
    requireApiPermission,
    requireAnyApiPermission
};
