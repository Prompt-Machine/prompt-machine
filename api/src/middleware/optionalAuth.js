/**
 * Optional Authentication Middleware
 *
 * Attempts to authenticate the request but doesn't fail if no credentials provided
 * Supports both JWT and API key authentication
 */

const { authenticate } = require('./auth');
const { authenticateWithApiKey } = require('./apiKeyAuth');

/**
 * Optional authentication - populates req.user if valid credentials present
 * Does not return 401 if no credentials
 */
async function optionalAuth(req, res, next) {
    // Check if request has any authentication
    const hasApiKey = req.headers['x-api-key'] ||
                     (req.headers.authorization && req.headers.authorization.startsWith('Bearer pm_'));

    const hasJWT = req.headers.authorization && !req.headers.authorization.startsWith('Bearer pm_');

    if (hasApiKey) {
        // Try API key authentication
        return authenticateWithApiKey(req, res, (err) => {
            if (err) {
                // Authentication failed, but continue without user
                next();
            } else {
                // Successfully authenticated
                next();
            }
        });
    } else if (hasJWT) {
        // Try JWT authentication
        return authenticate(req, res, (err) => {
            if (err) {
                // Authentication failed, but continue without user
                next();
            } else {
                // Successfully authenticated
                next();
            }
        });
    } else {
        // No authentication provided, continue without user
        next();
    }
}

module.exports = {
    optionalAuth
};
