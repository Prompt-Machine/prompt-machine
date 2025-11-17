// AI Optimization Settings Routes
// Admin endpoints for managing global AI optimization configuration

const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const { authorize } = require('../middleware/auth');

/**
 * GET /api/ai-settings
 * Get all AI optimization settings
 * Access: Admin/Superadmin
 */
router.get('/', authorize('admin', 'superadmin'), async (req, res) => {
    try {
        const result = await query(`
            SELECT key, value, category, description, type
            FROM system_settings
            WHERE category = 'ai_optimization' OR key LIKE 'ai_%'
            ORDER BY key
        `);

        // Transform to object for easier use
        const settings = {};
        result.rows.forEach(row => {
            // Parse value based on type
            let value = row.value;
            if (row.type === 'boolean') {
                value = value === 'true' || value === '1';
            } else if (row.type === 'number' || row.type === 'integer') {
                value = parseInt(value);
            } else if (row.type === 'json') {
                try {
                    value = JSON.parse(value);
                } catch (e) {
                    // Keep as string if parse fails
                }
            }

            settings[row.key] = {
                value,
                description: row.description,
                type: row.type
            };
        });

        res.json({
            success: true,
            data: settings
        });

    } catch (error) {
        logger.error('Failed to get AI settings:', error);
        res.status(500).json({
            error: 'Retrieval failed',
            message: 'Failed to retrieve AI settings'
        });
    }
});

/**
 * GET /api/ai-settings/public
 * Get public AI optimization settings (non-sensitive)
 * Access: Public
 */
router.get('/public', async (req, res) => {
    try {
        const result = await query(`
            SELECT key, value
            FROM system_settings
            WHERE key IN ('ai_optimizer_enabled', 'ai_default_provider')
        `);

        const settings = {};
        result.rows.forEach(row => {
            settings[row.key] = row.key === 'ai_optimizer_enabled'
                ? (row.value === 'true' || row.value === '1')
                : row.value;
        });

        res.json({
            success: true,
            data: settings
        });

    } catch (error) {
        logger.error('Failed to get public AI settings:', error);
        res.status(500).json({
            error: 'Retrieval failed',
            message: 'Failed to retrieve settings'
        });
    }
});

/**
 * PUT /api/ai-settings
 * Update AI optimization settings
 * Access: Admin/Superadmin
 * Body: { key: value, ... }
 */
router.put('/', authorize('admin', 'superadmin'), async (req, res) => {
    try {
        const updates = req.body;

        // Validate keys
        const allowedKeys = [
            'ai_optimizer_enabled',
            'ai_default_provider',
            'ai_fallback_strategy',
            'ai_cache_enabled',
            'ai_cache_ttl'
        ];

        const invalidKeys = Object.keys(updates).filter(key => !allowedKeys.includes(key));
        if (invalidKeys.length > 0) {
            return res.status(400).json({
                error: 'Validation error',
                message: `Invalid settings keys: ${invalidKeys.join(', ')}`
            });
        }

        // Validate values
        if (updates.ai_optimizer_enabled !== undefined && typeof updates.ai_optimizer_enabled !== 'boolean') {
            return res.status(400).json({
                error: 'Validation error',
                message: 'ai_optimizer_enabled must be boolean'
            });
        }

        if (updates.ai_default_provider && !['anthropic', 'openai'].includes(updates.ai_default_provider)) {
            return res.status(400).json({
                error: 'Validation error',
                message: 'ai_default_provider must be "anthropic" or "openai"'
            });
        }

        if (updates.ai_fallback_strategy && !['auto', 'fail', 'none'].includes(updates.ai_fallback_strategy)) {
            return res.status(400).json({
                error: 'Validation error',
                message: 'ai_fallback_strategy must be "auto", "fail", or "none"'
            });
        }

        if (updates.ai_cache_enabled !== undefined && typeof updates.ai_cache_enabled !== 'boolean') {
            return res.status(400).json({
                error: 'Validation error',
                message: 'ai_cache_enabled must be boolean'
            });
        }

        if (updates.ai_cache_ttl !== undefined) {
            const ttl = parseInt(updates.ai_cache_ttl);
            if (isNaN(ttl) || ttl < 0 || ttl > 86400) {
                return res.status(400).json({
                    error: 'Validation error',
                    message: 'ai_cache_ttl must be a number between 0 and 86400'
                });
            }
        }

        // Update each setting
        const updated = [];
        for (const [key, value] of Object.entries(updates)) {
            // Convert value to string for storage
            const stringValue = typeof value === 'boolean' ? value.toString() : String(value);

            await query(`
                UPDATE system_settings
                SET value = $1, updated_at = NOW()
                WHERE key = $2
            `, [stringValue, key]);

            updated.push(key);

            logger.info(`AI setting updated: ${key} = ${stringValue}`, {
                userId: req.user.id,
                userEmail: req.user.email
            });
        }

        res.json({
            success: true,
            message: `Updated ${updated.length} setting(s)`,
            updated
        });

    } catch (error) {
        logger.error('Failed to update AI settings:', error);
        res.status(500).json({
            error: 'Update failed',
            message: 'Failed to update AI settings'
        });
    }
});

/**
 * POST /api/ai-settings/reset
 * Reset AI settings to defaults
 * Access: Superadmin only
 */
router.post('/reset', authorize('superadmin'), async (req, res) => {
    try {
        const defaults = {
            ai_optimizer_enabled: 'true',
            ai_default_provider: 'anthropic',
            ai_fallback_strategy: 'auto',
            ai_cache_enabled: 'true',
            ai_cache_ttl: '3600'
        };

        for (const [key, value] of Object.entries(defaults)) {
            await query(`
                UPDATE system_settings
                SET value = $1, updated_at = NOW()
                WHERE key = $2
            `, [value, key]);
        }

        logger.info('AI settings reset to defaults', {
            userId: req.user.id,
            userEmail: req.user.email
        });

        res.json({
            success: true,
            message: 'AI settings reset to defaults',
            defaults
        });

    } catch (error) {
        logger.error('Failed to reset AI settings:', error);
        res.status(500).json({
            error: 'Reset failed',
            message: 'Failed to reset AI settings'
        });
    }
});

/**
 * GET /api/ai-settings/stats
 * Get AI optimization statistics
 * Access: Admin/Superadmin
 */
router.get('/stats', authorize('admin', 'superadmin'), async (req, res) => {
    try {
        // Get stats from model_test_results if table exists
        let modelStats = null;
        try {
            const statsResult = await query(`
                SELECT
                    COUNT(DISTINCT tool_id) as tools_tested,
                    COUNT(DISTINCT model_name) as models_tested,
                    AVG(speed_avg_ms) as avg_speed,
                    AVG(cost_per_execution) as avg_cost,
                    COUNT(*) as total_tests
                FROM model_test_results
                WHERE tested_at > NOW() - INTERVAL '30 days'
            `);

            modelStats = statsResult.rows[0];
        } catch (dbError) {
            // Table may not exist yet
            logger.debug('model_test_results table not available');
        }

        // Get tools with custom optimization
        const toolsResult = await query(`
            SELECT COUNT(*) as count
            FROM projects
            WHERE settings::text LIKE '%ai_optimization%'
        `);

        const customOptimizedTools = parseInt(toolsResult.rows[0].count);

        res.json({
            success: true,
            data: {
                modelStats: modelStats || {
                    tools_tested: 0,
                    models_tested: 0,
                    avg_speed: 0,
                    avg_cost: 0,
                    total_tests: 0
                },
                customOptimizedTools,
                period: 'Last 30 days'
            }
        });

    } catch (error) {
        logger.error('Failed to get AI stats:', error);
        res.status(500).json({
            error: 'Retrieval failed',
            message: 'Failed to retrieve statistics'
        });
    }
});

module.exports = router;
