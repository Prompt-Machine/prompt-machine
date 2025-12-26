const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { logger } = require('../utils/logger');

// ============================================================================
// ADVERTISING PROVIDERS ROUTES
// ============================================================================

// GET /api/advertising/providers - List all active advertising providers
router.get('/providers', authenticate, async (req, res) => {
    try {
        const { category } = req.query; // 'advertising' or 'affiliate'

        let sql = `
            SELECT id, name, slug, display_name, description, category,
                   logo_url, documentation_url, config_schema,
                   supported_placements, is_active, requires_approval
            FROM advertising_providers
            WHERE is_active = true
        `;
        const params = [];

        if (category) {
            sql += ' AND category = $1';
            params.push(category);
        }

        sql += ' ORDER BY display_name ASC';

        const result = await query(sql, params);

        res.json({
            success: true,
            data: {
                providers: result.rows,
                count: result.rows.length
            }
        });
    } catch (error) {
        logger.error('Get advertising providers error:', error);
        res.status(500).json({
            error: 'Failed to fetch providers',
            message: error.message
        });
    }
});

// GET /api/advertising/providers/:slug - Get specific provider details
router.get('/providers/:slug', authenticate, async (req, res) => {
    try {
        const { slug } = req.params;

        const result = await query(
            `SELECT * FROM advertising_providers WHERE slug = $1 AND is_active = true`,
            [slug]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Provider not found',
                message: 'The requested advertising provider does not exist'
            });
        }

        res.json({
            success: true,
            data: { provider: result.rows[0] }
        });
    } catch (error) {
        logger.error('Get provider details error:', error);
        res.status(500).json({
            error: 'Failed to fetch provider',
            message: error.message
        });
    }
});

// ============================================================================
// TOOL ADVERTISING CONFIGURATION ROUTES
// ============================================================================

// GET /api/advertising/tool/:toolId - Get advertising configuration for a tool
router.get('/tool/:toolId', authenticate, async (req, res) => {
    try {
        const { toolId } = req.params;
        const userId = req.user.id;

        // Verify tool ownership or admin
        const toolCheck = await query(
            'SELECT id FROM projects WHERE id = $1 AND (user_id = $2 OR $3 = true)',
            [toolId, userId, req.user.role === 'superadmin' || req.user.role === 'admin']
        );

        if (toolCheck.rows.length === 0) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to access this tool'
            });
        }

        // Get advertising configuration
        const result = await query(
            `SELECT ta.*,
                    ap.display_name as provider_name,
                    ap.category as provider_category,
                    ap.logo_url as provider_logo
             FROM tool_advertising ta
             LEFT JOIN advertising_providers ap ON ta.provider_id = ap.id
             WHERE ta.tool_id = $1`,
            [toolId]
        );

        if (result.rows.length === 0) {
            return res.json({
                success: true,
                data: {
                    advertising: null,
                    enabled: false
                }
            });
        }

        res.json({
            success: true,
            data: {
                advertising: result.rows[0],
                enabled: result.rows[0].enabled
            }
        });
    } catch (error) {
        logger.error('Get tool advertising error:', error);
        res.status(500).json({
            error: 'Failed to fetch advertising configuration',
            message: error.message
        });
    }
});

// POST /api/advertising/tool/:toolId - Configure advertising for a tool
router.post('/tool/:toolId', authenticate, async (req, res) => {
    try {
        const { toolId } = req.params;
        const userId = req.user.id;
        const {
            provider_slug,
            provider_config,
            placements,
            enabled,
            custom_header_code,
            custom_body_code,
            use_custom_code,
            revenue_share_enabled,
            platform_revenue_percentage
        } = req.body;

        // Verify tool ownership or admin
        const toolCheck = await query(
            'SELECT id FROM projects WHERE id = $1 AND (user_id = $2 OR $3 = true)',
            [toolId, userId, req.user.role === 'superadmin' || req.user.role === 'admin']
        );

        if (toolCheck.rows.length === 0) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to configure this tool'
            });
        }

        // Get provider ID
        let providerId = null;
        if (provider_slug) {
            const providerResult = await query(
                'SELECT id FROM advertising_providers WHERE slug = $1 AND is_active = true',
                [provider_slug]
            );

            if (providerResult.rows.length === 0) {
                return res.status(400).json({
                    error: 'Invalid provider',
                    message: 'The selected advertising provider does not exist'
                });
            }

            providerId = providerResult.rows[0].id;
        }

        // Check if configuration exists
        const existingConfig = await query(
            'SELECT id FROM tool_advertising WHERE tool_id = $1',
            [toolId]
        );

        let result;
        if (existingConfig.rows.length > 0) {
            // Update existing configuration
            result = await query(
                `UPDATE tool_advertising SET
                    provider_id = $1,
                    provider_slug = $2,
                    provider_config = $3,
                    placements = $4,
                    enabled = $5,
                    custom_header_code = $6,
                    custom_body_code = $7,
                    use_custom_code = $8,
                    revenue_share_enabled = $9,
                    platform_revenue_percentage = $10,
                    updated_at = CURRENT_TIMESTAMP
                 WHERE tool_id = $11
                 RETURNING *`,
                [providerId, provider_slug, JSON.stringify(provider_config || {}),
                 JSON.stringify(placements || {}), enabled || false,
                 custom_header_code, custom_body_code, use_custom_code || false,
                 revenue_share_enabled || false, platform_revenue_percentage || 0,
                 toolId]
            );
        } else {
            // Create new configuration
            result = await query(
                `INSERT INTO tool_advertising (
                    tool_id, user_id, provider_id, provider_slug,
                    provider_config, placements, enabled,
                    custom_header_code, custom_body_code, use_custom_code,
                    revenue_share_enabled, platform_revenue_percentage
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
                 RETURNING *`,
                [toolId, userId, providerId, provider_slug,
                 JSON.stringify(provider_config || {}), JSON.stringify(placements || {}),
                 enabled || false, custom_header_code, custom_body_code,
                 use_custom_code || false, revenue_share_enabled || false,
                 platform_revenue_percentage || 0]
            );
        }

        logger.info(`Advertising configured for tool ${toolId} by user ${userId}`);

        // CRITICAL: Check if tool is deployed and trigger re-deployment to apply advertising
        const deploymentCheck = await query(
            'SELECT id, subdomain, status FROM deployments WHERE project_id = $1 AND status = $2',
            [toolId, 'active']
        );

        let redeploymentTriggered = false;
        if (deploymentCheck.rows.length > 0) {
            const deployment = deploymentCheck.rows[0];
            logger.info(`Tool ${toolId} is deployed. Triggering re-deployment to apply advertising changes.`);

            // Get project details for re-deployment
            const projectResult = await query('SELECT * FROM projects WHERE id = $1', [toolId]);
            if (projectResult.rows.length > 0) {
                const project = projectResult.rows[0];

                // Import deployTool service
                const { deployTool } = require('../services/deploymentService');

                // Trigger async re-deployment
                deployTool(deployment.id, project, deployment.subdomain)
                    .then(() => {
                        logger.info(`Successfully re-deployed tool ${toolId} with new advertising settings`);
                    })
                    .catch(error => {
                        logger.error(`Failed to re-deploy tool ${toolId}:`, error);
                    });

                redeploymentTriggered = true;
            }
        }

        res.json({
            success: true,
            data: {
                advertising: result.rows[0],
                redeployment_triggered: redeploymentTriggered
            },
            message: redeploymentTriggered
                ? 'Advertising configuration saved successfully. Tool is being re-deployed with new ads.'
                : 'Advertising configuration saved successfully.'
        });
    } catch (error) {
        logger.error('Configure tool advertising error:', error);
        res.status(500).json({
            error: 'Failed to configure advertising',
            message: error.message
        });
    }
});

// DELETE /api/advertising/tool/:toolId - Remove advertising from a tool
router.delete('/tool/:toolId', authenticate, async (req, res) => {
    try {
        const { toolId } = req.params;
        const userId = req.user.id;

        // Verify tool ownership or admin
        const toolCheck = await query(
            'SELECT id FROM projects WHERE id = $1 AND (user_id = $2 OR $3 = true)',
            [toolId, userId, req.user.role === 'superadmin' || req.user.role === 'admin']
        );

        if (toolCheck.rows.length === 0) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to modify this tool'
            });
        }

        await query('DELETE FROM tool_advertising WHERE tool_id = $1', [toolId]);

        logger.info(`Advertising removed from tool ${toolId} by user ${userId}`);

        res.json({
            success: true,
            message: 'Advertising configuration removed successfully'
        });
    } catch (error) {
        logger.error('Remove tool advertising error:', error);
        res.status(500).json({
            error: 'Failed to remove advertising',
            message: error.message
        });
    }
});

// ============================================================================
// ADVERTISING ANALYTICS ROUTES
// ============================================================================

// GET /api/advertising/analytics/:toolId - Get advertising analytics for a tool
router.get('/analytics/:toolId', authenticate, async (req, res) => {
    try {
        const { toolId } = req.params;
        const userId = req.user.id;
        const { startDate, endDate, event_type, placement } = req.query;

        // Verify tool ownership or admin
        const toolCheck = await query(
            'SELECT id FROM projects WHERE id = $1 AND (user_id = $2 OR $3 = true)',
            [toolId, userId, req.user.role === 'superadmin' || req.user.role === 'admin']
        );

        if (toolCheck.rows.length === 0) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to view analytics for this tool'
            });
        }

        // Build query
        let sql = `
            SELECT
                event_type,
                placement,
                COUNT(*) as count,
                SUM(estimated_revenue) as total_revenue,
                DATE(tracked_at) as date
            FROM advertising_analytics
            WHERE tool_id = $1
        `;
        const params = [toolId];
        let paramIndex = 2;

        if (startDate) {
            sql += ` AND tracked_at >= $${paramIndex}`;
            params.push(startDate);
            paramIndex++;
        }

        if (endDate) {
            sql += ` AND tracked_at <= $${paramIndex}`;
            params.push(endDate);
            paramIndex++;
        }

        if (event_type) {
            sql += ` AND event_type = $${paramIndex}`;
            params.push(event_type);
            paramIndex++;
        }

        if (placement) {
            sql += ` AND placement = $${paramIndex}`;
            params.push(placement);
            paramIndex++;
        }

        sql += ` GROUP BY event_type, placement, DATE(tracked_at) ORDER BY date DESC`;

        const result = await query(sql, params);

        // Get summary statistics
        const summaryResult = await query(
            `SELECT
                COUNT(CASE WHEN event_type = 'impression' THEN 1 END) as total_impressions,
                COUNT(CASE WHEN event_type = 'click' THEN 1 END) as total_clicks,
                COUNT(CASE WHEN event_type = 'conversion' THEN 1 END) as total_conversions,
                SUM(estimated_revenue) as total_revenue,
                COUNT(DISTINCT session_id) as unique_sessions
             FROM advertising_analytics
             WHERE tool_id = $1`,
            [toolId]
        );

        res.json({
            success: true,
            data: {
                analytics: result.rows,
                summary: summaryResult.rows[0]
            }
        });
    } catch (error) {
        logger.error('Get advertising analytics error:', error);
        res.status(500).json({
            error: 'Failed to fetch analytics',
            message: error.message
        });
    }
});

// POST /api/advertising/track - Track advertising event (public endpoint for deployed tools)
router.post('/track', async (req, res) => {
    try {
        const {
            tool_id,
            provider_slug,
            event_type, // 'impression', 'click', 'conversion'
            placement,
            session_id,
            metadata
        } = req.body;

        if (!tool_id || !event_type) {
            return res.status(400).json({
                error: 'Validation error',
                message: 'tool_id and event_type are required'
            });
        }

        // Check if tool_id is a valid UUID (advertising_analytics.tool_id is UUID type)
        // PE 2.5 tools have integer IDs which won't work with UUID column
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        const isValidUUID = uuidRegex.test(tool_id);

        if (!isValidUUID) {
            // For non-UUID tool IDs (PE 2.5), just log and return success
            // TODO: Add pe25_advertising_analytics table or modify schema
            logger.debug(`Ad tracking skipped for non-UUID tool_id: ${tool_id} (${event_type})`);
            return res.json({ success: true, tracked: false, reason: 'non-uuid-tool' });
        }

        // Get provider ID
        let providerId = null;
        if (provider_slug) {
            const providerResult = await query(
                'SELECT id FROM advertising_providers WHERE slug = $1',
                [provider_slug]
            );
            if (providerResult.rows.length > 0) {
                providerId = providerResult.rows[0].id;
            }
        }

        // Extract request info
        const user_agent = req.headers['user-agent'];
        const referrer = req.headers['referer'] || req.headers['referrer'];
        const ip_address = req.ip;

        // Insert analytics record
        await query(
            `INSERT INTO advertising_analytics (
                tool_id, provider_id, event_type, placement,
                session_id, user_agent, referrer, ip_address, metadata
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [tool_id, providerId, event_type, placement, session_id,
             user_agent, referrer, ip_address, JSON.stringify(metadata || {})]
        );

        // Update tool_advertising stats
        if (event_type === 'impression') {
            await query(
                `UPDATE tool_advertising SET
                    impressions_tracked = impressions_tracked + 1,
                    last_impression_at = CURRENT_TIMESTAMP
                 WHERE tool_id = $1`,
                [tool_id]
            );
        } else if (event_type === 'click') {
            await query(
                `UPDATE tool_advertising SET
                    clicks_tracked = clicks_tracked + 1,
                    last_click_at = CURRENT_TIMESTAMP
                 WHERE tool_id = $1`,
                [tool_id]
            );
        }

        res.json({ success: true, tracked: true });
    } catch (error) {
        logger.error('Track advertising event error:', error);
        // Don't fail - just log the error
        res.json({ success: false });
    }
});

// ============================================================================
// ADMIN ROUTES
// ============================================================================

// POST /api/advertising/providers - Create new advertising provider (admin only)
router.post('/providers', authenticate, authorize('superadmin'), async (req, res) => {
    try {
        const {
            name, slug, display_name, description, category,
            logo_url, documentation_url, config_schema,
            supported_placements, header_template, ad_unit_template
        } = req.body;

        const result = await query(
            `INSERT INTO advertising_providers (
                name, slug, display_name, description, category,
                logo_url, documentation_url, config_schema,
                supported_placements, header_template, ad_unit_template, is_active
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true)
             RETURNING *`,
            [name, slug, display_name, description, category,
             logo_url, documentation_url, JSON.stringify(config_schema || {}),
             JSON.stringify(supported_placements || []), header_template, ad_unit_template]
        );

        logger.info(`New advertising provider created: ${slug}`);

        res.json({
            success: true,
            data: { provider: result.rows[0] },
            message: 'Provider created successfully'
        });
    } catch (error) {
        logger.error('Create provider error:', error);
        res.status(500).json({
            error: 'Failed to create provider',
            message: error.message
        });
    }
});

// PUT /api/advertising/providers/:id - Update advertising provider (admin only)
router.put('/providers/:id', authenticate, authorize('superadmin'), async (req, res) => {
    try {
        const { id } = req.params;
        const {
            display_name, description, logo_url, documentation_url,
            config_schema, supported_placements, header_template,
            ad_unit_template, is_active
        } = req.body;

        const result = await query(
            `UPDATE advertising_providers SET
                display_name = COALESCE($1, display_name),
                description = COALESCE($2, description),
                logo_url = COALESCE($3, logo_url),
                documentation_url = COALESCE($4, documentation_url),
                config_schema = COALESCE($5, config_schema),
                supported_placements = COALESCE($6, supported_placements),
                header_template = COALESCE($7, header_template),
                ad_unit_template = COALESCE($8, ad_unit_template),
                is_active = COALESCE($9, is_active),
                updated_at = CURRENT_TIMESTAMP
             WHERE id = $10
             RETURNING *`,
            [display_name, description, logo_url, documentation_url,
             config_schema ? JSON.stringify(config_schema) : null,
             supported_placements ? JSON.stringify(supported_placements) : null,
             header_template, ad_unit_template, is_active, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Provider not found',
                message: 'The requested provider does not exist'
            });
        }

        logger.info(`Provider ${id} updated`);

        res.json({
            success: true,
            data: { provider: result.rows[0] },
            message: 'Provider updated successfully'
        });
    } catch (error) {
        logger.error('Update provider error:', error);
        res.status(500).json({
            error: 'Failed to update provider',
            message: error.message
        });
    }
});

// ============================================================================
// GLOBAL ADVERTISING SETTINGS ROUTES
// ============================================================================

// GET /api/advertising/settings - Get global advertising settings
router.get('/settings', authenticate, authorize('superadmin', 'admin'), async (req, res) => {
    try {
        // Get advertising settings from system_settings table
        const result = await query(
            `SELECT key, value, type, description
             FROM system_settings
             WHERE key LIKE 'advertising_%'
             ORDER BY key ASC`
        );

        // Transform to settings object
        const settings = {};
        result.rows.forEach(row => {
            // Parse value based on type
            let value = row.value;
            if (row.type === 'json' && typeof value === 'string') {
                try {
                    value = JSON.parse(value);
                } catch (e) {
                    logger.warn(`Failed to parse JSON for ${row.key}`);
                }
            } else if (row.type === 'boolean') {
                value = value === 'true' || value === true;
            } else if (row.type === 'number') {
                value = parseFloat(value);
            }

            // Remove 'advertising_' prefix from key
            const key = row.key.replace('advertising_', '');
            settings[key] = {
                value,
                type: row.type,
                description: row.description
            };
        });

        res.json({
            success: true,
            data: { settings }
        });
    } catch (error) {
        logger.error('Get advertising settings error:', error);
        res.status(500).json({
            error: 'Failed to fetch settings',
            message: error.message
        });
    }
});

// PUT /api/advertising/settings/:key - Update specific advertising setting
router.put('/settings/:key', authenticate, authorize('superadmin', 'admin'), async (req, res) => {
    try {
        const { key } = req.params;
        const { value, description } = req.body;

        // Add 'advertising_' prefix if not present
        const settingKey = key.startsWith('advertising_') ? key : `advertising_${key}`;

        // Determine value type
        let valueType = 'string';
        let settingValue = value;

        if (typeof value === 'object' && value !== null) {
            valueType = 'json';
            settingValue = JSON.stringify(value);
        } else if (typeof value === 'boolean') {
            valueType = 'boolean';
            settingValue = value.toString();
        } else if (typeof value === 'number') {
            valueType = 'number';
            settingValue = value.toString();
        }

        // Upsert setting
        const result = await query(
            `INSERT INTO system_settings (key, value, type, description)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (key)
             DO UPDATE SET
                value = $2,
                type = $3,
                description = COALESCE($4, system_settings.description),
                updated_at = CURRENT_TIMESTAMP
             RETURNING *`,
            [settingKey, settingValue, valueType, description]
        );

        logger.info(`Advertising setting ${settingKey} updated by user ${req.user.id}`);

        res.json({
            success: true,
            data: { setting: result.rows[0] },
            message: 'Setting updated successfully'
        });
    } catch (error) {
        logger.error('Update advertising setting error:', error);
        res.status(500).json({
            error: 'Failed to update setting',
            message: error.message
        });
    }
});

// DELETE /api/advertising/settings/:key - Delete specific advertising setting (for module inheritance)
router.delete('/settings/:key', authenticate, authorize('superadmin', 'admin'), async (req, res) => {
    try {
        const { key } = req.params;

        // Add 'advertising_' prefix if not present
        const settingKey = key.startsWith('advertising_') ? key : `advertising_${key}`;

        // Only allow deleting module-specific settings, not core settings
        if (!settingKey.includes('module_')) {
            return res.status(400).json({
                error: 'Cannot delete core setting',
                message: 'Only module-specific advertising settings can be deleted'
            });
        }

        const result = await query(
            'DELETE FROM system_settings WHERE key = $1 RETURNING *',
            [settingKey]
        );

        if (result.rows.length === 0) {
            // Setting didn't exist - that's okay, return success
            return res.json({
                success: true,
                message: 'Setting already removed or did not exist'
            });
        }

        logger.info(`Advertising setting ${settingKey} deleted by user ${req.user.id}`);

        res.json({
            success: true,
            message: 'Setting deleted successfully. Module will now inherit from global settings.'
        });
    } catch (error) {
        logger.error('Delete advertising setting error:', error);
        res.status(500).json({
            error: 'Failed to delete setting',
            message: error.message
        });
    }
});

// POST /api/advertising/preview - Generate ad placement preview
router.post('/preview', authenticate, async (req, res) => {
    try {
        const { provider, publisher_id, slots } = req.body;

        if (!provider) {
            return res.status(400).json({
                error: 'Missing provider',
                message: 'Provider ID or slug is required'
            });
        }

        // Get provider details
        let providerData;
        if (isNaN(provider)) {
            // It's a slug
            const result = await query(
                'SELECT * FROM advertising_providers WHERE slug = $1 AND is_active = true',
                [provider]
            );
            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: 'Provider not found',
                    message: 'The requested provider does not exist'
                });
            }
            providerData = result.rows[0];
        } else {
            // It's an ID
            const result = await query(
                'SELECT * FROM advertising_providers WHERE id = $1 AND is_active = true',
                [parseInt(provider)]
            );
            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: 'Provider not found',
                    message: 'The requested provider does not exist'
                });
            }
            providerData = result.rows[0];
        }

        // Generate preview HTML for each enabled slot
        const previewHTML = {};
        const enabledSlots = Object.keys(slots || {}).filter(zone => slots[zone]?.enabled);

        enabledSlots.forEach(zone => {
            let adHTML = providerData.ad_unit_template || '';

            // Replace {{publisher_id}} or {{client_id}}
            adHTML = adHTML.replace(/\{\{publisher_id\}\}/g, publisher_id || 'DEMO-PUBLISHER-ID');
            adHTML = adHTML.replace(/\{\{client_id\}\}/g, publisher_id || 'DEMO-CLIENT-ID');

            // Replace {{slot_id}}
            const slotId = slots[zone]?.slot_id || `DEMO-SLOT-${zone.toUpperCase()}`;
            adHTML = adHTML.replace(/\{\{slot_id\}\}/g, slotId);

            // Replace {{zone}}
            adHTML = adHTML.replace(/\{\{zone\}\}/g, zone);

            previewHTML[zone] = adHTML;
        });

        res.json({
            success: true,
            data: {
                provider: providerData.display_name,
                provider_slug: providerData.slug,
                slots: previewHTML,
                header_script: providerData.header_template || '',
                enabled_slots: enabledSlots
            }
        });
    } catch (error) {
        logger.error('Generate preview error:', error);
        res.status(500).json({
            error: 'Failed to generate preview',
            message: error.message
        });
    }
});

// ============================================================================
// REVENUE ESTIMATION ROUTES
// ============================================================================

const revenueEstimationService = require('../services/revenueEstimationService');

// GET /api/advertising/tool/:toolId/revenue - Get revenue analytics for a tool
router.get('/tool/:toolId/revenue', authenticate, async (req, res) => {
    try {
        const { toolId } = req.params;
        const { start_date, end_date, group_by = 'day' } = req.query;

        // Verify tool ownership
        const toolCheck = await query(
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
        if (toolOwnerId !== req.user.id && req.user.role !== 'super_admin') {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to view revenue for this tool'
            });
        }

        const result = await revenueEstimationService.getToolRevenueAnalytics(toolId, {
            startDate: start_date,
            endDate: end_date,
            groupBy: group_by
        });

        res.json(result);

    } catch (error) {
        logger.error('Get tool revenue error:', error);
        res.status(500).json({
            error: 'Failed to get revenue analytics',
            message: error.message
        });
    }
});

// POST /api/advertising/analytics/:analyticsId/calculate-revenue - Calculate estimated revenue for an analytics record
router.post('/analytics/:analyticsId/calculate-revenue', authenticate, async (req, res) => {
    try {
        const { analyticsId } = req.params;

        const result = await revenueEstimationService.updateEstimatedRevenue(analyticsId);

        res.json(result);

    } catch (error) {
        logger.error('Calculate revenue error:', error);
        res.status(500).json({
            error: 'Failed to calculate revenue',
            message: error.message
        });
    }
});

// POST /api/advertising/tool/:toolId/recalculate-revenues - Recalculate all revenues for a tool
router.post('/tool/:toolId/recalculate-revenues', authenticate, async (req, res) => {
    try {
        const { toolId } = req.params;

        // Verify tool ownership
        const toolCheck = await query(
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

        if (toolOwnerId !== req.user.id && req.user.role !== 'super_admin') {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to modify this tool'
            });
        }

        const result = await revenueEstimationService.recalculateToolRevenues(toolId);

        logger.info(`Recalculated revenues for tool ${toolId} by user ${req.user.id}: ${result.updated} records`);

        res.json(result);

    } catch (error) {
        logger.error('Recalculate revenues error:', error);
        res.status(500).json({
            error: 'Failed to recalculate revenues',
            message: error.message
        });
    }
});

module.exports = router;
