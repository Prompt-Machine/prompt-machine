// ==========================================
// Unified AI Settings API Routes
// Complete AI configuration management system
// ==========================================

const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const { authorize } = require('../middleware/auth');

// ==========================================
// ENCRYPTION UTILITIES
// ==========================================

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || crypto.scryptSync(
    process.env.JWT_SECRET || 'default-secret',
    'salt',
    32
);

/**
 * Encrypt API key using AES-256-GCM
 */
function encryptApiKey(apiKey) {
    if (!apiKey) return { encrypted: null, iv: null, tag: null };

    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);

    let encrypted = cipher.update(apiKey, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const tag = cipher.getAuthTag();

    return {
        encrypted,
        iv: iv.toString('hex'),
        tag: tag.toString('hex')
    };
}

/**
 * Decrypt API key
 */
function decryptApiKey(encrypted, iv, tag) {
    if (!encrypted || !iv || !tag) return null;

    try {
        const decipher = crypto.createDecipheriv(
            'aes-256-gcm',
            ENCRYPTION_KEY,
            Buffer.from(iv, 'hex')
        );

        decipher.setAuthTag(Buffer.from(tag, 'hex'));

        let decrypted = decipher.update(encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');

        return decrypted;
    } catch (error) {
        logger.error('Failed to decrypt API key:', error);
        return null;
    }
}

/**
 * Mask API key for display
 */
function maskApiKey(apiKey) {
    if (!apiKey || apiKey.length < 8) return '***hidden***';
    return `${apiKey.substring(0, 6)}...${apiKey.substring(apiKey.length - 4)}`;
}

// ==========================================
// HELPER FUNCTIONS
// ==========================================

/**
 * Check if user is super admin
 */
async function isSuperAdmin(userId) {
    const result = await query(`
        SELECT EXISTS (
            SELECT 1 FROM users u
            JOIN user_roles ur ON u.id = ur.user_id
            JOIN roles r ON ur.role_id = r.id
            WHERE u.id = $1 AND r.name = 'super_admin'
        ) as is_super_admin
    `, [userId]);

    return result.rows[0].is_super_admin;
}

/**
 * Log settings change to audit table
 */
async function logAudit(tableName, recordId, action, userId, oldValues, newValues) {
    try {
        await query(`
            INSERT INTO ai_settings_audit (
                table_name, record_id, action, user_id,
                old_values, new_values, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
        `, [tableName, recordId, action, userId, oldValues, newValues]);
    } catch (error) {
        logger.error('Failed to log audit:', error);
    }
}

// ==========================================
// MIDDLEWARE
// ==========================================

/**
 * Super admin only middleware
 */
async function superAdminOnly(req, res, next) {
    try {
        if (!req.user) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        const isSuper = await isSuperAdmin(req.user.id);
        if (!isSuper) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'Super admin privileges required'
            });
        }

        next();
    } catch (error) {
        logger.error('Super admin check failed:', error);
        res.status(500).json({ error: 'Authorization check failed' });
    }
}

// ==========================================
// PROVIDER ROUTES
// ==========================================

/**
 * GET /api/ai-settings/providers
 * List all AI providers
 */
router.get('/providers', superAdminOnly, async (req, res) => {
    try {
        const result = await query(`
            SELECT
                id, provider_name, display_name, base_url,
                is_enabled, is_primary, priority_order,
                rate_limit_requests, rate_limit_tokens,
                settings, verification_status, last_verified,
                last_error, created_at, updated_at,
                CASE
                    WHEN api_key_encrypted IS NOT NULL THEN true
                    ELSE false
                END as has_api_key
            FROM ai_providers
            ORDER BY priority_order, provider_name
        `);

        // Add masked API keys for display
        const providers = result.rows.map(provider => ({
            ...provider,
            api_key_masked: provider.has_api_key ? '••••••••' : null
        }));

        res.json({
            success: true,
            data: providers
        });

    } catch (error) {
        logger.error('Failed to get providers:', error);
        res.status(500).json({
            error: 'Retrieval failed',
            message: 'Failed to retrieve AI providers'
        });
    }
});

/**
 * PUT /api/ai-settings/providers/:id
 * Update provider configuration
 */
router.put('/providers/:id', superAdminOnly, async (req, res) => {
    const { id } = req.params;
    const updates = req.body;

    try {
        // Get current provider for audit
        const currentResult = await query(
            'SELECT * FROM ai_providers WHERE id = $1',
            [id]
        );

        if (currentResult.rows.length === 0) {
            return res.status(404).json({ error: 'Provider not found' });
        }

        const current = currentResult.rows[0];
        const updateFields = [];
        const updateValues = [];
        let paramIndex = 1;

        // Handle API key encryption if provided
        if (updates.api_key) {
            const { encrypted, iv, tag } = encryptApiKey(updates.api_key);
            updateFields.push(`api_key_encrypted = $${paramIndex++}`);
            updateFields.push(`api_key_iv = $${paramIndex++}`);
            updateFields.push(`api_key_tag = $${paramIndex++}`);
            updateValues.push(encrypted, iv, tag);
            delete updates.api_key; // Don't store plain text
        }

        // Handle other fields
        const allowedFields = [
            'display_name', 'base_url', 'is_enabled', 'is_primary',
            'priority_order', 'rate_limit_requests', 'rate_limit_tokens',
            'settings'
        ];

        for (const field of allowedFields) {
            if (updates.hasOwnProperty(field)) {
                updateFields.push(`${field} = $${paramIndex++}`);
                updateValues.push(updates[field]);
            }
        }

        // Add updated_by and updated_at
        updateFields.push(`updated_by = $${paramIndex++}`);
        updateFields.push(`updated_at = NOW()`);
        updateValues.push(req.user.id);

        // Add ID for WHERE clause
        updateValues.push(id);

        // Execute update
        await query(`
            UPDATE ai_providers
            SET ${updateFields.join(', ')}
            WHERE id = $${paramIndex}
        `, updateValues);

        // Log audit
        await logAudit(
            'ai_providers',
            id,
            'UPDATE',
            req.user.id,
            current,
            updates
        );

        // Verify API key if provided
        if (updates.api_key) {
            // TODO: Implement API key verification
        }

        res.json({
            success: true,
            message: 'Provider updated successfully'
        });

    } catch (error) {
        logger.error('Failed to update provider:', error);
        res.status(500).json({
            error: 'Update failed',
            message: 'Failed to update provider'
        });
    }
});

/**
 * POST /api/ai-settings/providers/:id/verify
 * Verify provider API key
 */
router.post('/providers/:id/verify', superAdminOnly, async (req, res) => {
    const { id } = req.params;

    try {
        const result = await query(`
            SELECT provider_name, api_key_encrypted, api_key_iv, api_key_tag
            FROM ai_providers
            WHERE id = $1
        `, [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Provider not found' });
        }

        const provider = result.rows[0];
        const apiKey = decryptApiKey(
            provider.api_key_encrypted,
            provider.api_key_iv,
            provider.api_key_tag
        );

        if (!apiKey) {
            return res.status(400).json({ error: 'No API key configured' });
        }

        // Verify based on provider type
        let isValid = false;
        let error = null;

        try {
            if (provider.provider_name === 'anthropic') {
                // Test Anthropic API
                const response = await fetch('https://api.anthropic.com/v1/messages', {
                    method: 'POST',
                    headers: {
                        'x-api-key': apiKey,
                        'anthropic-version': '2023-06-01',
                        'content-type': 'application/json'
                    },
                    body: JSON.stringify({
                        model: 'claude-3-haiku-20240307',
                        messages: [{ role: 'user', content: 'test' }],
                        max_tokens: 1
                    })
                });

                isValid = response.status !== 401;
                if (!isValid) error = 'Invalid API key';

            } else if (provider.provider_name === 'openai') {
                // Test OpenAI API
                const response = await fetch('https://api.openai.com/v1/models', {
                    headers: {
                        'Authorization': `Bearer ${apiKey}`
                    }
                });

                isValid = response.status === 200;
                if (!isValid) error = 'Invalid API key';
            }

        } catch (verifyError) {
            error = verifyError.message;
        }

        // Update verification status
        await query(`
            UPDATE ai_providers
            SET
                verification_status = $1,
                last_verified = NOW(),
                last_error = $2
            WHERE id = $3
        `, [isValid ? 'verified' : 'failed', error, id]);

        res.json({
            success: isValid,
            message: isValid ? 'API key verified successfully' : 'Verification failed',
            error: error
        });

    } catch (error) {
        logger.error('Failed to verify provider:', error);
        res.status(500).json({
            error: 'Verification failed',
            message: 'Failed to verify provider'
        });
    }
});

// ==========================================
// GLOBAL SETTINGS ROUTES
// ==========================================

/**
 * GET /api/ai-settings/global
 * Get all global AI settings
 */
router.get('/global', superAdminOnly, async (req, res) => {
    try {
        const result = await query(`
            SELECT
                id, setting_key, setting_value, setting_type,
                category, description, is_editable,
                requires_restart, validation_rules
            FROM ai_global_settings
            ORDER BY category, setting_key
        `);

        // Group by category
        const settings = {};
        result.rows.forEach(row => {
            if (!settings[row.category]) {
                settings[row.category] = {};
            }

            // Parse value based on type
            let value = row.setting_value;
            if (row.setting_type === 'boolean') {
                value = value === 'true';
            } else if (row.setting_type === 'number') {
                value = parseFloat(value);
            } else if (row.setting_type === 'json') {
                try {
                    value = JSON.parse(value);
                } catch (e) {
                    // Keep as string if parse fails
                }
            }

            settings[row.category][row.setting_key] = {
                id: row.id,
                value,
                type: row.setting_type,
                description: row.description,
                is_editable: row.is_editable,
                requires_restart: row.requires_restart,
                validation_rules: row.validation_rules
            };
        });

        res.json({
            success: true,
            data: settings
        });

    } catch (error) {
        logger.error('Failed to get global settings:', error);
        res.status(500).json({
            error: 'Retrieval failed',
            message: 'Failed to retrieve global settings'
        });
    }
});

/**
 * PUT /api/ai-settings/global
 * Update global settings
 */
router.put('/global', superAdminOnly, async (req, res) => {
    const updates = req.body;

    try {
        const updated = [];

        for (const [key, value] of Object.entries(updates)) {
            // Get current setting for validation
            const currentResult = await query(
                'SELECT * FROM ai_global_settings WHERE setting_key = $1',
                [key]
            );

            if (currentResult.rows.length === 0) {
                continue; // Skip unknown settings
            }

            const current = currentResult.rows[0];

            // Check if editable
            if (!current.is_editable) {
                continue; // Skip non-editable settings
            }

            // Validate based on type and rules
            // TODO: Implement validation based on validation_rules

            // Convert value to string for storage
            const stringValue = typeof value === 'object'
                ? JSON.stringify(value)
                : String(value);

            // Update setting
            await query(`
                UPDATE ai_global_settings
                SET
                    setting_value = $1,
                    updated_at = NOW(),
                    updated_by = $2
                WHERE setting_key = $3
            `, [stringValue, req.user.id, key]);

            updated.push(key);

            // Log audit
            await logAudit(
                'ai_global_settings',
                current.id,
                'UPDATE',
                req.user.id,
                { value: current.setting_value },
                { value: stringValue }
            );
        }

        res.json({
            success: true,
            message: `Updated ${updated.length} setting(s)`,
            updated
        });

    } catch (error) {
        logger.error('Failed to update global settings:', error);
        res.status(500).json({
            error: 'Update failed',
            message: 'Failed to update global settings'
        });
    }
});

// ==========================================
// MODULE SETTINGS ROUTES
// ==========================================

/**
 * GET /api/ai-settings/modules
 * Get all module settings
 */
router.get('/modules', superAdminOnly, async (req, res) => {
    try {
        const result = await query(`
            SELECT
                ms.*,
                p.provider_name,
                p.display_name as provider_display_name
            FROM ai_module_settings ms
            LEFT JOIN ai_providers p ON ms.preferred_provider_id = p.id
            ORDER BY ms.module_name
        `);

        res.json({
            success: true,
            data: result.rows
        });

    } catch (error) {
        logger.error('Failed to get module settings:', error);
        res.status(500).json({
            error: 'Retrieval failed',
            message: 'Failed to retrieve module settings'
        });
    }
});

/**
 * PUT /api/ai-settings/modules/:module
 * Update module-specific settings
 */
router.put('/modules/:module', superAdminOnly, async (req, res) => {
    const { module } = req.params;
    const updates = req.body;

    try {
        // Get current settings for audit
        const currentResult = await query(
            'SELECT * FROM ai_module_settings WHERE module_name = $1',
            [module]
        );

        if (currentResult.rows.length === 0) {
            return res.status(404).json({ error: 'Module not found' });
        }

        const current = currentResult.rows[0];
        const updateFields = [];
        const updateValues = [];
        let paramIndex = 1;

        // Allowed fields
        const allowedFields = [
            'use_global_settings', 'preferred_provider_id',
            'preferred_model', 'preferred_tier', 'optimize_for',
            'max_tokens_override', 'temperature_override',
            'custom_settings', 'is_enabled'
        ];

        for (const field of allowedFields) {
            if (updates.hasOwnProperty(field)) {
                updateFields.push(`${field} = $${paramIndex++}`);
                updateValues.push(updates[field]);
            }
        }

        // Add updated_by and updated_at
        updateFields.push(`updated_by = $${paramIndex++}`);
        updateFields.push(`updated_at = NOW()`);
        updateValues.push(req.user.id);

        // Add module name for WHERE clause
        updateValues.push(module);

        // Execute update
        await query(`
            UPDATE ai_module_settings
            SET ${updateFields.join(', ')}
            WHERE module_name = $${paramIndex}
        `, updateValues);

        // Log audit
        await logAudit(
            'ai_module_settings',
            current.id,
            'UPDATE',
            req.user.id,
            current,
            updates
        );

        res.json({
            success: true,
            message: 'Module settings updated successfully'
        });

    } catch (error) {
        logger.error('Failed to update module settings:', error);
        res.status(500).json({
            error: 'Update failed',
            message: 'Failed to update module settings'
        });
    }
});

// ==========================================
// MODELS ROUTES
// ==========================================

/**
 * GET /api/ai-settings/models
 * Get all available models
 */
router.get('/models', superAdminOnly, async (req, res) => {
    try {
        const result = await query(`
            SELECT
                m.*,
                p.provider_name,
                p.display_name as provider_display_name
            FROM ai_models m
            JOIN ai_providers p ON m.provider_id = p.id
            WHERE m.is_available = true AND m.is_deprecated = false
            ORDER BY p.priority_order, m.model_tier, m.model_name
        `);

        res.json({
            success: true,
            data: result.rows
        });

    } catch (error) {
        logger.error('Failed to get models:', error);
        res.status(500).json({
            error: 'Retrieval failed',
            message: 'Failed to retrieve models'
        });
    }
});

// ==========================================
// USAGE & ANALYTICS ROUTES
// ==========================================

/**
 * GET /api/ai-settings/usage
 * Get AI usage statistics
 */
router.get('/usage', superAdminOnly, async (req, res) => {
    const { period = '7d', module, provider } = req.query;

    try {
        // Parse period
        const periodMap = {
            '24h': '1 day',
            '7d': '7 days',
            '30d': '30 days',
            '90d': '90 days'
        };
        const interval = periodMap[period] || '7 days';

        // Build WHERE clause
        const conditions = [`created_at > NOW() - INTERVAL '${interval}'`];
        const params = [];

        if (module) {
            params.push(module);
            conditions.push(`module_name = $${params.length}`);
        }

        if (provider) {
            params.push(provider);
            conditions.push(`provider_id = $${params.length}`);
        }

        const whereClause = conditions.length > 0
            ? 'WHERE ' + conditions.join(' AND ')
            : '';

        // Get usage stats
        const result = await query(`
            SELECT
                DATE(created_at) as date,
                COUNT(*) as request_count,
                SUM(tokens_total) as total_tokens,
                SUM(cost_total) as total_cost,
                AVG(latency_ms) as avg_latency,
                SUM(CASE WHEN was_successful THEN 1 ELSE 0 END)::FLOAT / COUNT(*) as success_rate,
                SUM(CASE WHEN was_cached THEN 1 ELSE 0 END)::FLOAT / COUNT(*) as cache_hit_rate
            FROM ai_usage_tracking
            ${whereClause}
            GROUP BY DATE(created_at)
            ORDER BY date DESC
        `, params);

        // Get totals
        const totalsResult = await query(`
            SELECT
                COUNT(*) as total_requests,
                SUM(tokens_total) as total_tokens,
                SUM(cost_total) as total_cost,
                COUNT(DISTINCT user_id) as unique_users,
                COUNT(DISTINCT module_name) as modules_used
            FROM ai_usage_tracking
            ${whereClause}
        `, params);

        res.json({
            success: true,
            data: {
                daily: result.rows,
                totals: totalsResult.rows[0],
                period: period
            }
        });

    } catch (error) {
        logger.error('Failed to get usage stats:', error);
        res.status(500).json({
            error: 'Retrieval failed',
            message: 'Failed to retrieve usage statistics'
        });
    }
});

/**
 * GET /api/ai-settings/cost-analysis
 * Get cost analysis and optimization opportunities
 */
router.get('/cost-analysis', superAdminOnly, async (req, res) => {
    try {
        // Get cost by module
        const moduleResult = await query(`
            SELECT
                module_name,
                COUNT(*) as requests,
                SUM(cost_total) as total_cost,
                AVG(cost_total) as avg_cost,
                SUM(tokens_total) as total_tokens
            FROM ai_usage_tracking
            WHERE created_at > NOW() - INTERVAL '30 days'
            GROUP BY module_name
            ORDER BY total_cost DESC
        `);

        // Get cost by provider
        const providerResult = await query(`
            SELECT
                p.provider_name,
                p.display_name,
                COUNT(*) as requests,
                SUM(ut.cost_total) as total_cost,
                AVG(ut.cost_total) as avg_cost
            FROM ai_usage_tracking ut
            JOIN ai_providers p ON ut.provider_id = p.id
            WHERE ut.created_at > NOW() - INTERVAL '30 days'
            GROUP BY p.provider_name, p.display_name
            ORDER BY total_cost DESC
        `);

        // Get optimization opportunities
        const opportunitiesResult = await query(`
            SELECT
                ms.module_name,
                ms.display_name,
                ms.optimize_for,
                ms.preferred_tier,
                COUNT(ut.id) as requests,
                AVG(ut.cost_total) as avg_cost,
                AVG(ut.latency_ms) as avg_latency
            FROM ai_module_settings ms
            LEFT JOIN ai_usage_tracking ut ON ms.module_name = ut.module_name
                AND ut.created_at > NOW() - INTERVAL '30 days'
            GROUP BY ms.module_name, ms.display_name, ms.optimize_for, ms.preferred_tier
            HAVING COUNT(ut.id) > 10
            ORDER BY avg_cost DESC
        `);

        res.json({
            success: true,
            data: {
                byModule: moduleResult.rows,
                byProvider: providerResult.rows,
                opportunities: opportunitiesResult.rows,
                period: 'Last 30 days'
            }
        });

    } catch (error) {
        logger.error('Failed to get cost analysis:', error);
        res.status(500).json({
            error: 'Analysis failed',
            message: 'Failed to generate cost analysis'
        });
    }
});

// ==========================================
// AUDIT ROUTES
// ==========================================

/**
 * GET /api/ai-settings/audit
 * Get audit logs for AI settings changes
 */
router.get('/audit', superAdminOnly, async (req, res) => {
    const { limit = 100, offset = 0 } = req.query;

    try {
        const result = await query(`
            SELECT
                a.*,
                u.email as user_email,
                u.name as user_name
            FROM ai_settings_audit a
            LEFT JOIN users u ON a.user_id = u.id
            ORDER BY a.created_at DESC
            LIMIT $1 OFFSET $2
        `, [limit, offset]);

        const countResult = await query(
            'SELECT COUNT(*) as total FROM ai_settings_audit'
        );

        res.json({
            success: true,
            data: result.rows,
            total: parseInt(countResult.rows[0].total),
            limit: parseInt(limit),
            offset: parseInt(offset)
        });

    } catch (error) {
        logger.error('Failed to get audit logs:', error);
        res.status(500).json({
            error: 'Retrieval failed',
            message: 'Failed to retrieve audit logs'
        });
    }
});

// ==========================================
// MIGRATION ROUTES
// ==========================================

/**
 * POST /api/ai-settings/migrate
 * Migrate settings from .env to database
 */
router.post('/migrate', superAdminOnly, async (req, res) => {
    try {
        const migrated = [];

        // Migrate Anthropic API key if exists
        if (process.env.ANTHROPIC_API_KEY) {
            const { encrypted, iv, tag } = encryptApiKey(process.env.ANTHROPIC_API_KEY);

            await query(`
                UPDATE ai_providers
                SET
                    api_key_encrypted = $1,
                    api_key_iv = $2,
                    api_key_tag = $3,
                    verification_status = 'pending',
                    updated_at = NOW(),
                    updated_by = $4
                WHERE provider_name = 'anthropic'
            `, [encrypted, iv, tag, req.user.id]);

            migrated.push('Anthropic API key');
        }

        // Migrate OpenAI API key if exists
        if (process.env.OPENAI_API_KEY) {
            const { encrypted, iv, tag } = encryptApiKey(process.env.OPENAI_API_KEY);

            await query(`
                UPDATE ai_providers
                SET
                    api_key_encrypted = $1,
                    api_key_iv = $2,
                    api_key_tag = $3,
                    verification_status = 'pending',
                    updated_at = NOW(),
                    updated_by = $4
                WHERE provider_name = 'openai'
            `, [encrypted, iv, tag, req.user.id]);

            migrated.push('OpenAI API key');
        }

        // Migrate model settings
        if (process.env.ANTHROPIC_MODEL) {
            await query(`
                UPDATE ai_providers
                SET
                    settings = jsonb_set(
                        COALESCE(settings, '{}'),
                        '{default_model}',
                        $1::jsonb
                    ),
                    updated_at = NOW()
                WHERE provider_name = 'anthropic'
            `, [JSON.stringify(process.env.ANTHROPIC_MODEL)]);

            migrated.push('Anthropic default model');
        }

        if (process.env.OPENAI_MODEL) {
            await query(`
                UPDATE ai_providers
                SET
                    settings = jsonb_set(
                        COALESCE(settings, '{}'),
                        '{default_model}',
                        $1::jsonb
                    ),
                    updated_at = NOW()
                WHERE provider_name = 'openai'
            `, [JSON.stringify(process.env.OPENAI_MODEL)]);

            migrated.push('OpenAI default model');
        }

        res.json({
            success: true,
            message: `Migrated ${migrated.length} settings from .env`,
            migrated
        });

    } catch (error) {
        logger.error('Failed to migrate settings:', error);
        res.status(500).json({
            error: 'Migration failed',
            message: 'Failed to migrate settings from .env'
        });
    }
});

module.exports = router;