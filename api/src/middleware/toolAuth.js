/**
 * Tool-Specific Authentication Middleware
 * Handles JWT tokens and authorization for tool users (separate from PM users)
 */

const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { query } = require('../config/database');
const { logger } = require('../utils/logger');

// Tool JWT uses a different secret than PM JWT for isolation
const TOOL_JWT_SECRET = process.env.TOOL_JWT_SECRET || process.env.JWT_SECRET;
if (!TOOL_JWT_SECRET || TOOL_JWT_SECRET.length < 32) {
    throw new Error('SECURITY: TOOL_JWT_SECRET or JWT_SECRET must be set with minimum 32 characters');
}

// Token durations (can be overridden per-tool)
const DEFAULT_ACCESS_TOKEN_DURATION = 900;  // 15 minutes in seconds
const DEFAULT_REFRESH_TOKEN_DURATION = 604800;  // 7 days in seconds

/**
 * Generate access token for a tool user
 */
function generateToolAccessToken(toolUser, permissions, settings = {}) {
    const duration = settings.session_duration || DEFAULT_ACCESS_TOKEN_DURATION;

    const payload = {
        id: toolUser.id,
        toolId: toolUser.tool_id,
        email: toolUser.email,
        displayName: toolUser.display_name,
        type: 'tool_user',
        permissions: permissions || []
    };

    return jwt.sign(payload, TOOL_JWT_SECRET, {
        expiresIn: duration,
        issuer: 'prompt-machine-tool',
        audience: `tool-${toolUser.tool_id}`
    });
}

/**
 * Generate refresh token for a tool user
 */
function generateToolRefreshToken(toolUser, settings = {}) {
    const duration = settings.refresh_token_duration || DEFAULT_REFRESH_TOKEN_DURATION;

    const payload = {
        id: toolUser.id,
        toolId: toolUser.tool_id,
        type: 'tool_refresh'
    };

    return jwt.sign(payload, TOOL_JWT_SECRET, {
        expiresIn: duration,
        issuer: 'prompt-machine-tool'
    });
}

/**
 * Verify tool access token
 */
function verifyToolToken(token, expectedToolId = null) {
    try {
        const options = {
            issuer: 'prompt-machine-tool'
        };

        if (expectedToolId) {
            options.audience = `tool-${expectedToolId}`;
        }

        const decoded = jwt.verify(token, TOOL_JWT_SECRET, options);

        // Ensure it's a tool user token, not a refresh token
        if (decoded.type !== 'tool_user') {
            throw new Error('Invalid token type');
        }

        return decoded;
    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            throw new Error('Token expired');
        } else if (error.name === 'JsonWebTokenError') {
            throw new Error('Invalid token');
        }
        throw error;
    }
}

/**
 * Verify tool refresh token
 */
function verifyToolRefreshToken(token) {
    try {
        const decoded = jwt.verify(token, TOOL_JWT_SECRET, {
            issuer: 'prompt-machine-tool'
        });

        if (decoded.type !== 'tool_refresh') {
            throw new Error('Invalid token type');
        }

        return decoded;
    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            throw new Error('Refresh token expired');
        }
        throw error;
    }
}

/**
 * Hash a refresh token for storage
 */
function hashRefreshToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Resolve tool from slug and attach to request
 * This should be used before tool auth middleware
 */
async function resolveToolFromSlug(req, res, next) {
    try {
        const slug = req.params.slug || req.params.toolSlug;

        if (!slug) {
            return res.status(400).json({
                error: 'Tool slug required',
                message: 'A tool slug must be provided in the URL'
            });
        }

        // Look up tool by slug
        const result = await query(`
            SELECT p.*, tas.auth_enabled, tas.auth_mode, tas.data_scope_mode,
                   tas.allow_self_registration, tas.registration_requires_approval,
                   tas.email_verification_required, tas.session_duration,
                   tas.refresh_token_duration, tas.min_password_length,
                   tas.require_uppercase, tas.require_numbers, tas.require_special_chars
            FROM pe25_projects p
            LEFT JOIN tool_auth_settings tas ON tas.tool_id = p.id
            WHERE p.slug = $1 AND p.status = 'active'
        `, [slug]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found',
                message: 'No active tool found with this slug'
            });
        }

        req.tool = result.rows[0];
        req.toolId = result.rows[0].id;
        req.toolAuthEnabled = result.rows[0].auth_enabled || false;
        req.toolAuthSettings = {
            auth_mode: result.rows[0].auth_mode,
            data_scope_mode: result.rows[0].data_scope_mode,
            allow_self_registration: result.rows[0].allow_self_registration,
            registration_requires_approval: result.rows[0].registration_requires_approval,
            email_verification_required: result.rows[0].email_verification_required,
            session_duration: result.rows[0].session_duration,
            refresh_token_duration: result.rows[0].refresh_token_duration,
            min_password_length: result.rows[0].min_password_length,
            require_uppercase: result.rows[0].require_uppercase,
            require_numbers: result.rows[0].require_numbers,
            require_special_chars: result.rows[0].require_special_chars
        };

        next();
    } catch (error) {
        logger.error('Error resolving tool:', error);
        res.status(500).json({ error: 'Failed to resolve tool' });
    }
}

/**
 * Authenticate tool user from JWT token
 * Requires resolveToolFromSlug to be called first
 */
async function authenticateToolUser(req, res, next) {
    try {
        // Check if tool has auth enabled
        if (!req.toolAuthEnabled) {
            return res.status(400).json({
                error: 'Auth not enabled',
                message: 'This tool does not have authentication enabled'
            });
        }

        // Get token from header
        const authHeader = req.headers.authorization;

        if (!authHeader) {
            return res.status(401).json({
                error: 'Authentication required',
                message: 'No authorization header provided'
            });
        }

        // Check Bearer format
        const parts = authHeader.split(' ');
        if (parts.length !== 2 || parts[0] !== 'Bearer') {
            return res.status(401).json({
                error: 'Invalid authorization format',
                message: 'Authorization header must be in format: Bearer <token>'
            });
        }

        const token = parts[1];

        // Verify token (with tool ID check)
        const decoded = verifyToolToken(token, req.toolId);

        // Get fresh user data from database
        const result = await query(`
            SELECT tu.*,
                   array_agg(DISTINCT tr.name) FILTER (WHERE tr.name IS NOT NULL) as roles,
                   array_agg(DISTINCT tr.is_admin) FILTER (WHERE tr.is_admin IS NOT NULL) as is_admin_roles
            FROM tool_users tu
            LEFT JOIN tool_user_roles tur ON tur.tool_user_id = tu.id
                AND (tur.expires_at IS NULL OR tur.expires_at > NOW())
            LEFT JOIN tool_roles tr ON tr.id = tur.role_id
            WHERE tu.id = $1 AND tu.tool_id = $2
            GROUP BY tu.id
        `, [decoded.id, req.toolId]);

        if (result.rows.length === 0) {
            return res.status(401).json({
                error: 'User not found',
                message: 'Tool user no longer exists'
            });
        }

        const toolUser = result.rows[0];

        // Check user status
        if (toolUser.status !== 'active') {
            return res.status(401).json({
                error: 'Account inactive',
                message: `Your account is ${toolUser.status}`
            });
        }

        // Get user's effective permissions
        const permResult = await query(`
            SELECT * FROM get_tool_user_permissions($1)
        `, [toolUser.id]);

        const permissions = permResult.rows.map(r => r.permission_key);

        // Attach to request
        req.toolUser = {
            id: toolUser.id,
            toolId: toolUser.tool_id,
            email: toolUser.email,
            displayName: toolUser.display_name,
            status: toolUser.status,
            roles: toolUser.roles || [],
            isAdmin: (toolUser.is_admin_roles || []).includes(true),
            permissions: permissions
        };

        next();
    } catch (error) {
        if (error.message === 'Token expired') {
            return res.status(401).json({
                error: 'Token expired',
                message: 'Your session has expired. Please log in again.'
            });
        }

        logger.error('Tool auth error:', error);
        res.status(401).json({
            error: 'Authentication failed',
            message: error.message || 'Invalid or expired token'
        });
    }
}

/**
 * Optional tool authentication - doesn't fail if no token
 */
async function optionalToolAuth(req, res, next) {
    // If no auth header, continue without user
    if (!req.headers.authorization) {
        req.toolUser = null;
        return next();
    }

    // If auth header exists, try to authenticate
    try {
        await authenticateToolUser(req, res, (err) => {
            if (err) {
                req.toolUser = null;
            }
            next();
        });
    } catch (error) {
        req.toolUser = null;
        next();
    }
}

/**
 * Check if tool user has specific permission
 */
function authorizeToolPermission(...requiredPermissions) {
    return (req, res, next) => {
        if (!req.toolUser) {
            return res.status(401).json({
                error: 'Authentication required',
                message: 'You must be logged in to access this resource'
            });
        }

        // Admins have all permissions
        if (req.toolUser.isAdmin) {
            return next();
        }

        // Check if user has any of the required permissions
        const hasPermission = requiredPermissions.some(perm =>
            req.toolUser.permissions.includes(perm)
        );

        if (!hasPermission) {
            return res.status(403).json({
                error: 'Permission denied',
                message: `You need one of these permissions: ${requiredPermissions.join(', ')}`
            });
        }

        next();
    };
}

/**
 * Check if tool user has specific role
 */
function authorizeToolRole(...requiredRoles) {
    return (req, res, next) => {
        if (!req.toolUser) {
            return res.status(401).json({
                error: 'Authentication required',
                message: 'You must be logged in to access this resource'
            });
        }

        // Admins bypass role checks
        if (req.toolUser.isAdmin) {
            return next();
        }

        // Check if user has any of the required roles
        const hasRole = requiredRoles.some(role =>
            req.toolUser.roles.includes(role)
        );

        if (!hasRole) {
            return res.status(403).json({
                error: 'Role required',
                message: `You need one of these roles: ${requiredRoles.join(', ')}`
            });
        }

        next();
    };
}

/**
 * Require tool admin (either PM owner or tool admin role)
 */
async function requireToolAdmin(req, res, next) {
    try {
        // First check if request has PM auth
        const pmAuthHeader = req.headers['x-pm-authorization'] || req.headers.authorization;

        if (pmAuthHeader && pmAuthHeader.startsWith('Bearer ')) {
            const pmToken = pmAuthHeader.split(' ')[1];

            try {
                // Try to verify as PM token
                const jwt = require('jsonwebtoken');
                const decoded = jwt.verify(pmToken, process.env.JWT_SECRET, {
                    issuer: 'prompt-machine',
                    audience: 'prompt-machine-users'
                });

                // Check if PM user is linked as tool admin
                const adminCheck = await query(`
                    SELECT * FROM tool_admin_links
                    WHERE tool_id = $1 AND pm_user_id = $2
                `, [req.toolId, decoded.id]);

                if (adminCheck.rows.length > 0) {
                    req.pmAdmin = {
                        userId: decoded.id,
                        linkType: adminCheck.rows[0].link_type,
                        permissions: adminCheck.rows[0]
                    };
                    return next();
                }
            } catch (e) {
                // Not a valid PM token, continue to check tool user
            }
        }

        // Check if tool user is admin
        if (req.toolUser && req.toolUser.isAdmin) {
            return next();
        }

        return res.status(403).json({
            error: 'Admin access required',
            message: 'You must be a tool admin to access this resource'
        });
    } catch (error) {
        logger.error('Error checking admin status:', error);
        res.status(500).json({ error: 'Failed to verify admin status' });
    }
}

/**
 * Check if tool auth is enabled (for public endpoints that need to know)
 */
async function checkToolAuthEnabled(req, res, next) {
    if (!req.tool) {
        return res.status(400).json({
            error: 'Tool not resolved',
            message: 'Tool must be resolved before checking auth status'
        });
    }

    req.toolAuthRequired = req.toolAuthEnabled && req.tool.auth_mode !== 'public';
    next();
}

/**
 * Log authentication event to audit log
 */
async function logAuthEvent(toolId, toolUserId, eventType, details, req, success = true, errorMessage = null) {
    try {
        await query(`
            INSERT INTO tool_auth_audit_log
            (tool_id, tool_user_id, event_type, event_details, ip_address, user_agent, success, error_message)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        `, [
            toolId,
            toolUserId,
            eventType,
            JSON.stringify(details || {}),
            req.ip || req.connection?.remoteAddress,
            req.headers['user-agent'],
            success,
            errorMessage
        ]);
    } catch (error) {
        logger.error('Failed to log auth event:', error);
    }
}

module.exports = {
    // Token functions
    generateToolAccessToken,
    generateToolRefreshToken,
    verifyToolToken,
    verifyToolRefreshToken,
    hashRefreshToken,

    // Middleware
    resolveToolFromSlug,
    authenticateToolUser,
    optionalToolAuth,
    authorizeToolPermission,
    authorizeToolRole,
    requireToolAdmin,
    checkToolAuthEnabled,

    // Utilities
    logAuthEvent,

    // Constants
    TOOL_JWT_SECRET,
    DEFAULT_ACCESS_TOKEN_DURATION,
    DEFAULT_REFRESH_TOKEN_DURATION
};
