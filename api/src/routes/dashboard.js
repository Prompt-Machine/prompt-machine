// Dashboard Routes
// Provides real-time statistics and dashboard data

const express = require('express');
const { db, query } = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { cacheMiddleware } = require('../config/redis');
const { logger } = require('../utils/logger');

const router = express.Router();

// GET /api/dashboard/stats
router.get('/stats', cacheMiddleware('dashboard:stats', 300), async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role;
        const isAdmin = ['admin', 'superadmin'].includes(userRole);
        
        // Get statistics based on user role
        const stats = await db.getDashboardStats(userId, userRole);
        
        // Get additional metrics
        let additionalStats = {};
        
        if (isAdmin) {
            // Get growth metrics
            const growthQuery = await query(`
                SELECT 
                    COUNT(CASE WHEN created_at >= CURRENT_DATE - INTERVAL '7 days' THEN 1 END) as weekly_users,
                    COUNT(CASE WHEN created_at >= CURRENT_DATE - INTERVAL '30 days' THEN 1 END) as monthly_users
                FROM users
            `);
            
            const revenueQuery = await query(`
                SELECT 
                    COUNT(*) as total_subscriptions,
                    COUNT(CASE WHEN status = 'active' THEN 1 END) as active_subscriptions,
                    SUM(CASE WHEN status = 'active' AND billing_cycle = 'monthly' THEN sp.price_monthly 
                             WHEN status = 'active' AND billing_cycle = 'yearly' THEN sp.price_yearly/12 
                             ELSE 0 END) as mrr
                FROM subscriptions s
                JOIN subscription_plans sp ON sp.id = s.plan_id
            `);
            
            additionalStats = {
                growth: {
                    weekly_users: parseInt(growthQuery.rows[0].weekly_users),
                    monthly_users: parseInt(growthQuery.rows[0].monthly_users)
                },
                subscriptions: {
                    total: parseInt(revenueQuery.rows[0].total_subscriptions),
                    active: parseInt(revenueQuery.rows[0].active_subscriptions),
                    mrr: parseFloat(revenueQuery.rows[0].mrr || 0)
                }
            };
        } else {
            // Get user-specific metrics
            const userMetricsQuery = await query(`
                SELECT 
                    COUNT(DISTINCT p.id) as total_tools,
                    COUNT(DISTINCT d.id) as deployed_tools,
                    SUM(p.usage_count) as total_usage,
                    AVG(p.rating) as avg_rating
                FROM projects p
                LEFT JOIN deployments d ON d.project_id = p.id AND d.status = 'active'
                WHERE p.user_id = $1
            `, [userId]);
            
            const subscriptionQuery = await query(`
                SELECT s.*, sp.name as plan_name, sp.limits
                FROM subscriptions s
                JOIN subscription_plans sp ON sp.id = s.plan_id
                WHERE s.user_id = $1 AND s.status IN ('active', 'trialing')
                ORDER BY s.created_at DESC
                LIMIT 1
            `, [userId]);
            
            additionalStats = {
                tools: {
                    total: parseInt(userMetricsQuery.rows[0].total_tools || 0),
                    deployed: parseInt(userMetricsQuery.rows[0].deployed_tools || 0),
                    usage: parseInt(userMetricsQuery.rows[0].total_usage || 0),
                    rating: parseFloat(userMetricsQuery.rows[0].avg_rating || 0)
                },
                subscription: subscriptionQuery.rows[0] || null
            };
        }
        
        res.json({
            success: true,
            stats: {
                ...stats,
                ...additionalStats
            }
        });
        
    } catch (error) {
        logger.error('Dashboard stats error:', error);
        res.status(500).json({
            error: 'Failed to load statistics',
            message: 'Could not retrieve dashboard statistics'
        });
    }
});

// GET /api/dashboard/activity
router.get('/activity', async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role;
        const isAdmin = ['admin', 'superadmin'].includes(userRole);
        const { limit = 20, offset = 0 } = req.query;
        
        let activityQuery;
        let queryParams;
        
        if (isAdmin) {
            activityQuery = `
                SELECT 
                    ae.*,
                    u.email as user_email,
                    u.first_name || ' ' || u.last_name as user_name,
                    p.name as project_name
                FROM analytics_events ae
                LEFT JOIN users u ON u.id = ae.user_id
                LEFT JOIN projects p ON p.id = ae.project_id
                ORDER BY ae.created_at DESC
                LIMIT $1 OFFSET $2
            `;
            queryParams = [limit, offset];
        } else {
            activityQuery = `
                SELECT 
                    ae.*,
                    p.name as project_name
                FROM analytics_events ae
                LEFT JOIN projects p ON p.id = ae.project_id
                WHERE ae.user_id = $1
                ORDER BY ae.created_at DESC
                LIMIT $2 OFFSET $3
            `;
            queryParams = [userId, limit, offset];
        }
        
        const result = await query(activityQuery, queryParams);
        
        res.json({
            success: true,
            activity: result.rows,
            pagination: {
                limit: parseInt(limit),
                offset: parseInt(offset),
                total: result.rows.length
            }
        });
        
    } catch (error) {
        logger.error('Dashboard activity error:', error);
        res.status(500).json({
            error: 'Failed to load activity',
            message: 'Could not retrieve activity data'
        });
    }
});

// GET /api/dashboard/notifications
router.get('/notifications', async (req, res) => {
    try {
        const userId = req.user.id;
        const { unread = false, limit = 10 } = req.query;
        
        let notificationQuery = `
            SELECT * FROM notifications 
            WHERE user_id = $1
        `;
        
        const queryParams = [userId];
        
        if (unread === 'true') {
            notificationQuery += ' AND read = false';
        }
        
        notificationQuery += ' ORDER BY created_at DESC LIMIT $2';
        queryParams.push(limit);
        
        const result = await query(notificationQuery, queryParams);
        
        // Get unread count
        const unreadCount = await query(
            'SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND read = false',
            [userId]
        );
        
        res.json({
            success: true,
            notifications: result.rows,
            unread_count: parseInt(unreadCount.rows[0].count)
        });
        
    } catch (error) {
        logger.error('Dashboard notifications error:', error);
        res.status(500).json({
            error: 'Failed to load notifications',
            message: 'Could not retrieve notifications'
        });
    }
});

// POST /api/dashboard/notifications/:id/read
router.post('/notifications/:id/read', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        
        await query(
            'UPDATE notifications SET read = true, read_at = NOW() WHERE id = $1 AND user_id = $2',
            [id, userId]
        );
        
        res.json({
            success: true,
            message: 'Notification marked as read'
        });
        
    } catch (error) {
        logger.error('Mark notification read error:', error);
        res.status(500).json({
            error: 'Failed to update notification',
            message: 'Could not mark notification as read'
        });
    }
});

// POST /api/dashboard/notifications/read-all
router.post('/notifications/read-all', async (req, res) => {
    try {
        const userId = req.user.id;
        
        const result = await query(
            'UPDATE notifications SET read = true, read_at = NOW() WHERE user_id = $1 AND read = false',
            [userId]
        );
        
        res.json({
            success: true,
            message: 'All notifications marked as read',
            updated: result.rowCount
        });
        
    } catch (error) {
        logger.error('Mark all notifications read error:', error);
        res.status(500).json({
            error: 'Failed to update notifications',
            message: 'Could not mark notifications as read'
        });
    }
});

// GET /api/dashboard/charts/revenue (admin only)
router.get('/charts/revenue', authorize('admin', 'superadmin'), async (req, res) => {
    try {
        const { period = '30d' } = req.query;
        
        let interval;
        let groupBy;
        
        switch (period) {
            case '7d':
                interval = '7 days';
                groupBy = 'DATE(created_at)';
                break;
            case '30d':
                interval = '30 days';
                groupBy = 'DATE(created_at)';
                break;
            case '90d':
                interval = '90 days';
                groupBy = 'DATE_TRUNC(\'week\', created_at)';
                break;
            case '1y':
                interval = '1 year';
                groupBy = 'DATE_TRUNC(\'month\', created_at)';
                break;
            default:
                interval = '30 days';
                groupBy = 'DATE(created_at)';
        }
        
        const revenueData = await query(`
            SELECT 
                ${groupBy} as date,
                COUNT(*) as transactions,
                SUM(amount) as revenue
            FROM invoices
            WHERE status = 'succeeded'
            AND created_at >= CURRENT_DATE - INTERVAL '${interval}'
            GROUP BY ${groupBy}
            ORDER BY date ASC
        `);
        
        res.json({
            success: true,
            chart_data: revenueData.rows
        });
        
    } catch (error) {
        logger.error('Revenue chart error:', error);
        res.status(500).json({
            error: 'Failed to load chart data',
            message: 'Could not retrieve revenue data'
        });
    }
});

// GET /api/dashboard/charts/users (admin only)
router.get('/charts/users', authorize('admin', 'superadmin'), async (req, res) => {
    try {
        const { period = '30d' } = req.query;
        
        let interval;
        switch (period) {
            case '7d':
                interval = '7 days';
                break;
            case '30d':
                interval = '30 days';
                break;
            case '90d':
                interval = '90 days';
                break;
            case '1y':
                interval = '1 year';
                break;
            default:
                interval = '30 days';
        }
        
        const userData = await query(`
            SELECT 
                DATE(created_at) as date,
                COUNT(*) as new_users,
                COUNT(CASE WHEN email_verified = true THEN 1 END) as verified_users
            FROM users
            WHERE created_at >= CURRENT_DATE - INTERVAL '${interval}'
            GROUP BY DATE(created_at)
            ORDER BY date ASC
        `);
        
        res.json({
            success: true,
            chart_data: userData.rows
        });
        
    } catch (error) {
        logger.error('Users chart error:', error);
        res.status(500).json({
            error: 'Failed to load chart data',
            message: 'Could not retrieve user data'
        });
    }
});

// GET /api/dashboard/charts/tools
router.get('/charts/tools', async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role;
        const isAdmin = ['admin', 'superadmin'].includes(userRole);
        const { period = '30d' } = req.query;
        
        let interval;
        switch (period) {
            case '7d':
                interval = '7 days';
                break;
            case '30d':
                interval = '30 days';
                break;
            case '90d':
                interval = '90 days';
                break;
            default:
                interval = '30 days';
        }
        
        let toolsQuery;
        let queryParams = [];
        
        if (isAdmin) {
            toolsQuery = `
                SELECT 
                    DATE(p.created_at) as date,
                    COUNT(DISTINCT p.id) as tools_created,
                    COUNT(DISTINCT d.id) as tools_deployed,
                    SUM(p.usage_count) as total_usage
                FROM projects p
                LEFT JOIN deployments d ON d.project_id = p.id AND DATE(d.created_at) = DATE(p.created_at)
                WHERE p.created_at >= CURRENT_DATE - INTERVAL '${interval}'
                GROUP BY DATE(p.created_at)
                ORDER BY date ASC
            `;
        } else {
            toolsQuery = `
                SELECT 
                    DATE(p.created_at) as date,
                    COUNT(DISTINCT p.id) as tools_created,
                    COUNT(DISTINCT d.id) as tools_deployed,
                    SUM(p.usage_count) as total_usage
                FROM projects p
                LEFT JOIN deployments d ON d.project_id = p.id AND DATE(d.created_at) = DATE(p.created_at)
                WHERE p.user_id = $1 
                AND p.created_at >= CURRENT_DATE - INTERVAL '${interval}'
                GROUP BY DATE(p.created_at)
                ORDER BY date ASC
            `;
            queryParams = [userId];
        }
        
        const toolsData = await query(toolsQuery, queryParams);
        
        res.json({
            success: true,
            chart_data: toolsData.rows
        });
        
    } catch (error) {
        logger.error('Tools chart error:', error);
        res.status(500).json({
            error: 'Failed to load chart data',
            message: 'Could not retrieve tools data'
        });
    }
});

// GET /api/dashboard/quick-stats
router.get('/quick-stats', cacheMiddleware('dashboard:quick-stats', 60), async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role;
        const isAdmin = ['admin', 'superadmin'].includes(userRole);
        
        let stats = {};
        
        if (isAdmin) {
            // Admin quick stats
            const result = await query(`
                SELECT 
                    (SELECT COUNT(*) FROM users WHERE created_at >= CURRENT_DATE) as today_users,
                    (SELECT COUNT(*) FROM projects WHERE created_at >= CURRENT_DATE) as today_tools,
                    (SELECT COUNT(*) FROM subscriptions WHERE created_at >= CURRENT_DATE) as today_subscriptions,
                    (SELECT SUM(amount) FROM invoices WHERE created_at >= CURRENT_DATE AND status = 'succeeded') as today_revenue,
                    (SELECT COUNT(*) FROM users WHERE status = 'active') as active_users,
                    (SELECT COUNT(*) FROM deployments WHERE status = 'active') as active_deployments
            `);
            
            stats = result.rows[0];
        } else {
            // User quick stats
            const result = await query(`
                SELECT 
                    (SELECT COUNT(*) FROM projects WHERE user_id = $1) as my_tools,
                    (SELECT COUNT(*) FROM deployments d JOIN projects p ON p.id = d.project_id WHERE p.user_id = $1 AND d.status = 'active') as my_deployments,
                    (SELECT SUM(usage_count) FROM projects WHERE user_id = $1) as total_usage,
                    (SELECT COUNT(*) FROM analytics_events WHERE user_id = $1 AND created_at >= CURRENT_DATE) as today_events
            `, [userId]);
            
            stats = result.rows[0];
        }
        
        res.json({
            success: true,
            stats
        });
        
    } catch (error) {
        logger.error('Quick stats error:', error);
        res.status(500).json({
            error: 'Failed to load quick stats',
            message: 'Could not retrieve statistics'
        });
    }
});

module.exports = router;
