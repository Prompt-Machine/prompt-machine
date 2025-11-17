// ========================================
// DYNAMIC ROUTER SERVICE
// Version: 1.0.0
// Purpose: Generate dynamic routes based on permissions
// ========================================

const express = require('express');
const { authenticate } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permissions');
const { logger } = require('../utils/logger');
const path = require('path');

class DynamicRouter {
    constructor() {
        this.router = express.Router();
        this.routeRegistry = new Map();
        this.componentMap = new Map();
        this.initializeComponentMap();
    }

    /**
     * Initialize mapping of component names to actual route handlers
     */
    initializeComponentMap() {
        // Map component names to their route handlers
        // These would be imported from respective route files
        this.componentMap.set('ToolsList', require('../routes/tools'));
        this.componentMap.set('CreateTool', require('../routes/tools'));
        this.componentMap.set('Billing', require('../routes/billing'));
        this.componentMap.set('Profile', require('../routes/users'));
        this.componentMap.set('AdminPanel', require('../routes/dashboard'));
        this.componentMap.set('AdminUsers', require('../routes/users'));
        this.componentMap.set('AdminTools', require('../routes/tools'));
        this.componentMap.set('AdminSettings', require('../routes/settings'));
    }

    /**
     * Register a dynamic route with permission checking
     */
    registerRoute(config) {
        const {
            path,
            method = 'GET',
            component,
            permission,
            handler,
            middleware = []
        } = config;

        // Build middleware chain
        const middlewareChain = [authenticate];

        // Add permission check if required
        if (permission) {
            middlewareChain.push(
                checkPermission(permission.resource, permission.action, {
                    audit: permission.audit || false
                })
            );
        }

        // Add custom middleware
        middlewareChain.push(...middleware);

        // Get handler from component map or use provided handler
        const routeHandler = handler || this.getComponentHandler(component);

        // Register the route
        const routeMethod = method.toLowerCase();
        this.router[routeMethod](path, ...middlewareChain, routeHandler);

        // Store in registry for documentation/debugging
        this.routeRegistry.set(`${method}:${path}`, {
            path,
            method,
            component,
            permission,
            registered: new Date()
        });

        logger.info(`Registered dynamic route: ${method} ${path} with permission: ${permission ? `${permission.resource}.${permission.action}` : 'none'}`);
    }

    /**
     * Get handler for a component
     */
    getComponentHandler(component) {
        if (this.componentMap.has(component)) {
            return this.componentMap.get(component);
        }

        // Default handler for undefined components
        return (req, res) => {
            res.json({
                success: true,
                message: `Component ${component} loaded`,
                user: req.user.email,
                permissions: req.permissions || []
            });
        };
    }

    /**
     * Build all routes from database configuration
     */
    async buildRoutesFromDatabase() {
        const { query } = require('../config/database');

        try {
            // Get all active routes from database
            const routesResult = await query(`
                SELECT
                    ni.*,
                    p.resource,
                    p.action
                FROM navigation_items ni
                LEFT JOIN permissions p ON p.id = ni.permission_id
                WHERE ni.is_active = true
                ORDER BY ni.sort_order
            `);

            const routes = routesResult.rows;

            // Register each route
            routes.forEach(route => {
                const config = {
                    path: route.route,
                    component: route.component,
                    permission: route.permission_id ? {
                        resource: route.resource,
                        action: route.action,
                        audit: true
                    } : null
                };

                this.registerRoute(config);
            });

            logger.info(`Built ${routes.length} dynamic routes from database`);

        } catch (error) {
            logger.error('Error building routes from database:', error);
        }
    }

    /**
     * Get route registry for debugging
     */
    getRouteRegistry() {
        return Array.from(this.routeRegistry.entries()).map(([key, value]) => ({
            key,
            ...value
        }));
    }

    /**
     * Express router instance
     */
    getRouter() {
        return this.router;
    }
}

// Singleton instance
let dynamicRouterInstance = null;

/**
 * Get or create dynamic router instance
 */
function getDynamicRouter() {
    if (!dynamicRouterInstance) {
        dynamicRouterInstance = new DynamicRouter();
    }
    return dynamicRouterInstance;
}

/**
 * Initialize dynamic routes
 */
async function initializeDynamicRoutes(app) {
    const router = getDynamicRouter();

    // Build routes from database
    await router.buildRoutesFromDatabase();

    // Mount the dynamic router
    app.use('/dashboard', router.getRouter());

    // API endpoint to get user's available routes
    app.get('/api/navigation', authenticate, async (req, res) => {
        try {
            const { getUserNavigation } = require('../middleware/permissions');
            const navigation = await getUserNavigation(req.user.id);

            res.json({
                success: true,
                navigation,
                user: {
                    id: req.user.id,
                    email: req.user.email,
                    role: req.user.role,
                    name: `${req.user.first_name} ${req.user.last_name}`
                }
            });
        } catch (error) {
            logger.error('Error getting navigation:', error);
            res.status(500).json({
                error: 'Navigation error',
                message: 'Could not retrieve navigation items'
            });
        }
    });

    // API endpoint to check specific permission
    app.post('/api/permissions/check', authenticate, async (req, res) => {
        try {
            const { resource, action } = req.body;
            const { hasPermission } = require('../middleware/permissions');

            const granted = await hasPermission(req.user.id, resource, action);

            res.json({
                success: true,
                granted,
                permission: `${resource}.${action}`,
                user: req.user.email
            });
        } catch (error) {
            logger.error('Error checking permission:', error);
            res.status(500).json({
                error: 'Permission check error',
                message: 'Could not verify permission'
            });
        }
    });

    // API endpoint to get all user permissions
    app.get('/api/permissions', authenticate, async (req, res) => {
        try {
            const { resolveUserPermissions } = require('../middleware/permissions');
            const permissions = await resolveUserPermissions(req.user.id);

            res.json({
                success: true,
                permissions,
                count: permissions.length
            });
        } catch (error) {
            logger.error('Error getting permissions:', error);
            res.status(500).json({
                error: 'Permission error',
                message: 'Could not retrieve permissions'
            });
        }
    });

    logger.info('Dynamic routing system initialized');
}

module.exports = {
    getDynamicRouter,
    initializeDynamicRoutes,
    DynamicRouter
};