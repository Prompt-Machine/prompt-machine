// Authentication Middleware
// Handles JWT tokens, user authentication, and authorization

const jwt = require('jsonwebtoken');
const { db } = require('../config/database');
const { logger } = require('../utils/logger');

// JWT configuration
// CRITICAL: JWT_SECRET must be set in environment variables with strong entropy (min 32 chars)
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
    throw new Error('SECURITY: JWT_SECRET must be set in .env with minimum 32 characters for production security');
}
const JWT_EXPIRY = process.env.JWT_EXPIRY || '7d';

// Generate JWT token
function generateToken(user) {
    const payload = {
        id: user.id,
        email: user.email,
        name: `${user.first_name} ${user.last_name}`, // Include full name
        first_name: user.first_name,
        last_name: user.last_name,
        role: user.role,
        status: user.status
    };
    
    return jwt.sign(payload, JWT_SECRET, {
        expiresIn: JWT_EXPIRY,
        issuer: 'prompt-machine',
        audience: 'prompt-machine-users'
    });
}

// Generate refresh token
function generateRefreshToken(user) {
    const payload = {
        id: user.id,
        type: 'refresh'
    };
    
    return jwt.sign(payload, JWT_SECRET, {
        expiresIn: '30d',
        issuer: 'prompt-machine'
    });
}

// Verify JWT token
function verifyToken(token) {
    try {
        return jwt.verify(token, JWT_SECRET, {
            issuer: 'prompt-machine',
            audience: 'prompt-machine-users'
        });
    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            throw new Error('Token expired');
        } else if (error.name === 'JsonWebTokenError') {
            throw new Error('Invalid token');
        }
        throw error;
    }
}

// Authentication middleware
async function authenticate(req, res, next) {
    try {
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
        
        // Verify token
        const decoded = verifyToken(token);
        
        // Get fresh user data from database
        const user = await db.findUserById(decoded.id);
        
        if (!user) {
            return res.status(401).json({
                error: 'User not found',
                message: 'The user associated with this token no longer exists'
            });
        }
        
        // Check if user is active
        if (user.status !== 'active') {
            return res.status(403).json({
                error: 'Account not active',
                message: `Your account status is: ${user.status}. Please contact support.`
            });
        }
        
        // Get user's client memberships
        const { query } = require('../config/database');
        const clientsResult = await query(`
            SELECT 
                ctm.client_id,
                ctm.role as team_role,
                c.name as client_name,
                c.slug as client_slug,
                c.owner_id
            FROM client_team_members ctm
            JOIN clients c ON c.id = ctm.client_id
            WHERE ctm.user_id = $1
            ORDER BY ctm.created_at ASC
        `, [user.id]);
        
        const userClients = clientsResult.rows;
        const defaultClientId = userClients.length > 0 ? userClients[0].client_id : null;
        const isClientOwner = userClients.some(c => c.owner_id === user.id);
        
        // Attach user to request
        req.user = {
            id: user.id,
            email: user.email,
            role: user.role,
            first_name: user.first_name,
            last_name: user.last_name,
            status: user.status,
            user_clients: userClients,
            default_client_id: defaultClientId,
            is_client_owner: isClientOwner
        };
        
        // Log authentication
        logger.debug(`User ${user.email} authenticated successfully`);
        
        next();
    } catch (error) {
        logger.error('Authentication error:', error);
        
        if (error.message === 'Token expired') {
            return res.status(401).json({
                error: 'Token expired',
                message: 'Your session has expired. Please login again.'
            });
        }
        
        if (error.message === 'Invalid token') {
            return res.status(401).json({
                error: 'Invalid token',
                message: 'The provided token is invalid.'
            });
        }
        
        return res.status(401).json({
            error: 'Authentication failed',
            message: 'Could not authenticate user'
        });
    }
}

// Optional authentication (doesn't fail if no token)
async function optionalAuth(req, res, next) {
    try {
        const authHeader = req.headers.authorization;
        
        if (!authHeader) {
            req.user = null;
            return next();
        }
        
        const parts = authHeader.split(' ');
        if (parts.length !== 2 || parts[0] !== 'Bearer') {
            req.user = null;
            return next();
        }
        
        const token = parts[1];
        const decoded = verifyToken(token);
        const user = await db.findUserById(decoded.id);
        
        if (user && user.status === 'active') {
            req.user = {
                id: user.id,
                email: user.email,
                role: user.role,
                first_name: user.first_name,
                last_name: user.last_name,
                status: user.status
            };
        } else {
            req.user = null;
        }
        
        next();
    } catch (error) {
        req.user = null;
        next();
    }
}

// Authorization middleware (role-based)
function authorize(...roles) {
    return (req, res, next) => {
        // IMMEDIATELY check for superadmin FIRST - they bypass EVERYTHING
        if (req.user && req.user.role === 'superadmin') {
            return next();  // Superadmin has 100% of ALL permissions, can access BOTH admin and user interfaces
        }
        
        if (!req.user) {
            return res.status(401).json({
                error: 'Authentication required',
                message: 'You must be logged in to access this resource'
            });
        }
        
        // Admin can ONLY access admin roles/routes, NOT user routes
        if (req.user.role === 'admin' && roles.includes('admin')) {
            return next();
        }
        
        // Check exact role match for other cases
        if (!roles.includes(req.user.role)) {
            logger.warn(`User ${req.user.email} attempted to access resource requiring role: ${roles.join(', ')}`);
            
            return res.status(403).json({
                error: 'Insufficient permissions',
                message: `This resource requires one of the following roles: ${roles.join(', ')}`
            });
        }
        
        next();
    };
}

// Check resource ownership
function checkOwnership(resourceType) {
    return async (req, res, next) => {
        try {
            const resourceId = req.params.id;
            const userId = req.user.id;
            const userRole = req.user.role;
            
            // Admins can access everything
            if (['admin', 'superadmin'].includes(userRole)) {
                return next();
            }
            
            // Check ownership based on resource type
            let isOwner = false;
            
            switch (resourceType) {
                case 'project':
                    const project = await db.findProjectById(resourceId);
                    isOwner = project && project.user_id === userId;
                    break;
                    
                case 'client':
                    const { query } = require('../config/database');
                    const result = await query(
                        'SELECT owner_id FROM clients WHERE id = $1',
                        [resourceId]
                    );
                    isOwner = result.rows.length > 0 && result.rows[0].owner_id === userId;
                    break;
                    
                case 'user':
                    // Users can only access their own profile
                    isOwner = resourceId === userId;
                    break;
                    
                default:
                    isOwner = false;
            }
            
            if (!isOwner) {
                return res.status(403).json({
                    error: 'Access denied',
                    message: 'You do not have permission to access this resource'
                });
            }
            
            next();
        } catch (error) {
            logger.error('Ownership check error:', error);
            return res.status(500).json({
                error: 'Authorization error',
                message: 'Could not verify resource ownership'
            });
        }
    };
}

// API key authentication (for programmatic access)
async function authenticateAPIKey(req, res, next) {
    try {
        const apiKey = req.headers['x-api-key'] || req.query.api_key;
        
        if (!apiKey) {
            return res.status(401).json({
                error: 'API key required',
                message: 'Please provide an API key'
            });
        }
        
        // Hash the API key to compare with database
        const crypto = require('crypto');
        const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');
        
        const { query } = require('../config/database');
        const result = await query(`
            SELECT ak.*, u.* 
            FROM api_keys ak
            JOIN users u ON u.id = ak.user_id
            WHERE ak.key_hash = $1 
            AND ak.is_active = true
            AND (ak.expires_at IS NULL OR ak.expires_at > NOW())
        `, [keyHash]);
        
        if (result.rows.length === 0) {
            return res.status(401).json({
                error: 'Invalid API key',
                message: 'The provided API key is invalid or expired'
            });
        }
        
        const apiKeyData = result.rows[0];
        
        // Update last used timestamp
        await query(
            'UPDATE api_keys SET last_used_at = NOW() WHERE id = $1',
            [apiKeyData.id]
        );
        
        // Attach user to request
        req.user = {
            id: apiKeyData.user_id,
            email: apiKeyData.email,
            role: apiKeyData.role,
            first_name: apiKeyData.first_name,
            last_name: apiKeyData.last_name,
            status: apiKeyData.status,
            api_key_id: apiKeyData.id
        };
        
        next();
    } catch (error) {
        logger.error('API key authentication error:', error);
        return res.status(500).json({
            error: 'Authentication error',
            message: 'Could not authenticate API key'
        });
    }
}

// Two-factor authentication check
async function require2FA(req, res, next) {
    try {
        if (!req.user) {
            return res.status(401).json({
                error: 'Authentication required',
                message: 'You must be logged in'
            });
        }
        
        const user = await db.findUserById(req.user.id);
        
        if (user.two_factor_enabled) {
            const twoFactorToken = req.headers['x-2fa-token'];
            
            if (!twoFactorToken) {
                return res.status(403).json({
                    error: '2FA required',
                    message: 'Two-factor authentication token required',
                    require_2fa: true
                });
            }
            
            // Verify 2FA token
            const speakeasy = require('speakeasy');
            const verified = speakeasy.totp.verify({
                secret: user.two_factor_secret,
                encoding: 'base32',
                token: twoFactorToken,
                window: 2
            });
            
            if (!verified) {
                return res.status(403).json({
                    error: 'Invalid 2FA token',
                    message: 'The two-factor authentication token is invalid'
                });
            }
        }
        
        next();
    } catch (error) {
        logger.error('2FA verification error:', error);
        return res.status(500).json({
            error: '2FA error',
            message: 'Could not verify two-factor authentication'
        });
    }
}

module.exports = {
    generateToken,
    generateRefreshToken,
    verifyToken,
    authenticate,
    optionalAuth,
    authorize,
    checkOwnership,
    authenticateAPIKey,
    require2FA
};
