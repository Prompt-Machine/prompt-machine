// ========================================
// PERMISSION-BASED AUTHORIZATION MIDDLEWARE
// Version: 2.0.0
// Purpose: Dynamic, granular permission checking
// ========================================

const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const { getCache, setCache } = require('../config/redis');

class PermissionMiddleware {
    constructor() {
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes
        this.permissionCache = new Map(); // In-memory cache for quick lookups
    }

    /**
     * Resolve all permissions for a user
     * Combines role, user-specific, client, and package-based permissions
     */
    async resolveUserPermissions(userId) {
        try {
            // Check cache first
            const cacheKey = `permissions:${userId}`;
            const cached = await getCache(cacheKey);

            if (cached) {
                return JSON.parse(cached);
            }

            // Get user details including role and client memberships
            const userResult = await query(
                `SELECT u.*,
                        array_agg(DISTINCT ctm.client_id) as client_ids
                 FROM users u
                 LEFT JOIN client_team_members ctm ON ctm.user_id = u.id
                 WHERE u.id = $1
                 GROUP BY u.id`,
                [userId]
            );

            if (userResult.rows.length === 0) {
                return [];
            }

            const user = userResult.rows[0];

            // SUPERADMIN BYPASS - has ALL permissions
            if (user.role === 'superadmin') {
                const allPermissions = await query(
                    'SELECT name, resource, action FROM permissions'
                );
                const permissions = allPermissions.rows.map(p => ({
                    ...p,
                    source: 'superadmin'
                }));
                await setCache(cacheKey, JSON.stringify(permissions), this.cacheTimeout);
                return permissions;
            }

            // Get permissions from multiple sources
            const permissionsResult = await query(
                `SELECT * FROM get_user_permissions($1)`,
                [userId]
            );

            const permissions = permissionsResult.rows;

            // Add module-based permissions from package subscriptions
            const packagePermissions = await this.getPackagePermissions(userId, user.client_ids);
            permissions.push(...packagePermissions);

            // Cache the result
            await setCache(cacheKey, JSON.stringify(permissions), this.cacheTimeout);

            return permissions;

        } catch (error) {
            logger.error('Error resolving user permissions:', error);
            return [];
        }
    }

    /**
     * Get permissions from package subscriptions
     */
    async getPackagePermissions(userId, clientIds) {
        try {
            if (!clientIds || clientIds.length === 0) {
                return [];
            }

            const packageResult = await query(
                `SELECT DISTINCT
                    mf.slug as feature_slug,
                    m.slug as module_slug,
                    pf.feature_value,
                    'package' as source
                 FROM client_package_subscriptions cps
                 JOIN package_features pf ON pf.package_id = cps.package_id
                 JOIN module_features mf ON mf.id = pf.feature_id
                 JOIN modules m ON m.id = mf.module_id
                 WHERE cps.client_id = ANY($1)
                   AND cps.status = 'active'
                   AND (cps.expires_at IS NULL OR cps.expires_at > NOW())`,
                [clientIds]
            );

            // Convert package features to permissions
            return packageResult.rows.map(row => ({
                permission_name: `modules.${row.module_slug}.${row.feature_slug}`,
                resource: 'modules',
                action: row.feature_slug,
                source: 'package',
                metadata: row.feature_value
            }));

        } catch (error) {
            logger.error('Error getting package permissions:', error);
            return [];
        }
    }

    /**
     * Check if user has specific permission
     */
    async hasPermission(userId, resource, action) {
        try {
            const permissions = await this.resolveUserPermissions(userId);
            return permissions.some(p =>
                p.resource === resource &&
                (p.action === action || p.action === '*')
            );
        } catch (error) {
            logger.error('Error checking permission:', error);
            return false;
        }
    }

    /**
     * Log permission check for audit trail
     */
    async logPermissionCheck(userId, resource, action, granted, checkType, req) {
        try {
            await query(
                `INSERT INTO audit_permission_checks
                 (user_id, resource, action, granted, check_type, ip_address, user_agent, metadata)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                [
                    userId,
                    resource,
                    action,
                    granted,
                    checkType,
                    req.ip,
                    req.get('user-agent'),
                    JSON.stringify({
                        path: req.path,
                        method: req.method,
                        timestamp: new Date()
                    })
                ]
            );
        } catch (error) {
            logger.error('Error logging permission check:', error);
        }
    }

    /**
     * Middleware function to check permissions
     */
    checkPermission(resource, action, options = {}) {
        return async (req, res, next) => {
            try {
                // User must be authenticated
                if (!req.user) {
                    return res.status(401).json({
                        error: 'Authentication required',
                        message: 'You must be logged in to access this resource'
                    });
                }

                const userId = req.user.id;
                const userRole = req.user.role;

                // SUPERADMIN BYPASS
                if (userRole === 'superadmin') {
                    if (options.audit) {
                        await this.logPermissionCheck(userId, resource, action, true, 'superadmin', req);
                    }
                    return next();
                }

                // Check permission
                const hasAccess = await this.hasPermission(userId, resource, action);

                // Log the check if auditing is enabled
                if (options.audit || !hasAccess) {
                    await this.logPermissionCheck(
                        userId,
                        resource,
                        action,
                        hasAccess,
                        hasAccess ? 'granted' : 'denied',
                        req
                    );
                }

                if (!hasAccess) {
                    logger.warn(`User ${req.user.email} denied access to ${resource}:${action}`);

                    return res.status(403).json({
                        error: 'Insufficient permissions',
                        message: `You don't have permission to ${action} ${resource}`,
                        required: `${resource}.${action}`,
                        upgrade_url: '/dashboard/billing'
                    });
                }

                // Attach resolved permissions to request for downstream use
                if (options.attachPermissions) {
                    req.permissions = await this.resolveUserPermissions(userId);
                }

                next();

            } catch (error) {
                logger.error('Permission middleware error:', error);
                return res.status(500).json({
                    error: 'Authorization error',
                    message: 'Could not verify permissions'
                });
            }
        };
    }

    /**
     * Middleware to check multiple permissions (OR logic)
     */
    checkAnyPermission(permissions, options = {}) {
        return async (req, res, next) => {
            try {
                if (!req.user) {
                    return res.status(401).json({
                        error: 'Authentication required',
                        message: 'You must be logged in to access this resource'
                    });
                }

                // SUPERADMIN BYPASS
                if (req.user.role === 'superadmin') {
                    return next();
                }

                // Check if user has ANY of the required permissions
                for (const { resource, action } of permissions) {
                    const hasAccess = await this.hasPermission(req.user.id, resource, action);
                    if (hasAccess) {
                        if (options.audit) {
                            await this.logPermissionCheck(req.user.id, resource, action, true, 'granted', req);
                        }
                        return next();
                    }
                }

                // No permissions matched
                const permissionStrings = permissions.map(p => `${p.resource}.${p.action}`);
                logger.warn(`User ${req.user.email} denied access - requires one of: ${permissionStrings.join(', ')}`);

                return res.status(403).json({
                    error: 'Insufficient permissions',
                    message: 'You need one of the following permissions to access this resource',
                    required: permissionStrings,
                    upgrade_url: '/dashboard/billing'
                });

            } catch (error) {
                logger.error('Permission middleware error:', error);
                return res.status(500).json({
                    error: 'Authorization error',
                    message: 'Could not verify permissions'
                });
            }
        };
    }

    /**
     * Middleware to check resource ownership + permissions
     */
    checkOwnershipWithPermission(resourceType, permissionFallback) {
        return async (req, res, next) => {
            try {
                if (!req.user) {
                    return res.status(401).json({
                        error: 'Authentication required',
                        message: 'You must be logged in'
                    });
                }

                const resourceId = req.params.id;
                const userId = req.user.id;

                // SUPERADMIN BYPASS
                if (req.user.role === 'superadmin') {
                    return next();
                }

                // Check ownership first
                let isOwner = false;

                switch (resourceType) {
                    case 'project':
                        const projectResult = await query(
                            'SELECT user_id FROM projects WHERE id = $1',
                            [resourceId]
                        );
                        isOwner = projectResult.rows[0]?.user_id === userId;
                        break;

                    case 'client':
                        const clientResult = await query(
                            'SELECT owner_id FROM clients WHERE id = $1',
                            [resourceId]
                        );
                        isOwner = clientResult.rows[0]?.owner_id === userId;
                        break;
                }

                if (isOwner) {
                    return next();
                }

                // Not owner, check if they have override permission
                if (permissionFallback) {
                    const hasOverride = await this.hasPermission(
                        userId,
                        permissionFallback.resource,
                        permissionFallback.action
                    );

                    if (hasOverride) {
                        return next();
                    }
                }

                return res.status(403).json({
                    error: 'Access denied',
                    message: 'You do not have permission to access this resource'
                });

            } catch (error) {
                logger.error('Ownership check error:', error);
                return res.status(500).json({
                    error: 'Authorization error',
                    message: 'Could not verify resource ownership'
                });
            }
        };
    }

    /**
     * Get navigation items available to user
     */
    async getUserNavigation(userId) {
        try {
            const permissions = await this.resolveUserPermissions(userId);
            const permissionNames = permissions.map(p => `${p.resource}.${p.action}`);

            // Get navigation items user has access to
            const navResult = await query(
                `SELECT
                    ni.*,
                    p.name as permission_name
                 FROM navigation_items ni
                 LEFT JOIN permissions p ON p.id = ni.permission_id
                 WHERE ni.is_active = true
                   AND (
                       ni.permission_id IS NULL OR
                       p.name = ANY($1)
                   )
                 ORDER BY ni.sort_order, ni.name`,
                [permissionNames]
            );

            // Build hierarchical navigation structure
            const items = navResult.rows;
            const navigation = [];
            const itemMap = new Map();

            // First pass: create all items
            items.forEach(item => {
                itemMap.set(item.id, {
                    ...item,
                    children: []
                });
            });

            // Second pass: build hierarchy
            items.forEach(item => {
                if (item.parent_id) {
                    const parent = itemMap.get(item.parent_id);
                    if (parent) {
                        parent.children.push(itemMap.get(item.id));
                    }
                } else {
                    navigation.push(itemMap.get(item.id));
                }
            });

            return navigation;

        } catch (error) {
            logger.error('Error getting user navigation:', error);
            return [];
        }
    }

    /**
     * Clear permission cache for a user
     */
    async clearUserPermissionCache(userId) {
        try {
            const cacheKey = `permissions:${userId}`;
            await setCache(cacheKey, null, 0);
            this.permissionCache.delete(userId);
        } catch (error) {
            logger.error('Error clearing permission cache:', error);
        }
    }
}

// Create singleton instance
const permissionMiddleware = new PermissionMiddleware();

// Export middleware functions
module.exports = {
    checkPermission: permissionMiddleware.checkPermission.bind(permissionMiddleware),
    checkAnyPermission: permissionMiddleware.checkAnyPermission.bind(permissionMiddleware),
    checkOwnershipWithPermission: permissionMiddleware.checkOwnershipWithPermission.bind(permissionMiddleware),
    resolveUserPermissions: permissionMiddleware.resolveUserPermissions.bind(permissionMiddleware),
    getUserNavigation: permissionMiddleware.getUserNavigation.bind(permissionMiddleware),
    hasPermission: permissionMiddleware.hasPermission.bind(permissionMiddleware),
    clearUserPermissionCache: permissionMiddleware.clearUserPermissionCache.bind(permissionMiddleware)
};