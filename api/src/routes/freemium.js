/**
 * Freemium API Routes
 * Endpoints for feature flags, usage limits, and conversion tracking
 *
 * @version 1.0.0
 * @date 2025-11-16
 */

const express = require('express');
const router = express.Router();
const { authenticate, optionalAuth } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const freemiumService = require('../services/freemiumService');
const {
    validateFreemiumRequest,
    ensureSessionId,
    validateToolId,
    validateKey,
    sanitizeJSONBValue
} = require('../utils/freemiumValidation');
const {
    freemiumPublicLimiter,
    freemiumTrackingLimiter,
    analyticsLimiter
} = require('../middleware/rateLimiters');
const freemiumCleanupService = require('../services/freemiumCleanupService');

// ============================================================================
// FEATURE ACCESS ENDPOINTS (Public + Authenticated)
// ============================================================================

/**
 * POST /api/freemium/check-feature
 * Check if user has access to a specific feature
 * Public endpoint - works for anonymous and authenticated users
 * Rate limit: 120 req/min (Bug #8 fix)
 */
router.post('/check-feature', freemiumPublicLimiter, optionalAuth, async (req, res) => {
    try {
        // ⚠️ BUG FIX (Bugs #3, #4): Comprehensive validation
        const validation = validateFreemiumRequest(req, ['tool_id', 'feature_key']);

        if (!validation.valid) {
            return res.status(400).json({
                error: 'Validation failed',
                message: validation.errors.join(', '),
                errors: validation.errors
            });
        }

        const { tool_id, feature_key, userId, sessionId } = validation.validated;

        const result = await freemiumService.checkFeatureAccess(
            tool_id,
            feature_key,
            userId,
            sessionId
        );

        res.json({
            success: true,
            ...result
        });

    } catch (error) {
        logger.error('Check feature error:', error);
        res.status(500).json({
            error: 'Failed to check feature access',
            message: error.message
        });
    }
});

/**
 * POST /api/freemium/check-limit
 * Check if user has exceeded usage limit
 * Public endpoint - works for anonymous and authenticated users
 * Rate limit: 120 req/min (Bug #8 fix)
 */
router.post('/check-limit', freemiumPublicLimiter, optionalAuth, async (req, res) => {
    try {
        // ⚠️ BUG FIX (Bugs #3, #4): Comprehensive validation
        const validation = validateFreemiumRequest(req, ['tool_id', 'limit_key']);

        if (!validation.valid) {
            return res.status(400).json({
                error: 'Validation failed',
                message: validation.errors.join(', '),
                errors: validation.errors
            });
        }

        const { tool_id, limit_key, userId, sessionId, requested_amount } = validation.validated;

        const result = await freemiumService.checkUsageLimit(
            tool_id,
            limit_key,
            userId,
            sessionId,
            requested_amount
        );

        res.json({
            success: true,
            ...result
        });

    } catch (error) {
        logger.error('Check limit error:', error);
        res.status(500).json({
            error: 'Failed to check usage limit',
            message: error.message
        });
    }
});

/**
 * POST /api/freemium/track-usage
 * Track usage of a feature
 * Public endpoint for deployed tools to track usage
 * Rate limit: 60 req/min (Bug #8 fix - stricter for DB writes)
 */
router.post('/track-usage', freemiumTrackingLimiter, optionalAuth, async (req, res) => {
    try {
        // ⚠️ BUG FIX (Bugs #3, #4): Comprehensive validation
        const validation = validateFreemiumRequest(req, ['tool_id', 'limit_key']);

        if (!validation.valid) {
            return res.status(400).json({
                error: 'Validation failed',
                message: validation.errors.join(', '),
                errors: validation.errors
            });
        }

        const { tool_id, limit_key, userId, sessionId, usage_count, usage_value, metadata } = validation.validated;

        // Add request metadata
        metadata.ip_address = req.ip;
        metadata.user_agent = req.headers['user-agent'];
        metadata.referer = req.headers['referer'] || req.headers['referrer'];

        const result = await freemiumService.trackUsage({
            toolId: tool_id,
            userId,
            sessionId,
            limitKey: limit_key,
            usageCount: usage_count,
            usageValue: usage_value,
            metadata
        });

        res.json(result);

    } catch (error) {
        logger.error('Track usage error:', error);
        // Don't fail - just log
        res.json({ success: false, error: error.message });
    }
});

/**
 * POST /api/freemium/track-conversion
 * Track conversion event (limit hit, upgrade prompt shown, etc.)
 * Public endpoint for deployed tools
 * Rate limit: 60 req/min (Bug #8 fix - stricter for DB writes)
 */
router.post('/track-conversion', freemiumTrackingLimiter, optionalAuth, async (req, res) => {
    try {
        // ⚠️ BUG FIX (Bugs #3, #4): Comprehensive validation
        const validation = validateFreemiumRequest(req, ['tool_id', 'event_type']);

        if (!validation.valid) {
            return res.status(400).json({
                error: 'Validation failed',
                message: validation.errors.join(', '),
                errors: validation.errors
            });
        }

        const {
            tool_id,
            event_type,
            userId,
            sessionId,
            metadata
        } = validation.validated;

        const {
            trigger_feature = null,
            trigger_limit_key = null,
            current_tier = 'free',
            target_tier = 'pro'
        } = req.body;

        const result = await freemiumService.trackConversionEvent({
            toolId: tool_id,
            userId,
            sessionId,
            eventType: event_type,
            triggerFeature: trigger_feature,
            triggerLimitKey: trigger_limit_key,
            currentTier: current_tier,
            targetTier: target_tier,
            metadata,
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'],
            referer: req.headers['referer'] || req.headers['referrer']
        });

        res.json(result);

    } catch (error) {
        logger.error('Track conversion error:', error);
        // Don't fail - just log
        res.json({ success: false, error: error.message });
    }
});

/**
 * POST /api/freemium/atomic-check-track
 * ATOMIC check limit and track usage in single operation
 * ⚠️ RECOMMENDED ENDPOINT: Prevents race conditions (Bug #1 fix)
 * Public endpoint for deployed tools
 * Rate limit: 60 req/min
 */
router.post('/atomic-check-track', freemiumTrackingLimiter, optionalAuth, async (req, res) => {
    try {
        // ⚠️ BUG FIX (Bugs #1, #3, #4): Atomic operation with full validation
        const validation = validateFreemiumRequest(req, ['tool_id', 'limit_key']);

        if (!validation.valid) {
            return res.status(400).json({
                error: 'Validation failed',
                message: validation.errors.join(', '),
                errors: validation.errors
            });
        }

        const { tool_id, limit_key, userId, sessionId, usage_count, usage_value, requested_amount, metadata } = validation.validated;

        // Add request metadata
        metadata.ip_address = req.ip;
        metadata.user_agent = req.headers['user-agent'];
        metadata.referer = req.headers['referer'] || req.headers['referrer'];

        // Call atomic service method
        // This uses PostgreSQL SELECT FOR UPDATE to lock the limit row
        // Preventing race conditions where 2+ simultaneous requests bypass limits
        const result = await freemiumService.atomicCheckAndTrack({
            toolId: tool_id,
            userId,
            sessionId,
            limitKey: limit_key,
            requestedAmount: requested_amount,
            usageCount: usage_count,
            metadata
        });

        // Return appropriate status code
        if (!result.allowed && result.reason === 'limit_exceeded') {
            return res.status(429).json(result); // 429 Too Many Requests
        }

        res.json(result);

    } catch (error) {
        logger.error('Atomic check-track error:', error);
        res.status(500).json({
            success: false,
            allowed: false,
            tracked: false,
            error: 'Failed to process request',
            message: error.message
        });
    }
});

/**
 * GET /api/freemium/tool/:toolId/config
 * Get feature configuration for a tool
 * Public endpoint - returns configuration based on user's tier
 */
router.get('/tool/:toolId/config', optionalAuth, async (req, res) => {
    try {
        const { toolId } = req.params;
        const userId = req.user?.id || null;

        const result = await freemiumService.getToolFeatureConfig(toolId, userId);

        res.json(result);

    } catch (error) {
        logger.error('Get tool config error:', error);
        res.status(500).json({
            error: 'Failed to get tool configuration',
            message: error.message
        });
    }
});

// ============================================================================
// ADMIN ENDPOINTS (Authenticated, tool owner or admin)
// ============================================================================

/**
 * GET /api/freemium/tool/:toolId/analytics
 * Get conversion analytics for a tool
 * Requires authentication and tool ownership
 * Rate limit: 30 req/min (Bug #8 fix)
 */
router.get('/tool/:toolId/analytics', analyticsLimiter, authenticate, async (req, res) => {
    try {
        const { toolId } = req.params;
        const { days = 30 } = req.query;

        // Verify tool ownership
        const { query: dbQuery } = require('../config/database');
        const toolCheck = await dbQuery(
            `SELECT user_id FROM instavibe_projects WHERE id = $1
             UNION
             SELECT user_id FROM pe2_projects WHERE id = $1`,
            [toolId]
        );

        if (toolCheck.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found'
            });
        }

        const toolOwnerId = toolCheck.rows[0].user_id;

        // Check if user is owner or admin
        if (toolOwnerId !== req.user.id && req.user.role !== 'superadmin') {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to view analytics for this tool'
            });
        }

        const result = await freemiumService.getConversionAnalytics(toolId, parseInt(days));

        res.json(result);

    } catch (error) {
        logger.error('Get conversion analytics error:', error);
        res.status(500).json({
            error: 'Failed to get analytics',
            message: error.message
        });
    }
});

/**
 * POST /api/freemium/tool/:toolId/feature-flag
 * Create or update a feature flag for a tool
 * Requires authentication and tool ownership
 */
router.post('/tool/:toolId/feature-flag', authenticate, async (req, res) => {
    try {
        const { toolId } = req.params;
        const {
            module_type,
            feature_key,
            feature_name,
            feature_description,
            free_enabled = false,
            free_value = null,
            authenticated_enabled = true,
            authenticated_value = null,
            pro_enabled = true,
            pro_value = null,
            enterprise_enabled = true,
            enterprise_value = null,
            requires_payment = false,
            upgrade_message,
            upgrade_cta
        } = req.body;

        // Verify tool ownership
        const { query: dbQuery } = require('../config/database');
        const toolCheck = await dbQuery(
            `SELECT user_id FROM instavibe_projects WHERE id = $1
             UNION
             SELECT user_id FROM pe2_projects WHERE id = $1`,
            [toolId]
        );

        if (toolCheck.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found'
            });
        }

        const toolOwnerId = toolCheck.rows[0].user_id;

        if (toolOwnerId !== req.user.id && req.user.role !== 'superadmin') {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to configure this tool'
            });
        }

        // ⚠️ BUG FIX (Bug #11): Sanitize JSONB values to prevent double stringification
        const sanitizedFreeValue = sanitizeJSONBValue(free_value);
        const sanitizedAuthValue = sanitizeJSONBValue(authenticated_value);
        const sanitizedProValue = sanitizeJSONBValue(pro_value);
        const sanitizedEnterpriseValue = sanitizeJSONBValue(enterprise_value);

        // Upsert feature flag
        const result = await dbQuery(
            `INSERT INTO tool_feature_flags (
                tool_id, module_type, feature_key, feature_name, feature_description,
                free_enabled, free_value,
                authenticated_enabled, authenticated_value,
                pro_enabled, pro_value,
                enterprise_enabled, enterprise_value,
                requires_payment, upgrade_message, upgrade_cta
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
            ON CONFLICT (tool_id, feature_key)
            DO UPDATE SET
                feature_name = $4,
                feature_description = $5,
                free_enabled = $6,
                free_value = $7,
                authenticated_enabled = $8,
                authenticated_value = $9,
                pro_enabled = $10,
                pro_value = $11,
                enterprise_enabled = $12,
                enterprise_value = $13,
                requires_payment = $14,
                upgrade_message = $15,
                upgrade_cta = $16,
                updated_at = CURRENT_TIMESTAMP
            RETURNING *`,
            [
                toolId, module_type, feature_key, feature_name, feature_description,
                free_enabled, sanitizedFreeValue,
                authenticated_enabled, sanitizedAuthValue,
                pro_enabled, sanitizedProValue,
                enterprise_enabled, sanitizedEnterpriseValue,
                requires_payment, upgrade_message, upgrade_cta
            ]
        );

        logger.info(`Feature flag configured: ${feature_key} for tool ${toolId} by user ${req.user.id}`);

        res.json({
            success: true,
            feature_flag: result.rows[0]
        });

    } catch (error) {
        logger.error('Configure feature flag error:', error);
        res.status(500).json({
            error: 'Failed to configure feature flag',
            message: error.message
        });
    }
});

/**
 * POST /api/freemium/tool/:toolId/usage-limit
 * Create or update a usage limit for a tool
 * Requires authentication and tool ownership
 */
router.post('/tool/:toolId/usage-limit', authenticate, async (req, res) => {
    try {
        const { toolId } = req.params;
        const {
            module_type,
            limit_key,
            limit_name,
            limit_description,
            limit_type,
            period,
            free_limit = 0,
            free_enabled = false,
            authenticated_limit = null,
            authenticated_enabled = true,
            pro_limit = null,
            pro_enabled = true,
            enterprise_limit = -1,
            enterprise_enabled = true,
            enforce_limit = true,
            grace_percentage = 0,
            limit_reached_message,
            upgrade_message
        } = req.body;

        // Verify tool ownership
        const { query: dbQuery } = require('../config/database');
        const toolCheck = await dbQuery(
            `SELECT user_id FROM instavibe_projects WHERE id = $1
             UNION
             SELECT user_id FROM pe2_projects WHERE id = $1`,
            [toolId]
        );

        if (toolCheck.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found'
            });
        }

        const toolOwnerId = toolCheck.rows[0].user_id;

        if (toolOwnerId !== req.user.id && req.user.role !== 'superadmin') {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to configure this tool'
            });
        }

        // Upsert usage limit
        const result = await dbQuery(
            `INSERT INTO tool_usage_limits (
                tool_id, module_type, limit_key, limit_name, limit_description,
                limit_type, period,
                free_limit, free_enabled,
                authenticated_limit, authenticated_enabled,
                pro_limit, pro_enabled,
                enterprise_limit, enterprise_enabled,
                enforce_limit, grace_percentage,
                limit_reached_message, upgrade_message
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
            ON CONFLICT (tool_id, limit_key)
            DO UPDATE SET
                limit_name = $4,
                limit_description = $5,
                limit_type = $6,
                period = $7,
                free_limit = $8,
                free_enabled = $9,
                authenticated_limit = $10,
                authenticated_enabled = $11,
                pro_limit = $12,
                pro_enabled = $13,
                enterprise_limit = $14,
                enterprise_enabled = $15,
                enforce_limit = $16,
                grace_percentage = $17,
                limit_reached_message = $18,
                upgrade_message = $19,
                updated_at = CURRENT_TIMESTAMP
            RETURNING *`,
            [
                toolId, module_type, limit_key, limit_name, limit_description,
                limit_type, period,
                free_limit, free_enabled,
                authenticated_limit, authenticated_enabled,
                pro_limit, pro_enabled,
                enterprise_limit, enterprise_enabled,
                enforce_limit, grace_percentage,
                limit_reached_message, upgrade_message
            ]
        );

        logger.info(`Usage limit configured: ${limit_key} for tool ${toolId} by user ${req.user.id}`);

        res.json({
            success: true,
            usage_limit: result.rows[0]
        });

    } catch (error) {
        logger.error('Configure usage limit error:', error);
        res.status(500).json({
            error: 'Failed to configure usage limit',
            message: error.message
        });
    }
});

/**
 * POST /api/freemium/admin/run-cleanup
 * Manually trigger database cleanup job
 * Requires superadmin role
 */
router.post('/admin/run-cleanup', authenticate, async (req, res) => {
    try {
        // Only super admins can manually trigger cleanup
        if (req.user.role !== 'superadmin') {
            return res.status(403).json({
                error: 'Access denied',
                message: 'Only super admins can trigger cleanup jobs'
            });
        }

        const { archive_mode = false } = req.body;

        logger.info(`Manual cleanup triggered by user ${req.user.id}`, { archive_mode });

        const stats = await freemiumCleanupService.runCleanup(archive_mode);

        res.json({
            success: true,
            message: 'Cleanup completed successfully',
            stats
        });

    } catch (error) {
        logger.error('Manual cleanup error:', error);
        res.status(500).json({
            error: 'Failed to run cleanup',
            message: error.message
        });
    }
});

/**
 * GET /api/freemium/admin/analytics
 * Get comprehensive freemium analytics for dashboard
 * Requires superadmin role
 */
router.get('/admin/analytics', authenticate, async (req, res) => {
    try {
        // Only super admins can view analytics
        if (req.user.role !== 'superadmin') {
            return res.status(403).json({
                error: 'Access denied',
                message: 'Only super admins can view system analytics'
            });
        }

        const { query: dbQuery } = require('../config/database');
        const { days = 30 } = req.query;

        // Validate and sanitize days parameter
        const validDays = Math.max(1, Math.min(365, parseInt(days) || 30));

        // Get overall stats
        const statsResult = await dbQuery(`
            SELECT
                COUNT(DISTINCT tool_id) as total_tools,
                COUNT(DISTINCT COALESCE(user_id, session_id)) as total_users,
                SUM(usage_count) as total_usage_events,
                COUNT(*) as total_records
            FROM tool_feature_usage
            WHERE period_start >= NOW() - make_interval(days => $1)
        `, [validDays]);

        // Get usage over time
        const usageOverTimeResult = await dbQuery(`
            SELECT
                DATE(period_start) as date,
                COUNT(*) as events,
                SUM(usage_count) as usage_count
            FROM tool_feature_usage
            WHERE period_start >= NOW() - make_interval(days => $1)
                AND period = 'daily'
            GROUP BY DATE(period_start)
            ORDER BY date DESC
            LIMIT 30
        `, [validDays]);

        // Get conversion funnel
        const conversionResult = await dbQuery(`
            SELECT
                event_type,
                COUNT(*) as count
            FROM tool_conversion_events
            WHERE created_at >= NOW() - make_interval(days => $1)
            GROUP BY event_type
        `, [validDays]);

        // Get top tools
        const topToolsResult = await dbQuery(`
            SELECT
                tfu.tool_id,
                COALESCE(ip.name, pe.name, 'Unknown Tool') as tool_name,
                COUNT(*) as usage_count
            FROM tool_feature_usage tfu
            LEFT JOIN instavibe_projects ip ON tfu.tool_id::text = ip.id::text
            LEFT JOIN pe2_projects pe ON tfu.tool_id::text = pe.id::text
            WHERE tfu.period_start >= NOW() - make_interval(days => $1)
            GROUP BY tfu.tool_id, ip.name, pe.name
            ORDER BY usage_count DESC
            LIMIT 10
        `, [validDays]);

        // Get cleanup logs
        const cleanupLogsResult = await dbQuery(`
            SELECT *
            FROM freemium_cleanup_logs
            ORDER BY started_at DESC
            LIMIT 10
        `);

        res.json({
            success: true,
            period_days: parseInt(days),
            stats: statsResult.rows[0],
            usage_over_time: usageOverTimeResult.rows.reverse(),
            conversion_funnel: conversionResult.rows,
            top_tools: topToolsResult.rows,
            cleanup_logs: cleanupLogsResult.rows
        });

    } catch (error) {
        logger.error('Analytics error:', error);
        res.status(500).json({
            error: 'Failed to get analytics',
            message: error.message
        });
    }
});

module.exports = router;
