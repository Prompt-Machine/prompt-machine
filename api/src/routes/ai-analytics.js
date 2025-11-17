/**
 * AI Analytics and Cost Monitoring Routes
 * Super Admin endpoints for monitoring LLM usage and costs
 *
 * Permissions:
 * - Real-time dashboard: Super Admin only
 * - Hierarchical costs: Super Admin + Enterprise Admin (own clients only)
 * - User costs: Enterprise Admin + Client Owner
 * - Project costs: Project owner
 *
 * @version 1.0.0
 * @date 2025-11-11
 */

const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permissions');
const AICostTracker = require('../services/aiCostTracker');
const { logger } = require('../utils/logger');
const { query } = require('../config/database');

/**
 * Middleware to check if user is super admin
 */
function requireSuperAdmin(req, res, next) {
    if (req.user.role !== 'superadmin') {
        return res.status(403).json({
            error: 'Forbidden',
            message: 'This endpoint requires super admin privileges'
        });
    }
    next();
}

/**
 * Middleware to check if user is admin (super admin or enterprise admin)
 */
function requireAdmin(req, res, next) {
    if (req.user.role !== 'superadmin' && req.user.role !== 'admin') {
        return res.status(403).json({
            error: 'Forbidden',
            message: 'This endpoint requires admin privileges'
        });
    }
    next();
}

/**
 * GET /api/ai-analytics/dashboard
 * Real-time AI cost dashboard (last 24 hours)
 * Super Admin only
 */
router.get('/dashboard',
    authenticate,
    requireSuperAdmin,
    async (req, res) => {
        try {
            const dashboard = await AICostTracker.getRealtimeDashboard();

            res.json({
                success: true,
                dashboard: {
                    ...dashboard,
                    cost_dollars_24h_formatted: `$${parseFloat(dashboard.cost_dollars_24h || 0).toFixed(4)}`
                }
            });

        } catch (error) {
            logger.error('Error fetching AI dashboard:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch dashboard data'
            });
        }
    }
);

/**
 * GET /api/ai-analytics/hierarchy
 * Hierarchical cost breakdown (Client → User → Project)
 * Super Admin: See all
 * Enterprise Admin: See own clients only
 */
router.get('/hierarchy',
    authenticate,
    requireAdmin,
    async (req, res) => {
        try {
            const {
                start_date,
                end_date,
                client_id,
                user_id,
                module_slug
            } = req.query;

            // Build filters
            const filters = {
                startDate: start_date,
                endDate: end_date,
                moduleSlug: module_slug
            };

            // Enterprise admins can only see their own clients
            if (req.user.role === 'admin') {
                // Get clients owned by this admin
                const clientsResult = await query(
                    'SELECT id FROM clients WHERE owner_id = $1',
                    [req.user.id]
                );

                if (clientsResult.rows.length === 0) {
                    return res.json({
                        success: true,
                        hierarchy: [],
                        total_cost_dollars: 0
                    });
                }

                // If specific client requested, verify ownership
                if (client_id) {
                    const ownsClient = clientsResult.rows.some(c => c.id === client_id);
                    if (!ownsClient) {
                        return res.status(403).json({
                            error: 'Forbidden',
                            message: 'You do not have access to this client'
                        });
                    }
                    filters.clientId = client_id;
                } else {
                    // Filter to only owned clients
                    filters.clientId = clientsResult.rows[0].id; // For now, just use first client
                }
            } else {
                // Super admin can see all
                if (client_id) {
                    filters.clientId = client_id;
                }
                if (user_id) {
                    filters.userId = user_id;
                }
            }

            const hierarchy = await AICostTracker.getHierarchicalCosts(filters);

            // Calculate totals
            const totalCostDollars = hierarchy.reduce((sum, item) =>
                sum + parseFloat(item.total_cost_dollars || 0), 0
            );

            res.json({
                success: true,
                hierarchy,
                total_cost_dollars: totalCostDollars,
                total_cost_dollars_formatted: `$${totalCostDollars.toFixed(4)}`,
                filters: filters
            });

        } catch (error) {
            logger.error('Error fetching hierarchical costs:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch hierarchical costs'
            });
        }
    }
);

/**
 * GET /api/ai-analytics/users
 * Cost breakdown by user
 */
router.get('/users',
    authenticate,
    requireAdmin,
    async (req, res) => {
        try {
            const { client_id, start_date, end_date } = req.query;

            const filters = {
                clientId: client_id,
                startDate: start_date,
                endDate: end_date
            };

            // Enterprise admins can only see their own clients' users
            if (req.user.role === 'admin') {
                const clientsResult = await query(
                    'SELECT id FROM clients WHERE owner_id = $1',
                    [req.user.id]
                );

                if (clientsResult.rows.length === 0) {
                    return res.json({ success: true, users: [] });
                }

                if (client_id) {
                    const ownsClient = clientsResult.rows.some(c => c.id === client_id);
                    if (!ownsClient) {
                        return res.status(403).json({
                            error: 'Forbidden',
                            message: 'You do not have access to this client'
                        });
                    }
                }
            }

            const users = await AICostTracker.getCostsByUser(filters);

            res.json({
                success: true,
                users,
                total_users: users.length,
                total_cost_dollars: users.reduce((sum, u) =>
                    sum + parseFloat(u.total_cost_dollars || 0), 0
                )
            });

        } catch (error) {
            logger.error('Error fetching user costs:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch user costs'
            });
        }
    }
);

/**
 * GET /api/ai-analytics/modules
 * Cost breakdown by module
 * Super Admin only
 */
router.get('/modules',
    authenticate,
    requireSuperAdmin,
    async (req, res) => {
        try {
            const modules = await AICostTracker.getCostsByModule();

            res.json({
                success: true,
                modules,
                total_modules: modules.length,
                total_cost_dollars: modules.reduce((sum, m) =>
                    sum + parseFloat(m.total_cost_dollars || 0), 0
                )
            });

        } catch (error) {
            logger.error('Error fetching module costs:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch module costs'
            });
        }
    }
);

/**
 * GET /api/ai-analytics/models
 * Cost breakdown by AI model
 * Super Admin only
 */
router.get('/models',
    authenticate,
    requireSuperAdmin,
    async (req, res) => {
        try {
            const models = await AICostTracker.getCostsByModel();

            res.json({
                success: true,
                models,
                total_models: models.length,
                total_cost_dollars: models.reduce((sum, m) =>
                    sum + parseFloat(m.total_cost_dollars || 0), 0
                )
            });

        } catch (error) {
            logger.error('Error fetching model costs:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch model costs'
            });
        }
    }
);

/**
 * GET /api/ai-analytics/top-consumers
 * Top cost consumers (clients, users, projects)
 * Super Admin only
 */
router.get('/top-consumers',
    authenticate,
    requireSuperAdmin,
    async (req, res) => {
        try {
            const { limit = 50 } = req.query;

            const consumers = await AICostTracker.getTopConsumers(parseInt(limit));

            // Group by entity type
            const grouped = {
                clients: consumers.filter(c => c.entity_type === 'client'),
                users: consumers.filter(c => c.entity_type === 'user'),
                projects: consumers.filter(c => c.entity_type === 'project')
            };

            res.json({
                success: true,
                top_consumers: consumers,
                grouped,
                total_consumers: consumers.length
            });

        } catch (error) {
            logger.error('Error fetching top consumers:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch top consumers'
            });
        }
    }
);

/**
 * GET /api/ai-analytics/trends
 * Cost trends over time
 * Super Admin + Enterprise Admin (filtered)
 */
router.get('/trends',
    authenticate,
    requireAdmin,
    async (req, res) => {
        try {
            const {
                start_date,
                end_date,
                client_id,
                group_by = 'day'
            } = req.query;

            const filters = {
                startDate: start_date,
                endDate: end_date,
                clientId: client_id,
                groupBy: group_by
            };

            // Enterprise admins can only see their own clients
            if (req.user.role === 'admin') {
                const clientsResult = await query(
                    'SELECT id FROM clients WHERE owner_id = $1',
                    [req.user.id]
                );

                if (clientsResult.rows.length === 0) {
                    return res.json({ success: true, trends: [] });
                }

                if (client_id) {
                    const ownsClient = clientsResult.rows.some(c => c.id === client_id);
                    if (!ownsClient) {
                        return res.status(403).json({
                            error: 'Forbidden',
                            message: 'You do not have access to this client'
                        });
                    }
                } else {
                    filters.clientId = clientsResult.rows[0].id;
                }
            }

            const trends = await AICostTracker.getCostTrends(filters);

            res.json({
                success: true,
                trends,
                total_days: trends.length,
                total_cost_dollars: trends.reduce((sum, t) =>
                    sum + parseFloat(t.cost_dollars || 0), 0
                )
            });

        } catch (error) {
            logger.error('Error fetching cost trends:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch cost trends'
            });
        }
    }
);

/**
 * POST /api/ai-analytics/refresh-summary
 * Manually refresh materialized view
 * Super Admin only
 */
router.post('/refresh-summary',
    authenticate,
    requireSuperAdmin,
    async (req, res) => {
        try {
            const success = await AICostTracker.refreshSummary();

            if (success) {
                res.json({
                    success: true,
                    message: 'AI cost summary refreshed successfully'
                });
            } else {
                res.status(500).json({
                    success: false,
                    error: 'Failed to refresh summary'
                });
            }

        } catch (error) {
            logger.error('Error refreshing summary:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to refresh summary'
            });
        }
    }
);

/**
 * GET /api/ai-analytics/pricing
 * Get current model pricing configuration
 * Super Admin only
 */
router.get('/pricing',
    authenticate,
    requireSuperAdmin,
    async (req, res) => {
        try {
            const pricing = AICostTracker.MODEL_PRICING;

            res.json({
                success: true,
                pricing,
                models: Object.keys(pricing)
            });

        } catch (error) {
            logger.error('Error fetching pricing:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch pricing'
            });
        }
    }
);

module.exports = router;
