/**
 * AI Models API Routes
 * Dynamic model management and selection endpoints
 */

const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const modelSyncService = require('../services/modelSyncService');
const modelRouter = require('../services/modelRouter');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

/**
 * GET /api/ai-models/available
 * List all available models with metadata
 */
router.get('/available', async (req, res) => {
    try {
        const {
            provider,
            speedTier,
            maxCost,
            includeDeprecated = false,
            capabilities
        } = req.query;

        let sql = `
            SELECT
                model_name,
                provider,
                display_name,
                description,
                speed_tier,
                quality_score,
                cost_per_1k_input_tokens,
                cost_per_1k_output_tokens,
                (cost_per_1k_input_tokens + cost_per_1k_output_tokens) as total_cost_per_1k,
                context_window,
                supports_vision,
                supports_tools,
                capabilities,
                recommended_for,
                deprecated,
                is_default,
                last_verified,
                CASE
                    WHEN speed_tier = 'fast' THEN 5
                    WHEN speed_tier = 'balanced' THEN 4
                    WHEN speed_tier = 'best' THEN 3
                    ELSE 2
                END as speed_rating,
                CASE
                    WHEN last_verified > NOW() - INTERVAL '7 days' THEN 'fresh'
                    WHEN last_verified > NOW() - INTERVAL '30 days' THEN 'stale'
                    ELSE 'outdated'
                END as data_freshness
            FROM ai_model_configs
            WHERE is_active = true
        `;

        const params = [];
        let paramCount = 0;

        if (!includeDeprecated) {
            sql += ` AND deprecated = false`;
        }

        if (provider) {
            sql += ` AND provider = $${++paramCount}`;
            params.push(provider);
        }

        if (speedTier) {
            sql += ` AND speed_tier = $${++paramCount}`;
            params.push(speedTier);
        }

        if (maxCost) {
            sql += ` AND (cost_per_1k_input_tokens + cost_per_1k_output_tokens) <= $${++paramCount}`;
            params.push(parseFloat(maxCost));
        }

        if (capabilities) {
            const capList = capabilities.split(',');
            for (const cap of capList) {
                sql += ` AND capabilities->>'${cap}' = 'true'`;
            }
        }

        sql += ` ORDER BY quality_score DESC, total_cost_per_1k ASC`;

        const result = await query(sql, params);

        // Group models by speed tier for easy visualization
        const modelsByTier = {
            fast: [],
            balanced: [],
            best: []
        };

        result.rows.forEach(model => {
            if (modelsByTier[model.speed_tier]) {
                modelsByTier[model.speed_tier].push(model);
            }
        });

        res.json({
            success: true,
            models: result.rows,
            modelsByTier,
            total: result.rows.length,
            lastSync: result.rows[0]?.last_verified || null
        });

    } catch (error) {
        logger.error('Failed to get available models:', error);
        res.status(500).json({
            error: 'Failed to retrieve models',
            message: error.message
        });
    }
});

/**
 * POST /api/ai-models/sync
 * Sync latest models from provider APIs (admin only)
 */
router.post('/sync', authorize('admin', 'superadmin'), async (req, res) => {
    try {
        const { forceRefresh = false } = req.body;
        const startTime = Date.now();

        // Check if sync is needed
        if (!forceRefresh) {
            const freshness = await modelSyncService.checkModelFreshness();
            if (!freshness.needsSync) {
                return res.json({
                    success: true,
                    message: 'Models are already up to date',
                    freshness
                });
            }
        }

        // Perform sync
        const syncResult = await modelSyncService.syncModels({ forceRefresh });
        const duration = Date.now() - startTime;

        // Log sync operation
        await query(
            `INSERT INTO ai_model_sync_history
             (provider, models_synced, models_failed, sync_type, initiated_by, sync_duration_ms, metadata)
             VALUES ('all', $1, $2, $3, $4, $5, $6)`,
            [
                syncResult.synced.length,
                syncResult.failed.length,
                forceRefresh ? 'manual' : 'automatic',
                req.user.id,
                duration,
                JSON.stringify(syncResult)
            ]
        );

        // Create notification if new models were found
        if (syncResult.synced.length > 0) {
            await query(
                `INSERT INTO ai_model_notifications
                 (notification_type, message, severity)
                 VALUES ('sync_complete', $1, 'info')`,
                [`Successfully synced ${syncResult.synced.length} models`]
            );
        }

        res.json({
            success: true,
            message: `Synced ${syncResult.synced.length} models`,
            syncResult,
            duration
        });

    } catch (error) {
        logger.error('Model sync failed:', error);
        res.status(500).json({
            error: 'Failed to sync models',
            message: error.message
        });
    }
});

/**
 * GET /api/ai-models/recommendations
 * Get model recommendations based on use case
 */
router.get('/recommendations', async (req, res) => {
    try {
        const { useCase = 'balanced', projectId } = req.query;

        const recommendations = await modelSyncService.getRecommendations(useCase);

        // If project specified, get current preferences
        let projectPreferences = null;
        if (projectId) {
            const prefResult = await query(
                `SELECT * FROM tool_model_preferences WHERE project_id = $1`,
                [projectId]
            );
            projectPreferences = prefResult.rows[0] || null;
        }

        // Get user preferences
        const userPrefResult = await query(
            `SELECT * FROM user_model_preferences WHERE user_id = $1`,
            [req.user.id]
        );
        const userPreferences = userPrefResult.rows[0] || null;

        res.json({
            success: true,
            useCase,
            recommendations,
            projectPreferences,
            userPreferences,
            useCases: [
                { value: 'simple-tool', label: 'Simple Tool', description: 'Fast, cost-effective operations' },
                { value: 'complex-analysis', label: 'Complex Analysis', description: 'Deep reasoning and analysis' },
                { value: 'balanced', label: 'Balanced', description: 'Good mix of speed and quality' },
                { value: 'vision', label: 'Vision Tasks', description: 'Image understanding and analysis' },
                { value: 'high-volume', label: 'High Volume', description: 'Bulk operations, cost-sensitive' }
            ]
        });

    } catch (error) {
        logger.error('Failed to get recommendations:', error);
        res.status(500).json({
            error: 'Failed to get recommendations',
            message: error.message
        });
    }
});

/**
 * GET /api/ai-models/compare
 * Compare models side by side
 */
router.get('/compare', async (req, res) => {
    try {
        const { models } = req.query;

        if (!models) {
            return res.status(400).json({
                error: 'Missing models parameter',
                message: 'Provide comma-separated model IDs to compare'
            });
        }

        const modelIds = models.split(',');
        const comparison = await modelSyncService.compareModels(modelIds);

        // Cache comparison for quick access
        const cacheKey = modelIds.sort().join('-');
        await query(
            `INSERT INTO ai_model_comparisons (comparison_key, model_ids, comparison_data)
             VALUES ($1, $2, $3)
             ON CONFLICT (comparison_key) DO UPDATE
             SET comparison_data = EXCLUDED.comparison_data,
                 created_at = CURRENT_TIMESTAMP`,
            [cacheKey, modelIds, JSON.stringify(comparison)]
        );

        res.json({
            success: true,
            comparison
        });

    } catch (error) {
        logger.error('Failed to compare models:', error);
        res.status(500).json({
            error: 'Failed to compare models',
            message: error.message
        });
    }
});

/**
 * GET /api/ai-models/usage-stats
 * Get model usage statistics for the user
 */
router.get('/usage-stats', async (req, res) => {
    try {
        const { dateRange = 30, projectId } = req.query;

        let sql;
        let params;

        if (projectId) {
            // Project-specific stats
            sql = `
                SELECT
                    m.model_name,
                    m.display_name,
                    COALESCE(s.usage_count, 0) as usage_count,
                    COALESCE(s.total_input_tokens, 0) as total_input_tokens,
                    COALESCE(s.total_output_tokens, 0) as total_output_tokens,
                    COALESCE(s.total_cost_cents, 0) as total_cost_cents,
                    COALESCE(s.average_latency_ms, 0) as average_latency_ms,
                    s.last_used
                FROM ai_model_configs m
                LEFT JOIN tool_model_usage_stats s
                    ON m.model_name = s.model_name AND s.project_id = $1
                WHERE m.is_active = true
                ORDER BY s.usage_count DESC NULLS LAST
            `;
            params = [projectId];
        } else {
            // User-wide stats
            const stats = await modelRouter.getUsageStats(req.user.id, dateRange);
            return res.json({
                success: true,
                stats
            });
        }

        const result = await query(sql, params);

        res.json({
            success: true,
            usage: result.rows,
            projectId
        });

    } catch (error) {
        logger.error('Failed to get usage stats:', error);
        res.status(500).json({
            error: 'Failed to get usage statistics',
            message: error.message
        });
    }
});

/**
 * POST /api/ai-models/estimate-cost
 * Estimate cost for a specific request
 */
router.post('/estimate-cost', async (req, res) => {
    try {
        const {
            modelName,
            promptLength,
            expectedOutputLength = 500
        } = req.body;

        if (!promptLength) {
            return res.status(400).json({
                error: 'Missing required fields',
                message: 'promptLength is required'
            });
        }

        const estimate = await modelRouter.estimateCost(
            promptLength,
            expectedOutputLength,
            modelName
        );

        res.json({
            success: true,
            estimate
        });

    } catch (error) {
        logger.error('Failed to estimate cost:', error);
        res.status(500).json({
            error: 'Failed to estimate cost',
            message: error.message
        });
    }
});

/**
 * PUT /api/ai-models/preferences
 * Update user model preferences
 */
router.put('/preferences', async (req, res) => {
    try {
        const {
            preferredQualityTier,
            maxCostPerRequestCents,
            preferredProvider,
            autoSelectCheapest,
            autoSelectFastest
        } = req.body;

        await query(
            `INSERT INTO user_model_preferences
             (user_id, preferred_quality_tier, max_cost_per_request_cents,
              preferred_provider, auto_select_cheapest, auto_select_fastest)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (user_id) DO UPDATE SET
                preferred_quality_tier = EXCLUDED.preferred_quality_tier,
                max_cost_per_request_cents = EXCLUDED.max_cost_per_request_cents,
                preferred_provider = EXCLUDED.preferred_provider,
                auto_select_cheapest = EXCLUDED.auto_select_cheapest,
                auto_select_fastest = EXCLUDED.auto_select_fastest,
                updated_at = CURRENT_TIMESTAMP`,
            [
                req.user.id,
                preferredQualityTier || 'balanced',
                maxCostPerRequestCents,
                preferredProvider,
                autoSelectCheapest || false,
                autoSelectFastest || false
            ]
        );

        res.json({
            success: true,
            message: 'Preferences updated successfully'
        });

    } catch (error) {
        logger.error('Failed to update preferences:', error);
        res.status(500).json({
            error: 'Failed to update preferences',
            message: error.message
        });
    }
});

/**
 * GET /api/ai-models/freshness
 * Check if models need updating
 */
router.get('/freshness', async (req, res) => {
    try {
        const freshness = await modelSyncService.checkModelFreshness();

        // Check for admin notifications
        let notifications = [];
        if (req.user.role === 'admin' || req.user.role === 'superadmin') {
            const notifResult = await query(
                `SELECT * FROM ai_model_notifications
                 WHERE is_read = false
                 ORDER BY created_at DESC
                 LIMIT 10`
            );
            notifications = notifResult.rows;
        }

        res.json({
            success: true,
            freshness,
            notifications
        });

    } catch (error) {
        logger.error('Failed to check freshness:', error);
        res.status(500).json({
            error: 'Failed to check model freshness',
            message: error.message
        });
    }
});

/**
 * GET /api/ai-models/sync-history
 * Get model sync history (admin only)
 */
router.get('/sync-history', authorize('admin', 'superadmin'), async (req, res) => {
    try {
        const result = await query(
            `SELECT
                h.*,
                u.email as initiated_by_email
             FROM ai_model_sync_history h
             LEFT JOIN users u ON h.initiated_by = u.id
             ORDER BY h.sync_timestamp DESC
             LIMIT 50`
        );

        res.json({
            success: true,
            history: result.rows
        });

    } catch (error) {
        logger.error('Failed to get sync history:', error);
        res.status(500).json({
            error: 'Failed to get sync history',
            message: error.message
        });
    }
});

/**
 * POST /api/ai-models/mark-notification-read
 * Mark a notification as read (admin only)
 */
router.post('/mark-notification-read/:id', authorize('admin', 'superadmin'), async (req, res) => {
    try {
        const { id } = req.params;

        await query(
            `UPDATE ai_model_notifications
             SET is_read = true, read_at = CURRENT_TIMESTAMP, read_by = $1
             WHERE id = $2`,
            [req.user.id, id]
        );

        res.json({
            success: true,
            message: 'Notification marked as read'
        });

    } catch (error) {
        logger.error('Failed to mark notification:', error);
        res.status(500).json({
            error: 'Failed to mark notification',
            message: error.message
        });
    }
});

module.exports = router;