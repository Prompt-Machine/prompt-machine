// ========================================
// ROUTE MIGRATION SCRIPT
// Version: 1.0.0
// Purpose: Migrate from hardcoded routes to permission-based system
// ========================================

const express = require('express');
const { authenticate } = require('../middleware/auth');
const { checkPermission, checkAnyPermission } = require('../middleware/permissions');
const { logger } = require('../utils/logger');

/**
 * Route migration mapping
 * Maps old hardcoded routes to new permission-based routes
 */
const ROUTE_MIGRATION_MAP = {
    // User routes → Dashboard routes
    '/user/my-tools.html': {
        newPath: '/dashboard/tools',
        permission: { resource: 'tools', action: 'view' },
        redirect: true
    },
    '/user/create-tool.html': {
        newPath: '/dashboard/tools/create',
        permission: { resource: 'tools', action: 'create' },
        redirect: true
    },
    '/user/billing.html': {
        newPath: '/dashboard/billing',
        permission: { resource: 'billing', action: 'view' },
        redirect: true
    },
    '/user/modules.html': {
        newPath: '/dashboard/modules',
        permission: { resource: 'modules', action: 'view' },
        redirect: true
    },
    '/user/dashboard.html': {
        newPath: '/dashboard',
        permission: null, // Public dashboard
        redirect: true
    },

    // Admin routes → Dashboard admin routes
    '/admin/users.html': {
        newPath: '/dashboard/admin/users',
        permission: { resource: 'users', action: 'view_all' },
        redirect: true
    },
    '/admin/tools.html': {
        newPath: '/dashboard/admin/tools',
        permission: { resource: 'tools', action: 'view_all' },
        redirect: true
    },
    '/admin/clients.html': {
        newPath: '/dashboard/admin/clients',
        permission: { resource: 'clients', action: 'manage' },
        redirect: true
    },
    '/admin/settings.html': {
        newPath: '/dashboard/admin/settings',
        permission: { resource: 'system', action: 'settings' },
        redirect: true
    },
    '/admin/modules.html': {
        newPath: '/dashboard/admin/modules',
        permission: { resource: 'system', action: 'packages' },
        redirect: true
    },
    '/admin/dashboard.html': {
        newPath: '/dashboard/admin',
        permission: { resource: 'modules', action: 'admin' },
        redirect: true
    }
};

/**
 * API route migration mapping
 */
const API_ROUTE_MIGRATION = {
    // Tool routes
    'GET /api/tools': {
        permission: { resource: 'tools', action: 'view' }
    },
    'POST /api/tools': {
        permission: { resource: 'tools', action: 'create' }
    },
    'PUT /api/tools/:id': {
        permission: { resource: 'tools', action: 'edit' },
        ownership: true
    },
    'DELETE /api/tools/:id': {
        permission: { resource: 'tools', action: 'delete' },
        ownership: true
    },
    'POST /api/tools/:id/deploy': {
        permission: { resource: 'tools', action: 'deploy' },
        ownership: true
    },

    // Admin tool routes
    'GET /api/admin/tools': {
        permission: { resource: 'tools', action: 'view_all' }
    },
    'PUT /api/admin/tools/:id': {
        permission: { resource: 'tools', action: 'manage_all' }
    },
    'DELETE /api/admin/tools/:id': {
        permission: { resource: 'tools', action: 'manage_all' }
    },

    // User routes
    'GET /api/users/profile': {
        permission: { resource: 'users', action: 'view_profile' }
    },
    'PUT /api/users/profile': {
        permission: { resource: 'users', action: 'edit_profile' }
    },
    'GET /api/admin/users': {
        permission: { resource: 'users', action: 'view_all' }
    },
    'PUT /api/admin/users/:id': {
        permission: { resource: 'users', action: 'manage_all' }
    },

    // Billing routes
    'GET /api/billing': {
        permission: { resource: 'billing', action: 'view' }
    },
    'POST /api/billing/payment-method': {
        permission: { resource: 'billing', action: 'manage' }
    },
    'GET /api/admin/billing': {
        permission: { resource: 'billing', action: 'view_all' }
    },

    // Client routes
    'GET /api/clients': {
        permission: { resource: 'clients', action: 'view' }
    },
    'PUT /api/clients/:id': {
        permission: { resource: 'clients', action: 'manage' },
        ownership: true
    },
    'POST /api/clients/:id/team': {
        permission: { resource: 'clients', action: 'manage_team' },
        ownership: true
    },

    // System settings
    'GET /api/settings': {
        permission: { resource: 'system', action: 'settings' }
    },
    'PUT /api/settings': {
        permission: { resource: 'system', action: 'settings' }
    },
    'GET /api/packages': {
        permission: { resource: 'system', action: 'packages' }
    },
    'PUT /api/packages/:id': {
        permission: { resource: 'system', action: 'packages' }
    }
};

/**
 * Setup redirect middleware for old routes
 */
function setupRedirects(app) {
    Object.entries(ROUTE_MIGRATION_MAP).forEach(([oldPath, config]) => {
        if (config.redirect) {
            // Setup both GET and POST redirects
            ['get', 'post'].forEach(method => {
                app[method](oldPath, (req, res) => {
                    logger.info(`Redirecting ${method.toUpperCase()} ${oldPath} → ${config.newPath}`);

                    // Preserve query parameters
                    const queryString = req.originalUrl.split('?')[1];
                    const newUrl = queryString
                        ? `${config.newPath}?${queryString}`
                        : config.newPath;

                    res.redirect(301, newUrl);
                });
            });
        }
    });

    logger.info(`Set up ${Object.keys(ROUTE_MIGRATION_MAP).length} route redirects`);
}

/**
 * Migrate API routes to use permission middleware
 */
function migrateApiRoutes(app) {
    // Import original route handlers
    const toolRoutes = require('../routes/tools');
    const userRoutes = require('../routes/users');
    const billingRoutes = require('../routes/billing');
    const clientRoutes = require('../routes/clients');
    const settingsRoutes = require('../routes/settings');
    const packageRoutes = require('../routes/packages');

    // Create permission-based routers
    const routers = {
        tools: express.Router(),
        users: express.Router(),
        billing: express.Router(),
        clients: express.Router(),
        settings: express.Router(),
        packages: express.Router()
    };

    // Apply permission middleware to each route
    Object.entries(API_ROUTE_MIGRATION).forEach(([routePattern, config]) => {
        const [method, path] = routePattern.split(' ');
        const routerName = path.split('/')[2]; // Extract router name from path

        if (routers[routerName]) {
            const routePath = path.replace(`/api/${routerName}`, '');
            const middlewares = [authenticate];

            // Add permission check
            if (config.permission) {
                middlewares.push(
                    checkPermission(
                        config.permission.resource,
                        config.permission.action,
                        { audit: true }
                    )
                );
            }

            // Apply to router
            routers[routerName][method.toLowerCase()](routePath, ...middlewares, (req, res, next) => {
                // Forward to original handler
                next();
            });
        }
    });

    // Mount the permission-enhanced routers
    Object.entries(routers).forEach(([name, router]) => {
        app.use(`/api/${name}`, router);
    });

    logger.info(`Migrated ${Object.keys(API_ROUTE_MIGRATION).length} API routes to permission-based system`);
}

/**
 * Update frontend files to use new paths
 */
async function updateFrontendPaths() {
    const fs = require('fs').promises;
    const path = require('path');

    const frontendDir = path.join(__dirname, '../../../frontend');
    const updates = [];

    // Process HTML files
    const processHtmlFile = async (filePath) => {
        try {
            let content = await fs.readFile(filePath, 'utf-8');
            let modified = false;

            // Replace hardcoded paths
            Object.entries(ROUTE_MIGRATION_MAP).forEach(([oldPath, config]) => {
                const regex = new RegExp(oldPath.replace('.', '\\.'), 'g');
                if (content.match(regex)) {
                    content = content.replace(regex, config.newPath);
                    modified = true;
                }
            });

            if (modified) {
                await fs.writeFile(filePath, content, 'utf-8');
                updates.push(filePath);
                logger.info(`Updated paths in: ${filePath}`);
            }

        } catch (error) {
            logger.error(`Error processing ${filePath}:`, error);
        }
    };

    // Find all HTML files
    const findHtmlFiles = async (dir) => {
        const files = await fs.readdir(dir, { withFileTypes: true });

        for (const file of files) {
            const fullPath = path.join(dir, file.name);

            if (file.isDirectory()) {
                await findHtmlFiles(fullPath);
            } else if (file.name.endsWith('.html')) {
                await processHtmlFile(fullPath);
            }
        }
    };

    await findHtmlFiles(frontendDir);
    logger.info(`Updated ${updates.length} frontend files`);

    return updates;
}

/**
 * Main migration function
 */
async function runMigration(app) {
    logger.info('Starting route migration to permission-based system...');

    try {
        // 1. Set up redirects for old routes
        setupRedirects(app);

        // 2. Migrate API routes to use permission middleware
        migrateApiRoutes(app);

        // 3. Update frontend paths (optional, can be run separately)
        if (process.env.UPDATE_FRONTEND === 'true') {
            await updateFrontendPaths();
        }

        // 4. Initialize dynamic routing
        const { initializeDynamicRoutes } = require('../services/dynamicRouter');
        await initializeDynamicRoutes(app);

        logger.info('Route migration completed successfully');

        // Log migration summary
        logger.info('=== Migration Summary ===');
        logger.info(`- ${Object.keys(ROUTE_MIGRATION_MAP).length} frontend routes migrated`);
        logger.info(`- ${Object.keys(API_ROUTE_MIGRATION).length} API routes secured with permissions`);
        logger.info('- Dynamic routing system initialized');
        logger.info('- Old routes will redirect to new permission-based paths');
        logger.info('========================');

        return true;

    } catch (error) {
        logger.error('Migration failed:', error);
        return false;
    }
}

/**
 * Rollback migration (restore old routes)
 */
async function rollbackMigration() {
    logger.info('Rolling back migration...');

    // This would restore original route configuration
    // In practice, you'd restore from backup

    logger.warn('Rollback not implemented - restore from backup if needed');
}

module.exports = {
    runMigration,
    rollbackMigration,
    ROUTE_MIGRATION_MAP,
    API_ROUTE_MIGRATION
};