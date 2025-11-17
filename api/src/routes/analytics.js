// Analytics Routes - Security Enhanced Version
// Handles analytics tracking and reporting with comprehensive security

const express = require('express');
const { db, query } = require('../config/database');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const { validateRequest, schemas } = require('../middleware/validation');
const { 
    validateTimeInterval, 
    validateSortField,
    validateOrderDirection,
    validatePagination,
    sanitizeInput,
    ALLOWED_SORT_FIELDS
} = require('../utils/security');

const router = express.Router();

// Helper function to build secure date interval queries
function getSecureDateInterval(period) {
    const validInterval = validateTimeInterval(period);
    return validInterval;
}

// Helper function to build secure ORDER BY clauses
function getSecureOrderBy(table, field, direction = 'DESC') {
    const safeField = validateSortField(table, field);
    const safeDirection = validateOrderDirection(direction);
    return `${safeField} ${safeDirection}`;
}

// Helper function for secure date formatting in GROUP BY
function getSecureDateFormat(groupBy) {
    const validFormats = {
        'day': 'DATE(created_at)',
        'week': "DATE_TRUNC('week', created_at)",
        'month': "DATE_TRUNC('month', created_at)"
    };
    
    return validFormats[groupBy] || validFormats['day'];
}

// POST /api/analytics/track (public endpoint for tool tracking)
router.post('/track', 
    optionalAuth,
    validateRequest(schemas.trackEvent),
    async (req, res) => {
        try {
            const {
                tool_id,
                subdomain,
                event_type,
                event_category = 'tool',
                event_action,
                event_label,
                event_value,
                metadata = {}
            } = req.body;

            // Validate session_id is a UUID or null
            let session_id = null;
            if (metadata.session_id && isValidUUID(metadata.session_id)) {
                session_id = metadata.session_id;
            }
            // Note: req.sessionID is a Connect session string, not a UUID, so we skip it

            // Track event with sanitized data
            await db.trackEvent({
                user_id: req.user?.id || null,
                project_id: tool_id,
                session_id: session_id,
                event_type,
                event_category,
                event_action,
                event_label: sanitizeInput(event_label, 'text'),
                event_value,
                metadata: { ...metadata, subdomain }
            });
            
            res.json({ 
                success: true,
                message: 'Event tracked successfully'
            });
            
        } catch (error) {
            logger.error('Track event error:', error);
            res.status(500).json({ 
                error: 'Failed to track event',
                message: 'Could not record analytics event'
            });
        }
    }
);

// GET /api/analytics/overview
router.get('/overview', 
    authenticate,
    validateRequest(schemas.search, 'query'),
    async (req, res) => {
        try {
            const userId = req.user.id;
            const { period = '30d' } = req.query;
            
            // Use parameterized query with validated interval
            const interval = getSecureDateInterval(period);
            
            // Use parameterized query to prevent SQL injection
            const overviewQuery = `
                SELECT 
                    COUNT(*) as total_events,
                    COUNT(DISTINCT session_id) as unique_sessions,
                    COUNT(DISTINCT DATE(created_at)) as active_days
                FROM analytics_events
                WHERE user_id = $1
                AND created_at >= CURRENT_DATE - INTERVAL $2
            `;
            
            const overview = await query(overviewQuery, [userId, interval]);
            
            res.json({
                success: true,
                overview: overview.rows[0],
                period
            });
            
        } catch (error) {
            logger.error('Analytics overview error:', error);
            res.status(500).json({
                error: 'Failed to load analytics',
                message: 'Could not retrieve analytics data'
            });
        }
    }
);

// GET /api/analytics/usage - User usage statistics
router.get('/usage', 
    authenticate,
    validateRequest(schemas.search, 'query'),
    async (req, res) => {
        try {
            const userId = req.user.id;
            const { period = '30d', tool_id } = req.query;
            
            // Validate and sanitize interval
            const interval = getSecureDateInterval(period);
            
            // Build parameterized query
            let usageQuery = `
                SELECT 
                    DATE(created_at) as date,
                    COUNT(*) as events,
                    COUNT(DISTINCT session_id) as sessions,
                    COUNT(DISTINCT user_id) as unique_users,
                    COUNT(CASE WHEN event_type = 'page_view' THEN 1 END) as page_views,
                    COUNT(CASE WHEN event_type = 'action' THEN 1 END) as actions,
                    AVG(CAST(metadata->>'duration' AS NUMERIC)) as avg_session_duration
                FROM analytics_events
                WHERE created_at >= CURRENT_DATE - INTERVAL $1
            `;
            
            const queryParams = [interval];
            
            if (tool_id) {
                // Validate UUID format
                if (!isValidUUID(tool_id)) {
                    return res.status(400).json({
                        error: 'Invalid tool ID',
                        message: 'Tool ID must be a valid UUID'
                    });
                }
                usageQuery += ' AND project_id = $2';
                queryParams.push(tool_id);
            } else {
                usageQuery += ' AND user_id = $2';
                queryParams.push(userId);
            }
            
            usageQuery += ' GROUP BY DATE(created_at) ORDER BY date DESC';
            
            const usage = await query(usageQuery, queryParams);
            
            // Get summary statistics with parameterized query
            const summaryQuery = `
                SELECT 
                    COUNT(DISTINCT project_id) as total_tools,
                    COUNT(DISTINCT session_id) as total_sessions,
                    COUNT(*) as total_events,
                    COUNT(DISTINCT user_id) as total_users
                FROM analytics_events
                WHERE user_id = $1
                AND created_at >= CURRENT_DATE - INTERVAL $2
            `;
            
            const summary = await query(summaryQuery, [userId, interval]);
            
            res.json({
                success: true,
                usage: {
                    daily: usage.rows,
                    summary: summary.rows[0],
                    period
                }
            });
            
        } catch (error) {
            logger.error('Analytics usage error:', error);
            res.status(500).json({
                error: 'Failed to load usage analytics',
                message: 'Could not retrieve usage statistics'
            });
        }
    }
);

// GET /api/analytics/tools - Tool analytics
router.get('/tools', 
    authenticate,
    validateRequest(schemas.pagination, 'query'),
    async (req, res) => {
        try {
            const userId = req.user.id;
            const isAdmin = ['admin', 'superadmin'].includes(req.user.role);
            const { period = '30d', sort = 'usage_count', order = 'DESC' } = req.query;
            
            // Validate and sanitize inputs
            const interval = getSecureDateInterval(period);
            const orderByClause = getSecureOrderBy('projects', sort, order);
            
            // Build secure parameterized query
            let toolsQuery = `
                SELECT 
                    p.id,
                    p.name,
                    p.description,
                    p.usage_count,
                    p.rating,
                    p.rating_count,
                    COUNT(DISTINCT ae.session_id) as sessions,
                    COUNT(DISTINCT ae.user_id) as unique_users,
                    COUNT(ae.id) as events,
                    MAX(ae.created_at) as last_active,
                    COUNT(DISTINCT d.id) as deployments
                FROM projects p
                LEFT JOIN analytics_events ae ON ae.project_id = p.id 
                    AND ae.created_at >= CURRENT_DATE - INTERVAL $1
                LEFT JOIN deployments d ON d.project_id = p.id AND d.status = 'active'
            `;
            
            const queryParams = [interval];
            
            if (!isAdmin) {
                toolsQuery += ' WHERE p.user_id = $2';
                queryParams.push(userId);
            }
            
            toolsQuery += ` 
                GROUP BY p.id
                ORDER BY ${orderByClause} NULLS LAST
                LIMIT 50
            `;
            
            const tools = await query(toolsQuery, queryParams);
            
            // Get top performing tool with secure query
            const topToolQuery = `
                SELECT 
                    p.id,
                    p.name,
                    p.usage_count,
                    p.rating
                FROM projects p
                ${!isAdmin ? 'WHERE p.user_id = $1' : ''}
                ORDER BY p.usage_count DESC, p.rating DESC NULLS LAST
                LIMIT 1
            `;
            
            const topTool = await query(topToolQuery, isAdmin ? [] : [userId]);
            
            res.json({
                success: true,
                analytics: {
                    tools: tools.rows,
                    top_tool: topTool.rows[0] || null,
                    period,
                    total_tools: tools.rows.length
                }
            });
            
        } catch (error) {
            logger.error('Analytics tools error:', error);
            res.status(500).json({
                error: 'Failed to load tool analytics',
                message: 'Could not retrieve tool statistics'
            });
        }
    }
);

// GET /api/analytics/revenue - Revenue analytics (admin only)
router.get('/revenue', 
    authenticate,
    validateRequest(schemas.search, 'query'),
    async (req, res) => {
        try {
            const userRole = req.user.role;
            
            // Authorization check
            if (!['admin', 'superadmin'].includes(userRole)) {
                return res.status(403).json({
                    error: 'Access denied',
                    message: 'Admin access required'
                });
            }
            
            const { period = '30d', group_by = 'day' } = req.query;
            
            // Validate and sanitize inputs
            const interval = getSecureDateInterval(period);
            const dateFormat = getSecureDateFormat(group_by);
            
            // Revenue by period with parameterized queries
            const revenueQuery = `
                SELECT 
                    ${dateFormat} as date,
                    COUNT(*) as transactions,
                    COUNT(DISTINCT user_id) as customers,
                    SUM(amount) as revenue,
                    AVG(amount) as avg_transaction,
                    COUNT(CASE WHEN status = 'succeeded' THEN 1 END) as successful,
                    COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed,
                    SUM(CASE WHEN status = 'refunded' THEN amount END) as refunded
                FROM invoices
                WHERE created_at >= CURRENT_DATE - INTERVAL $1
                GROUP BY ${dateFormat}
                ORDER BY date DESC
            `;
            
            const revenue = await query(revenueQuery, [interval]);
            
            // MRR calculation - no user input, safe query
            const mrrQuery = `
                SELECT 
                    COUNT(*) as active_subscriptions,
                    SUM(CASE 
                        WHEN billing_cycle = 'monthly' THEN sp.price_monthly 
                        WHEN billing_cycle = 'yearly' THEN sp.price_yearly / 12
                        ELSE 0 
                    END) as mrr,
                    SUM(CASE 
                        WHEN billing_cycle = 'yearly' THEN sp.price_yearly
                        WHEN billing_cycle = 'monthly' THEN sp.price_monthly * 12
                        ELSE 0
                    END) as arr
                FROM subscriptions s
                JOIN subscription_plans sp ON sp.id = s.plan_id
                WHERE s.status IN ('active', 'trialing')
            `;
            
            const mrr = await query(mrrQuery);
            
            // Revenue by plan - no user input, safe query
            const planRevenueQuery = `
                SELECT 
                    sp.name as plan_name,
                    COUNT(s.id) as subscriptions,
                    SUM(CASE 
                        WHEN s.billing_cycle = 'monthly' THEN sp.price_monthly 
                        WHEN s.billing_cycle = 'yearly' THEN sp.price_yearly / 12
                        ELSE 0 
                    END) as monthly_revenue
                FROM subscriptions s
                JOIN subscription_plans sp ON sp.id = s.plan_id
                WHERE s.status IN ('active', 'trialing')
                GROUP BY sp.id, sp.name
                ORDER BY monthly_revenue DESC
            `;
            
            const planRevenue = await query(planRevenueQuery);
            
            res.json({
                success: true,
                revenue: {
                    timeline: revenue.rows,
                    mrr: parseFloat(mrr.rows[0]?.mrr || 0),
                    arr: parseFloat(mrr.rows[0]?.arr || 0),
                    active_subscriptions: parseInt(mrr.rows[0]?.active_subscriptions || 0),
                    by_plan: planRevenue.rows,
                    period,
                    group_by
                }
            });
            
        } catch (error) {
            logger.error('Analytics revenue error:', error);
            res.status(500).json({
                error: 'Failed to load revenue analytics',
                message: 'Could not retrieve revenue data'
            });
        }
    }
);

// GET /api/analytics/growth - Growth metrics
router.get('/growth', 
    authenticate,
    validateRequest(schemas.search, 'query'),
    async (req, res) => {
        try {
            const userRole = req.user.role;
            
            // Authorization check
            if (!['admin', 'superadmin'].includes(userRole)) {
                return res.status(403).json({
                    error: 'Access denied',
                    message: 'Admin access required'
                });
            }
            
            const { period = '30d' } = req.query;
            
            // Validate and sanitize interval
            const interval = getSecureDateInterval(period);
            
            // User growth with parameterized query
            const userGrowthQuery = `
                SELECT 
                    DATE(created_at) as date,
                    COUNT(*) as new_users,
                    SUM(COUNT(*)) OVER (ORDER BY DATE(created_at)) as cumulative_users
                FROM users
                WHERE created_at >= CURRENT_DATE - INTERVAL $1
                GROUP BY DATE(created_at)
                ORDER BY date DESC
            `;
            
            const userGrowth = await query(userGrowthQuery, [interval]);
            
            // Tool growth with parameterized query
            const toolGrowthQuery = `
                SELECT 
                    DATE(created_at) as date,
                    COUNT(*) as new_tools,
                    SUM(COUNT(*)) OVER (ORDER BY DATE(created_at)) as cumulative_tools
                FROM projects
                WHERE created_at >= CURRENT_DATE - INTERVAL $1
                GROUP BY DATE(created_at)
                ORDER BY date DESC
            `;
            
            const toolGrowth = await query(toolGrowthQuery, [interval]);
            
            // Subscription growth with parameterized query
            const subscriptionGrowthQuery = `
                SELECT 
                    DATE(created_at) as date,
                    COUNT(*) as new_subscriptions,
                    COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancellations,
                    SUM(COUNT(CASE WHEN status != 'cancelled' THEN 1 END)) OVER (ORDER BY DATE(created_at)) as cumulative_active
                FROM subscriptions
                WHERE created_at >= CURRENT_DATE - INTERVAL $1
                GROUP BY DATE(created_at)
                ORDER BY date DESC
            `;
            
            const subscriptionGrowth = await query(subscriptionGrowthQuery, [interval]);
            
            // Key metrics with parameterized queries
            const metricsQuery = `
                SELECT 
                    (SELECT COUNT(*) FROM users WHERE created_at >= CURRENT_DATE - INTERVAL $1) as new_users,
                    (SELECT COUNT(*) FROM users WHERE last_login >= CURRENT_DATE - INTERVAL '7 days') as active_users,
                    (SELECT COUNT(*) FROM projects WHERE created_at >= CURRENT_DATE - INTERVAL $1) as new_tools,
                    (SELECT COUNT(*) FROM deployments WHERE created_at >= CURRENT_DATE - INTERVAL $1 AND status = 'active') as new_deployments,
                    (SELECT COUNT(*) FROM subscriptions WHERE created_at >= CURRENT_DATE - INTERVAL $1 AND status = 'active') as new_subscriptions,
                    (SELECT COUNT(*) FROM subscriptions WHERE updated_at >= CURRENT_DATE - INTERVAL $1 AND status = 'cancelled') as churned_subscriptions
            `;
            
            const metrics = await query(metricsQuery, [interval]);
            
            // Calculate growth rates with parameterized queries
            const previousPeriodQuery = `
                WITH intervals AS (
                    SELECT 
                        CURRENT_DATE - INTERVAL $1 as period_end,
                        CURRENT_DATE - INTERVAL $2 as period_start
                )
                SELECT 
                    (SELECT COUNT(*) FROM users, intervals 
                     WHERE created_at >= period_start AND created_at < period_end) as prev_users,
                    (SELECT COUNT(*) FROM projects, intervals 
                     WHERE created_at >= period_start AND created_at < period_end) as prev_tools,
                    (SELECT COUNT(*) FROM subscriptions, intervals 
                     WHERE created_at >= period_start AND created_at < period_end AND status = 'active') as prev_subscriptions
            `;
            
            // Double the interval for previous period
            const doubleInterval = interval.replace(/(\d+)/, (match) => parseInt(match) * 2);
            const prevMetrics = await query(previousPeriodQuery, [interval, doubleInterval]);
            
            const currentMetrics = metrics.rows[0];
            const previousMetrics = prevMetrics.rows[0];
            
            const userGrowthRate = previousMetrics.prev_users > 0 ? 
                ((currentMetrics.new_users - previousMetrics.prev_users) / previousMetrics.prev_users * 100).toFixed(2) : 0;
            
            const toolGrowthRate = previousMetrics.prev_tools > 0 ? 
                ((currentMetrics.new_tools - previousMetrics.prev_tools) / previousMetrics.prev_tools * 100).toFixed(2) : 0;
            
            const subscriptionGrowthRate = previousMetrics.prev_subscriptions > 0 ? 
                ((currentMetrics.new_subscriptions - previousMetrics.prev_subscriptions) / previousMetrics.prev_subscriptions * 100).toFixed(2) : 0;
            
            res.json({
                success: true,
                growth: {
                    users: userGrowth.rows,
                    tools: toolGrowth.rows,
                    subscriptions: subscriptionGrowth.rows,
                    metrics: {
                        ...currentMetrics,
                        user_growth_rate: parseFloat(userGrowthRate),
                        tool_growth_rate: parseFloat(toolGrowthRate),
                        subscription_growth_rate: parseFloat(subscriptionGrowthRate),
                        churn_rate: currentMetrics.new_subscriptions > 0 ? 
                            (currentMetrics.churned_subscriptions / currentMetrics.new_subscriptions * 100).toFixed(2) : 0
                    },
                    period
                }
            });
            
        } catch (error) {
            logger.error('Analytics growth error:', error);
            res.status(500).json({
                error: 'Failed to load growth metrics',
                message: 'Could not retrieve growth data'
            });
        }
    }
);

// Helper function to validate UUID
function isValidUUID(uuid) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(uuid);
}

module.exports = router;