/**
 * Freemium Service
 * Handles feature flags, usage limits, and conversion tracking for Flow 1 monetization
 *
 * @version 1.0.0
 * @date 2025-11-16
 */

const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const tierService = require('./tierService');

class FreemiumService {

    /**
     * Check if a user has access to a specific tool feature
     *
     * @param {UUID} toolId - The tool ID
     * @param {string} featureKey - Feature key (e.g., 'word_limit', 'advanced_mode')
     * @param {UUID} userId - User ID (null for anonymous)
     * @param {string} sessionId - Session ID for anonymous users
     * @returns {Promise<Object>} Access check result
     */
    async checkFeatureAccess(toolId, featureKey, userId = null, sessionId = null) {
        try {
            // Get user tier
            let userTier = 'free';
            if (userId) {
                const tierInfo = await tierService.getUserTierInfo(userId, 'instavibe');
                userTier = tierInfo.tier || 'free';

                // Map tier names to feature flag tier columns
                const tierMapping = {
                    'free': 'free',
                    'starter': 'authenticated',
                    'pro': 'pro',
                    'enterprise': 'enterprise',
                    'admin': 'enterprise'
                };
                userTier = tierMapping[userTier] || 'free';
            } else {
                userTier = 'free'; // Anonymous users are always free tier
            }

            // Get feature configuration
            const featureResult = await query(
                `SELECT * FROM tool_feature_flags
                 WHERE tool_id = $1 AND feature_key = $2 AND is_active = true`,
                [toolId, featureKey]
            );

            if (featureResult.rows.length === 0) {
                // No configuration = feature available to all
                return {
                    allowed: true,
                    feature_exists: false,
                    tier: userTier,
                    value: null
                };
            }

            const feature = featureResult.rows[0];

            // Check if feature is enabled for this tier
            const enabledField = `${userTier}_enabled`;
            const valueField = `${userTier}_value`;

            const isEnabled = feature[enabledField];
            const featureValue = feature[valueField];

            if (!isEnabled) {
                return {
                    allowed: false,
                    tier: userTier,
                    requires_upgrade: true,
                    requires_payment: feature.requires_payment,
                    upgrade_message: feature.upgrade_message,
                    upgrade_cta: feature.upgrade_cta,
                    feature_name: feature.feature_name
                };
            }

            return {
                allowed: true,
                tier: userTier,
                value: featureValue,
                feature_name: feature.feature_name
            };

        } catch (error) {
            logger.error('Error checking feature access:', error);
            // ⚠️ SECURITY FIX (Bug #5): Fail closed - deny access if check fails
            return {
                allowed: false,
                error: 'Service temporarily unavailable',
                message: 'Unable to verify feature access. Please try again.',
                technical_error: process.env.NODE_ENV === 'development' ? error.message : undefined
            };
        }
    }

    /**
     * Check if user has exceeded usage limit
     *
     * @param {UUID} toolId - The tool ID
     * @param {string} limitKey - Limit key (e.g., 'daily_uses', 'monthly_words')
     * @param {UUID} userId - User ID (null for anonymous)
     * @param {string} sessionId - Session ID for anonymous users
     * @param {number} requestedAmount - Amount being requested (default 1)
     * @returns {Promise<Object>} Usage check result
     */
    async checkUsageLimit(toolId, limitKey, userId = null, sessionId = null, requestedAmount = 1) {
        try {
            // Get user tier
            let userTier = 'free';
            if (userId) {
                const tierInfo = await tierService.getUserTierInfo(userId, 'instavibe');
                const tierMapping = {
                    'free': 'free',
                    'starter': 'authenticated',
                    'pro': 'pro',
                    'enterprise': 'enterprise',
                    'admin': 'enterprise'
                };
                userTier = tierMapping[tierInfo.tier] || 'free';
            }

            // Use PostgreSQL function to check limit
            const result = await query(
                `SELECT check_usage_limit($1, $2, $3, $4, $5, $6) as result`,
                [toolId, userId, sessionId, limitKey, userTier, requestedAmount]
            );

            const checkResult = result.rows[0].result;

            // Track conversion event if limit reached
            if (!checkResult.allowed && checkResult.reason === 'limit_exceeded') {
                await this.trackConversionEvent({
                    toolId,
                    userId,
                    sessionId,
                    eventType: 'limit_reached',
                    triggerFeature: null,
                    triggerLimitKey: limitKey,
                    currentTier: userTier,
                    targetTier: userTier === 'free' ? 'pro' : 'enterprise',
                    metadata: {
                        current_usage: checkResult.current_usage,
                        limit: checkResult.limit,
                        requested_amount: requestedAmount
                    }
                });
            }

            return checkResult;

        } catch (error) {
            logger.error('Error checking usage limit:', error);
            // ⚠️ SECURITY FIX (Bug #5): Fail closed - deny usage if check fails
            return {
                allowed: false,
                error: 'Service temporarily unavailable',
                message: 'Unable to verify usage limits. Please try again.',
                technical_error: process.env.NODE_ENV === 'development' ? error.message : undefined
            };
        }
    }

    /**
     * Track usage of a feature
     *
     * @param {Object} params - Usage tracking parameters
     * @returns {Promise<Object>} Tracking result
     */
    async trackUsage(params) {
        const {
            toolId,
            userId = null,
            sessionId = null,
            limitKey,
            usageCount = 1,
            usageValue = 1,
            metadata = {}
        } = params;

        try {
            // Get limit configuration to determine period
            const limitConfig = await query(
                `SELECT period FROM tool_usage_limits
                 WHERE tool_id = $1 AND limit_key = $2 AND is_active = true`,
                [toolId, limitKey]
            );

            if (limitConfig.rows.length === 0) {
                // No limit configured, skip tracking
                return { success: true, tracked: false };
            }

            const period = limitConfig.rows[0].period;

            // Calculate period start
            // ⚠️ TIMEZONE FIX (Bug #2): Use UTC for consistent period calculations
            let periodStart;
            switch (period) {
                case 'daily':
                    periodStart = new Date();
                    periodStart.setUTCHours(0, 0, 0, 0);  // Use UTC, not local time
                    break;
                case 'monthly':
                    periodStart = new Date();
                    periodStart.setUTCDate(1);
                    periodStart.setUTCHours(0, 0, 0, 0);  // Use UTC, not local time
                    break;
                case 'lifetime':
                    periodStart = new Date('1970-01-01T00:00:00Z');  // Explicit UTC
                    break;
                default:
                    periodStart = new Date();
            }

            // Insert usage record
            await query(
                `INSERT INTO tool_feature_usage (
                    tool_id, user_id, session_id, limit_key,
                    usage_count, usage_value, metadata,
                    period, period_start,
                    ip_address, user_agent, referer
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
                [
                    toolId,
                    userId,
                    sessionId,
                    limitKey,
                    usageCount,
                    usageValue,
                    JSON.stringify(metadata),
                    period,
                    periodStart,
                    metadata.ip_address || null,
                    metadata.user_agent || null,
                    metadata.referer || null
                ]
            );

            return { success: true, tracked: true };

        } catch (error) {
            logger.error('Error tracking usage:', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Track conversion event (limit hit, upgrade prompt, etc.)
     *
     * @param {Object} params - Conversion event parameters
     * @returns {Promise<Object>} Tracking result
     */
    async trackConversionEvent(params) {
        const {
            toolId,
            userId = null,
            sessionId = null,
            eventType, // 'limit_reached', 'upgrade_prompt_shown', 'upgrade_clicked', 'upgraded'
            triggerFeature = null,
            triggerLimitKey = null,
            currentTier,
            targetTier,
            metadata = {},
            ipAddress = null,
            userAgent = null,
            referer = null
        } = params;

        try {
            await query(
                `INSERT INTO tool_conversion_events (
                    tool_id, user_id, session_id,
                    event_type, trigger_feature, trigger_limit_key,
                    current_tier, target_tier,
                    prompt_shown, prompt_clicked, conversion_completed,
                    metadata, ip_address, user_agent, referer
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
                [
                    toolId,
                    userId,
                    sessionId,
                    eventType,
                    triggerFeature,
                    triggerLimitKey,
                    currentTier,
                    targetTier,
                    eventType === 'upgrade_prompt_shown',
                    eventType === 'upgrade_clicked',
                    eventType === 'upgraded',
                    JSON.stringify(metadata),
                    ipAddress,
                    userAgent,
                    referer
                ]
            );

            return { success: true };

        } catch (error) {
            logger.error('Error tracking conversion event:', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Get tool feature configuration for frontend
     *
     * @param {UUID} toolId - The tool ID
     * @param {UUID} userId - User ID (null for anonymous)
     * @returns {Promise<Object>} Feature configuration
     */
    async getToolFeatureConfig(toolId, userId = null) {
        try {
            // Get user tier
            let userTier = 'free';
            if (userId) {
                const tierInfo = await tierService.getUserTierInfo(userId, 'instavibe');
                const tierMapping = {
                    'free': 'free',
                    'starter': 'authenticated',
                    'pro': 'pro',
                    'enterprise': 'enterprise',
                    'admin': 'enterprise'
                };
                userTier = tierMapping[tierInfo.tier] || 'free';
            }

            // Get all feature flags for this tool
            const featuresResult = await query(
                `SELECT feature_key, feature_name, feature_description,
                        ${userTier}_enabled as enabled,
                        ${userTier}_value as value,
                        requires_payment, upgrade_message, upgrade_cta
                 FROM tool_feature_flags
                 WHERE tool_id = $1 AND is_active = true`,
                [toolId]
            );

            // Get all usage limits for this tool
            const limitsResult = await query(
                `SELECT limit_key, limit_name, limit_description,
                        limit_type, period,
                        ${userTier}_limit as limit,
                        ${userTier}_enabled as enabled,
                        limit_reached_message, upgrade_message
                 FROM tool_usage_limits
                 WHERE tool_id = $1 AND is_active = true`,
                [toolId]
            );

            // Get current usage for each limit
            const limits = await Promise.all(limitsResult.rows.map(async (limit) => {
                const currentUsage = await query(
                    `SELECT get_current_usage($1, $2, $3, $4, $5) as current_usage`,
                    [toolId, userId, null, limit.limit_key, limit.period]
                );

                return {
                    ...limit,
                    current_usage: parseFloat(currentUsage.rows[0].current_usage) || 0,
                    remaining: limit.limit === -1 ? -1 : Math.max(0, limit.limit - parseFloat(currentUsage.rows[0].current_usage))
                };
            }));

            return {
                success: true,
                tier: userTier,
                features: featuresResult.rows,
                limits: limits
            };

        } catch (error) {
            logger.error('Error getting tool feature config:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get conversion analytics for a tool
     *
     * @param {UUID} toolId - The tool ID
     * @param {number} days - Number of days to analyze
     * @returns {Promise<Object>} Conversion analytics
     */
    async getConversionAnalytics(toolId, days = 30) {
        try {
            const daysAgo = new Date();
            daysAgo.setDate(daysAgo.getDate() - days);

            // Get conversion funnel metrics
            const funnelResult = await query(
                `SELECT
                    COUNT(DISTINCT CASE WHEN event_type = 'limit_reached' THEN session_id END) as limit_hits,
                    COUNT(DISTINCT CASE WHEN event_type = 'upgrade_prompt_shown' THEN session_id END) as prompts_shown,
                    COUNT(DISTINCT CASE WHEN event_type = 'upgrade_clicked' THEN session_id END) as prompts_clicked,
                    COUNT(DISTINCT CASE WHEN event_type = 'upgraded' THEN user_id END) as conversions,
                    SUM(CASE WHEN event_type = 'upgraded' THEN conversion_value ELSE 0 END) as total_revenue
                 FROM tool_conversion_events
                 WHERE tool_id = $1 AND created_at >= $2`,
                [toolId, daysAgo]
            );

            // Get conversion rate by trigger
            const triggerResult = await query(
                `SELECT
                    trigger_limit_key,
                    COUNT(*) as limit_hits,
                    COUNT(DISTINCT CASE WHEN prompt_shown THEN session_id END) as prompts_shown,
                    COUNT(DISTINCT CASE WHEN prompt_clicked THEN session_id END) as prompts_clicked,
                    COUNT(DISTINCT CASE WHEN conversion_completed THEN user_id END) as conversions
                 FROM tool_conversion_events
                 WHERE tool_id = $1 AND created_at >= $2 AND trigger_limit_key IS NOT NULL
                 GROUP BY trigger_limit_key`,
                [toolId, daysAgo]
            );

            const funnel = funnelResult.rows[0];

            return {
                success: true,
                period_days: days,
                funnel: {
                    limit_hits: parseInt(funnel.limit_hits) || 0,
                    prompts_shown: parseInt(funnel.prompts_shown) || 0,
                    prompts_clicked: parseInt(funnel.prompts_clicked) || 0,
                    conversions: parseInt(funnel.conversions) || 0,
                    total_revenue: parseFloat(funnel.total_revenue) || 0,
                    prompt_show_rate: funnel.limit_hits > 0 ? (funnel.prompts_shown / funnel.limit_hits * 100).toFixed(2) : 0,
                    prompt_click_rate: funnel.prompts_shown > 0 ? (funnel.prompts_clicked / funnel.prompts_shown * 100).toFixed(2) : 0,
                    conversion_rate: funnel.prompts_clicked > 0 ? (funnel.conversions / funnel.prompts_clicked * 100).toFixed(2) : 0
                },
                by_trigger: triggerResult.rows.map(row => ({
                    trigger: row.trigger_limit_key,
                    limit_hits: parseInt(row.limit_hits),
                    prompts_shown: parseInt(row.prompts_shown),
                    prompts_clicked: parseInt(row.prompts_clicked),
                    conversions: parseInt(row.conversions),
                    conversion_rate: row.prompts_clicked > 0 ? (row.conversions / row.prompts_clicked * 100).toFixed(2) : 0
                }))
            };

        } catch (error) {
            logger.error('Error getting conversion analytics:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * ATOMIC check and track usage (prevents race conditions)
     * This is the RECOMMENDED method for production use
     *
     * ⚠️ BUG FIX (Bug #1): Uses database row-level locking to prevent race conditions
     *
     * @param {Object} params - Parameters
     * @returns {Promise<Object>} Result with allowed status and tracking info
     */
    async atomicCheckAndTrack(params) {
        const {
            toolId,
            userId = null,
            sessionId = null,
            limitKey,
            requestedAmount = 1,
            usageCount = 1,
            metadata = {}
        } = params;

        try {
            // Get user tier
            let userTier = 'free';
            if (userId) {
                const tierInfo = await tierService.getUserTierInfo(userId, 'instavibe');
                const tierMapping = {
                    'free': 'free',
                    'starter': 'authenticated',
                    'pro': 'pro',
                    'enterprise': 'enterprise',
                    'admin': 'enterprise'
                };
                userTier = tierMapping[tierInfo.tier] || 'free';
            }

            // Call atomic PostgreSQL function
            // This function uses SELECT FOR UPDATE to lock the limit row
            // preventing race conditions where multiple requests bypass limits
            const result = await query(
                `SELECT atomic_check_and_track_usage($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) as result`,
                [
                    toolId,
                    userId,
                    sessionId,
                    limitKey,
                    userTier,
                    requestedAmount,
                    usageCount,
                    JSON.stringify(metadata),
                    metadata.ip_address || null,
                    metadata.user_agent || null,
                    metadata.referer || null
                ]
            );

            const atomicResult = result.rows[0].result;

            // If limit was reached, track conversion event
            if (!atomicResult.allowed && atomicResult.reason === 'limit_exceeded') {
                await this.trackConversionEvent({
                    toolId,
                    userId,
                    sessionId,
                    eventType: 'limit_reached',
                    triggerFeature: null,
                    triggerLimitKey: limitKey,
                    currentTier: userTier,
                    targetTier: userTier === 'free' ? 'pro' : 'enterprise',
                    metadata: {
                        current_usage: atomicResult.current_usage,
                        limit: atomicResult.limit,
                        requested_amount: requestedAmount
                    }
                });
            }

            return {
                success: true,
                ...atomicResult
            };

        } catch (error) {
            logger.error('Error in atomic check and track:', error);
            // ⚠️ FAIL CLOSED: Deny on error
            return {
                success: false,
                allowed: false,
                tracked: false,
                error: 'Service temporarily unavailable',
                message: 'Unable to process request. Please try again.',
                technical_error: process.env.NODE_ENV === 'development' ? error.message : undefined
            };
        }
    }
}

module.exports = new FreemiumService();
