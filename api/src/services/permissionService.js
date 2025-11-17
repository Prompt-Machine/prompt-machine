const { query } = require('../config/database');
const { logger } = require('../utils/logger');

/**
 * Permission Service
 * Handles all permission checking and management for InstaVibe modules
 */
class PermissionService {
    constructor() {
        this.cache = new Map();
        this.cacheTTL = 300000; // 5 minutes
        this.cacheCleanupInterval = 60000; // 1 minute

        // Start cache cleanup interval
        this.startCacheCleanup();
    }

    /**
     * Start periodic cache cleanup
     */
    startCacheCleanup() {
        setInterval(() => {
            const now = Date.now();
            for (const [key, value] of this.cache.entries()) {
                if (now - value.timestamp > this.cacheTTL) {
                    this.cache.delete(key);
                }
            }
        }, this.cacheCleanupInterval);
    }

    /**
     * Check if user has permission to access a module
     * @param {string} userId - User ID (UUID)
     * @param {string} moduleKey - Module key (e.g., 'instavibe.advanced_ai')
     * @returns {Promise<boolean>}
     */
    async hasPermission(userId, moduleKey) {
        if (!userId || !moduleKey) {
            return false;
        }

        const cacheKey = `${userId}:${moduleKey}`;

        // Check cache
        if (this.cache.has(cacheKey)) {
            const cached = this.cache.get(cacheKey);
            if (Date.now() - cached.timestamp < this.cacheTTL) {
                return cached.value;
            }
        }

        try {
            // Query permission with the following priority:
            // 1. User-specific override (if not expired)
            // 2. User's tier permission
            // 3. Default to false
            const result = await query(`
                SELECT
                    COALESCE(
                        (SELECT granted FROM user_permission_overrides upo
                         JOIN permission_modules pm2 ON pm2.id = upo.module_id
                         WHERE upo.user_id = $1 AND pm2.module_key = $2
                         AND (upo.expires_at IS NULL OR upo.expires_at > NOW())
                         LIMIT 1),
                        (SELECT tmp.granted FROM user_tier_assignments uta
                         JOIN tier_module_permissions tmp ON tmp.tier_id = uta.tier_id
                         JOIN permission_modules pm ON pm.id = tmp.module_id
                         WHERE uta.user_id = $1
                         AND pm.module_key = $2
                         AND uta.is_active = true
                         AND (uta.expires_at IS NULL OR uta.expires_at > NOW())
                         LIMIT 1),
                        false
                    ) as has_permission
            `, [userId, moduleKey]);

            const hasAccess = result.rows[0]?.has_permission || false;

            // Cache result
            this.cache.set(cacheKey, {
                value: hasAccess,
                timestamp: Date.now()
            });

            return hasAccess;
        } catch (error) {
            logger.error('Permission check error:', error);
            return false;
        }
    }

    /**
     * Get all permissions for a user
     * @param {string} userId - User ID (UUID)
     * @returns {Promise<Array>}
     */
    async getUserPermissions(userId) {
        if (!userId) {
            return [];
        }

        try {
            const result = await query(`
                SELECT
                    pm.module_key,
                    pm.display_name,
                    pm.description,
                    pm.category,
                    COALESCE(
                        (SELECT granted FROM user_permission_overrides upo
                         WHERE upo.user_id = $1 AND upo.module_id = pm.id
                         AND (upo.expires_at IS NULL OR upo.expires_at > NOW())
                         LIMIT 1),
                        (SELECT tmp.granted FROM user_tier_assignments uta
                         JOIN tier_module_permissions tmp ON tmp.tier_id = uta.tier_id
                         WHERE uta.user_id = $1
                         AND tmp.module_id = pm.id
                         AND uta.is_active = true
                         AND (uta.expires_at IS NULL OR uta.expires_at > NOW())
                         LIMIT 1),
                        false
                    ) as granted
                FROM permission_modules pm
                WHERE pm.is_active = true
                ORDER BY pm.category, pm.display_name
            `, [userId]);

            return result.rows;
        } catch (error) {
            logger.error('Get user permissions error:', error);
            return [];
        }
    }

    /**
     * Get user's permission tier info
     * @param {string} userId - User ID (UUID)
     * @returns {Promise<Object|null>}
     */
    async getUserTier(userId) {
        if (!userId) {
            return null;
        }

        try {
            const result = await query(`
                SELECT pt.*, uta.assigned_at, uta.expires_at
                FROM permission_tiers pt
                JOIN user_tier_assignments uta ON uta.tier_id = pt.id
                WHERE uta.user_id = $1
                AND uta.is_active = true
                AND (uta.expires_at IS NULL OR uta.expires_at > NOW())
                ORDER BY uta.assigned_at DESC
                LIMIT 1
            `, [userId]);

            return result.rows[0] || null;
        } catch (error) {
            logger.error('Get user tier error:', error);
            return null;
        }
    }

    /**
     * Check multiple permissions at once
     * @param {string} userId - User ID (UUID)
     * @param {Array<string>} moduleKeys - Array of module keys
     * @returns {Promise<Object>} - Map of moduleKey -> boolean
     */
    async hasPermissions(userId, moduleKeys) {
        if (!userId || !Array.isArray(moduleKeys) || moduleKeys.length === 0) {
            return {};
        }

        const permissions = {};
        await Promise.all(
            moduleKeys.map(async (key) => {
                permissions[key] = await this.hasPermission(userId, key);
            })
        );
        return permissions;
    }

    /**
     * Middleware to require permission for route
     * @param {string} moduleKey - Required module key
     * @param {Object} options - Optional configuration
     * @returns {Function} Express middleware
     */
    requirePermission(moduleKey, options = {}) {
        return async (req, res, next) => {
            if (!req.user || !req.user.id) {
                return res.status(401).json({
                    error: 'Unauthorized',
                    message: 'Authentication required'
                });
            }

            try {
                const hasAccess = await this.hasPermission(req.user.id, moduleKey);

                if (!hasAccess) {
                    const module = await this.getModuleInfo(moduleKey);
                    return res.status(403).json({
                        error: 'Permission denied',
                        message: options.message || `You need the '${module?.display_name || moduleKey}' permission to access this feature`,
                        module_key: moduleKey,
                        upgrade_required: true
                    });
                }

                next();
            } catch (error) {
                logger.error('Permission middleware error:', error);
                return res.status(500).json({
                    error: 'Permission check failed',
                    message: 'An error occurred while checking permissions'
                });
            }
        };
    }

    /**
     * Get module information
     * @param {string} moduleKey - Module key
     * @returns {Promise<Object|null>}
     */
    async getModuleInfo(moduleKey) {
        try {
            const result = await query(
                'SELECT * FROM permission_modules WHERE module_key = $1 AND is_active = true',
                [moduleKey]
            );
            return result.rows[0] || null;
        } catch (error) {
            logger.error('Get module info error:', error);
            return null;
        }
    }

    /**
     * Assign tier to user
     * @param {string} userId - User ID (UUID)
     * @param {string} tierName - Tier name
     * @param {Object} options - Assignment options
     * @returns {Promise<boolean>}
     */
    async assignTier(userId, tierName, options = {}) {
        if (!userId || !tierName) {
            return false;
        }

        try {
            const { assignedBy = null, expiresAt = null } = options;

            // Get tier ID
            const tierResult = await query(
                'SELECT id FROM permission_tiers WHERE name = $1 AND is_active = true',
                [tierName]
            );

            if (tierResult.rows.length === 0) {
                logger.error(`Tier not found: ${tierName}`);
                return false;
            }

            const tierId = tierResult.rows[0].id;

            // Deactivate existing tier assignments
            await query(
                'UPDATE user_tier_assignments SET is_active = false WHERE user_id = $1',
                [userId]
            );

            // Create new assignment
            await query(`
                INSERT INTO user_tier_assignments (user_id, tier_id, assigned_by, expires_at)
                VALUES ($1, $2, $3, $4)
            `, [userId, tierId, assignedBy, expiresAt]);

            // Clear user's permission cache
            this.clearUserCache(userId);

            logger.info(`Assigned tier ${tierName} to user ${userId}`);
            return true;
        } catch (error) {
            logger.error('Assign tier error:', error);
            return false;
        }
    }

    /**
     * Grant permission override to user
     * @param {string} userId - User ID (UUID)
     * @param {string} moduleKey - Module key
     * @param {boolean} granted - Grant or revoke
     * @param {Object} options - Override options
     * @returns {Promise<boolean>}
     */
    async grantPermissionOverride(userId, moduleKey, granted, options = {}) {
        if (!userId || !moduleKey) {
            return false;
        }

        try {
            const { reason = null, grantedBy = null, expiresAt = null } = options;

            // Get module ID
            const moduleResult = await query(
                'SELECT id FROM permission_modules WHERE module_key = $1 AND is_active = true',
                [moduleKey]
            );

            if (moduleResult.rows.length === 0) {
                logger.error(`Module not found: ${moduleKey}`);
                return false;
            }

            const moduleId = moduleResult.rows[0].id;

            // Insert or update override
            await query(`
                INSERT INTO user_permission_overrides (user_id, module_id, granted, reason, granted_by, expires_at)
                VALUES ($1, $2, $3, $4, $5, $6)
                ON CONFLICT (user_id, module_id)
                DO UPDATE SET
                    granted = EXCLUDED.granted,
                    reason = EXCLUDED.reason,
                    granted_by = EXCLUDED.granted_by,
                    expires_at = EXCLUDED.expires_at,
                    created_at = CURRENT_TIMESTAMP
            `, [userId, moduleId, granted, reason, grantedBy, expiresAt]);

            // Clear user's permission cache
            this.clearUserCache(userId);

            logger.info(`${granted ? 'Granted' : 'Revoked'} permission ${moduleKey} for user ${userId}`);
            return true;
        } catch (error) {
            logger.error('Grant permission override error:', error);
            return false;
        }
    }

    /**
     * Clear permission cache for user
     * @param {string} userId - User ID (UUID)
     */
    clearUserCache(userId) {
        if (!userId) return;

        for (const key of this.cache.keys()) {
            if (key.startsWith(`${userId}:`)) {
                this.cache.delete(key);
            }
        }

        logger.debug(`Cleared permission cache for user ${userId}`);
    }

    /**
     * Clear all permission cache
     */
    clearAllCache() {
        this.cache.clear();
        logger.debug('Cleared all permission cache');
    }

    /**
     * Get all available tiers
     * @returns {Promise<Array>}
     */
    async getAllTiers() {
        try {
            const result = await query(`
                SELECT
                    pt.*,
                    COUNT(DISTINCT tmp.module_id) as module_count
                FROM permission_tiers pt
                LEFT JOIN tier_module_permissions tmp ON tmp.tier_id = pt.id AND tmp.granted = true
                WHERE pt.is_active = true
                GROUP BY pt.id
                ORDER BY pt.priority ASC
            `);

            return result.rows;
        } catch (error) {
            logger.error('Get all tiers error:', error);
            return [];
        }
    }

    /**
     * Get all modules, optionally filtered by tier
     * @param {number} tierId - Optional tier ID to filter by
     * @returns {Promise<Array>}
     */
    async getAllModules(tierId = null) {
        try {
            let result;
            if (tierId) {
                result = await query(`
                    SELECT pm.*, tmp.granted
                    FROM permission_modules pm
                    LEFT JOIN tier_module_permissions tmp
                        ON tmp.module_id = pm.id AND tmp.tier_id = $1
                    WHERE pm.is_active = true
                    ORDER BY pm.category, pm.display_name
                `, [tierId]);
            } else {
                result = await query(`
                    SELECT * FROM permission_modules
                    WHERE is_active = true
                    ORDER BY category, display_name
                `);
            }

            return result.rows;
        } catch (error) {
            logger.error('Get all modules error:', error);
            return [];
        }
    }
}

// Export singleton instance
module.exports = new PermissionService();
