const express = require('express');
const router = express.Router();
const permissionService = require('../services/permissionService');
const { authenticate } = require('../middleware/auth');
const { cacheMiddleware, clearCache } = require('../config/redis');
const { logger } = require('../utils/logger');

/**
 * GET /api/user/permissions
 * Get current user's permissions and tier info
 */
router.get('/user/permissions', authenticate, cacheMiddleware('permissions:user', 300), async (req, res) => {
    try {
        const [permissions, tier] = await Promise.all([
            permissionService.getUserPermissions(req.user.id),
            permissionService.getUserTier(req.user.id)
        ]);

        res.json({
            permissions,
            tier,
            user_id: req.user.id,
            role: req.user.role // Include user's role for UI visibility checks
        });
    } catch (error) {
        logger.error('Get user permissions error:', error);
        res.status(500).json({
            error: 'Failed to fetch permissions',
            message: error.message
        });
    }
});

/**
 * GET /api/permissions/tiers
 * Get all available permission tiers
 */
router.get('/permissions/tiers', cacheMiddleware('permissions:tiers', 600), async (req, res) => {
    try {
        const tiers = await permissionService.getAllTiers();

        res.json({
            tiers,
            count: tiers.length
        });
    } catch (error) {
        logger.error('Get tiers error:', error);
        res.status(500).json({
            error: 'Failed to fetch tiers',
            message: error.message
        });
    }
});

/**
 * GET /api/permissions/modules
 * Get all permission modules, optionally filtered by tier
 * Query params:
 *   - tier_id: Optional tier ID to filter by
 */
router.get('/permissions/modules', cacheMiddleware('permissions:modules', 600), async (req, res) => {
    try {
        const { tier_id } = req.query;
        const modules = await permissionService.getAllModules(
            tier_id ? parseInt(tier_id) : null
        );

        res.json({
            modules,
            count: modules.length
        });
    } catch (error) {
        logger.error('Get modules error:', error);
        res.status(500).json({
            error: 'Failed to fetch modules',
            message: error.message
        });
    }
});

/**
 * POST /api/permissions/check
 * Check if user has specific permission(s)
 * Body:
 *   - module_key: Single module key (string)
 *   - module_keys: Multiple module keys (array)
 */
router.post('/permissions/check', authenticate, async (req, res) => {
    try {
        const { module_key, module_keys } = req.body;

        if (module_key) {
            // Single permission check
            const hasPermission = await permissionService.hasPermission(
                req.user.id,
                module_key
            );

            res.json({
                module_key,
                granted: hasPermission
            });
        } else if (module_keys && Array.isArray(module_keys)) {
            // Multiple permission check
            const permissions = await permissionService.hasPermissions(
                req.user.id,
                module_keys
            );

            res.json({
                permissions
            });
        } else {
            res.status(400).json({
                error: 'Invalid request',
                message: 'Provide either module_key or module_keys'
            });
        }
    } catch (error) {
        logger.error('Permission check error:', error);
        res.status(500).json({
            error: 'Permission check failed',
            message: error.message
        });
    }
});

/**
 * POST /api/admin/permissions/assign-tier
 * Assign tier to user (admin only)
 * Body:
 *   - user_id: UUID of user to assign tier to
 *   - tier_name: Name of tier (free, pro, enterprise, admin)
 *   - expires_at: Optional expiration timestamp
 */
router.post('/admin/permissions/assign-tier',
    authenticate,
    permissionService.requirePermission('instavibe.api_access'), // Temporary, should be admin permission
    async (req, res) => {
        try {
            const { user_id, tier_name, expires_at } = req.body;

            if (!user_id || !tier_name) {
                return res.status(400).json({
                    error: 'Invalid request',
                    message: 'user_id and tier_name are required'
                });
            }

            const success = await permissionService.assignTier(user_id, tier_name, {
                assignedBy: req.user.id,
                expiresAt: expires_at || null
            });

            if (success) {
                res.json({
                    success: true,
                    message: `Tier ${tier_name} assigned to user ${user_id}`
                });
            } else {
                res.status(400).json({
                    error: 'Tier assignment failed',
                    message: 'Unable to assign tier. Check user_id and tier_name.'
                });
            }
        } catch (error) {
            logger.error('Assign tier error:', error);
            res.status(500).json({
                error: 'Tier assignment failed',
                message: error.message
            });
        }
    }
);

/**
 * POST /api/admin/permissions/grant-override
 * Grant permission override to user (admin only)
 * Body:
 *   - user_id: UUID of user to grant permission to
 *   - module_key: Module key to grant
 *   - granted: true to grant, false to revoke
 *   - reason: Optional reason for override
 *   - expires_at: Optional expiration timestamp
 */
router.post('/admin/permissions/grant-override',
    authenticate,
    permissionService.requirePermission('instavibe.api_access'), // Temporary, should be admin permission
    async (req, res) => {
        try {
            const { user_id, module_key, granted, reason, expires_at } = req.body;

            if (!user_id || !module_key || granted === undefined) {
                return res.status(400).json({
                    error: 'Invalid request',
                    message: 'user_id, module_key, and granted are required'
                });
            }

            const success = await permissionService.grantPermissionOverride(
                user_id,
                module_key,
                granted,
                {
                    reason: reason || null,
                    grantedBy: req.user.id,
                    expiresAt: expires_at || null
                }
            );

            if (success) {
                res.json({
                    success: true,
                    message: `Permission ${module_key} ${granted ? 'granted to' : 'revoked from'} user ${user_id}`
                });
            } else {
                res.status(400).json({
                    error: 'Permission override failed',
                    message: 'Unable to grant permission. Check user_id and module_key.'
                });
            }
        } catch (error) {
            logger.error('Grant permission override error:', error);
            res.status(500).json({
                error: 'Permission override failed',
                message: error.message
            });
        }
    }
);

module.exports = router;
