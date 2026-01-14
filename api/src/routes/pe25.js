// ========================================
// PROMPT ENGINEER 2.5 (PE2.5) - API ROUTES
// Version: 2.5.0-beta
// Unified AI Tool Builder with Advanced Features
// ========================================

const express = require('express');
const router = express.Router();
const { query, transaction } = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const Anthropic = require('@anthropic-ai/sdk');
const modelRouter = require('../services/modelRouter');
const directoryService = require('../services/directoryService');
const { buildSmartRulesPrompt } = require('../services/aiSmartRules');

// Initialize Anthropic client (may be null if no API key)
let anthropic = null;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

if (ANTHROPIC_API_KEY && ANTHROPIC_API_KEY.length > 0) {
    anthropic = new Anthropic({
        apiKey: ANTHROPIC_API_KEY,
        // Increase timeout to 3 minutes for complex tool-building requests
        // Default is 60 seconds which causes "Failed to fetch" for wizard tools
        timeout: 180000
    });
}

// PE2.5 Configuration
const PE25_SPEED_TIER = process.env.PE25_SPEED_TIER || 'balanced';
const MAX_TOKENS = 8192;

// Default fallback model - use a valid Claude model
// Note: claude-3-5-sonnet-20241022 was deprecated, using Claude Sonnet 4
const FALLBACK_MODEL = 'claude-sonnet-4-20250514';

// ========================================
// UTILITY FUNCTIONS
// ========================================

/**
 * Check if AI services are available
 */
function isAIAvailable() {
    return anthropic !== null && ANTHROPIC_API_KEY && ANTHROPIC_API_KEY.length > 0;
}

/**
 * Get optimal AI model for PE2.5 operations
 */
async function getOptimalModel(projectId = null, speedTier = PE25_SPEED_TIER) {
    try {
        const selectedModel = await modelRouter.selectModel({
            speedTier: speedTier,
            projectId: projectId
        });

        logger.info('[PE2.5 Model Selection]', {
            model: selectedModel.model_name,
            tier: selectedModel.speed_tier,
            provider: selectedModel.provider
        });

        return selectedModel.model_name;
    } catch (error) {
        logger.error('[PE2.5] Model selection failed, using fallback:', error);
        return FALLBACK_MODEL;
    }
}

/**
 * Parse JSON from AI response with robust error handling
 */
function parseAIJSON(text) {
    let jsonMatch = text.match(/```json\s*(\{[\s\S]*?\})\s*```/) ||
                    text.match(/```json\s*(\[[\s\S]*?\])\s*```/) ||
                    text.match(/\{[\s\S]*\}/) ||
                    text.match(/\[[\s\S]*\]/);

    if (!jsonMatch) {
        logger.error('No JSON found in AI response:', text.substring(0, 200));
        throw new Error('Failed to extract JSON from AI response');
    }

    let jsonString = jsonMatch[1] || jsonMatch[0];

    // Clean up the JSON string while preserving valid escape sequences
    // Step 1: Temporarily protect valid \n, \r, \t escapes in JSON strings
    jsonString = jsonString
        .replace(/\\n/g, '___NEWLINE___')
        .replace(/\\r/g, '___RETURN___')
        .replace(/\\t/g, '___TAB___');

    // Step 2: Remove invalid control characters and actual newlines (which are invalid in JSON)
    jsonString = jsonString
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
        .replace(/\n/g, ' ')
        .replace(/\r/g, '')
        .replace(/\t/g, ' ');

    // Step 3: Restore the valid escape sequences
    jsonString = jsonString
        .replace(/___NEWLINE___/g, '\\n')
        .replace(/___RETURN___/g, '\\r')
        .replace(/___TAB___/g, '\\t')
        .trim();

    try {
        return JSON.parse(jsonString);
    } catch (parseError) {
        logger.error('JSON parse error:', parseError.message);
        throw new Error('Invalid JSON in AI response: ' + parseError.message);
    }
}

/**
 * Generate a unique slug from a name
 */
function generateSlug(name) {
    return name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        + '-' + Math.random().toString(36).substring(2, 8);
}

/**
 * Estimate token usage and cost for a prompt configuration
 */
function estimateUsage(systemPrompt, executionPrompt, avgFieldValues = 100) {
    const systemTokens = Math.ceil((systemPrompt || '').length / 4);
    const templateTokens = Math.ceil((executionPrompt || '').length / 4);
    const fieldTokens = avgFieldValues;
    const estimatedOutputTokens = 1500;

    const totalInputTokens = systemTokens + templateTokens + fieldTokens;
    const totalOutputTokens = estimatedOutputTokens;

    const inputCostPer1k = 0.003;
    const outputCostPer1k = 0.015;

    const costPerRun = (
        (totalInputTokens / 1000) * inputCostPer1k +
        (totalOutputTokens / 1000) * outputCostPer1k
    );

    return {
        estimatedTokensPerRun: totalInputTokens + totalOutputTokens,
        estimatedCostPerRun: costPerRun,
        estimatedResponseTimeSeconds: 3.5
    };
}

// ========================================
// PROJECT MANAGEMENT ENDPOINTS
// ========================================

/**
 * GET /api/pe25/projects
 * List all projects for current user with stats
 */
router.get('/projects', authenticate, async (req, res) => {
    try {
        const { status, category, limit = 50, offset = 0, search } = req.query;

        let whereClause = 'WHERE p.user_id = $1';
        const params = [req.user.id];
        let paramIndex = 2;

        if (status) {
            whereClause += ` AND p.status = $${paramIndex}`;
            params.push(status);
            paramIndex++;
        }

        if (category) {
            whereClause += ` AND p.category = $${paramIndex}`;
            params.push(category);
            paramIndex++;
        }

        if (search) {
            whereClause += ` AND (p.name ILIKE $${paramIndex} OR p.description ILIKE $${paramIndex})`;
            params.push(`%${search}%`);
            paramIndex++;
        }

        params.push(parseInt(limit), parseInt(offset));

        const result = await query(
            `SELECT p.*,
                    COUNT(DISTINCT f.id) as field_count,
                    COUNT(DISTINCT pl.id) as layer_count,
                    COUNT(DISTINCT tr.id) as test_run_count,
                    COUNT(DISTINCT CASE WHEN pd.is_active THEN pd.id END) as active_deployments,
                    (SELECT AVG(user_rating) FROM pe25_test_runs WHERE project_id = p.id AND user_rating IS NOT NULL) as avg_rating,
                    (SELECT pd2.subdomain
                     FROM pe25_deployments pd2
                     WHERE pd2.project_id = p.id AND pd2.is_active = true
                     ORDER BY pd2.created_at DESC
                     LIMIT 1) as deployment_subdomain
             FROM pe25_projects p
             LEFT JOIN pe25_fields f ON f.project_id = p.id
             LEFT JOIN pe25_prompt_layers pl ON pl.project_id = p.id
             LEFT JOIN pe25_test_runs tr ON tr.project_id = p.id
             LEFT JOIN pe25_deployments pd ON pd.project_id = p.id
             ${whereClause}
             GROUP BY p.id
             ORDER BY p.updated_at DESC
             LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
            params
        );

        // Get total count
        const countResult = await query(
            `SELECT COUNT(*) as total FROM pe25_projects p ${whereClause}`,
            params.slice(0, -2)
        );

        res.json({
            success: true,
            data: {
                projects: result.rows,
                total: parseInt(countResult.rows[0].total),
                limit: parseInt(limit),
                offset: parseInt(offset)
            }
        });
    } catch (error) {
        logger.error('Error fetching PE2.5 projects:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch projects',
            message: error.message
        });
    }
});

/**
 * GET /api/pe25/projects/:id
 * Get single project with all details
 */
router.get('/projects/:id', authenticate, async (req, res) => {
    try {
        const projectId = parseInt(req.params.id);

        // Get project
        const projectResult = await query(
            'SELECT * FROM pe25_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        const project = projectResult.rows[0];

        // Get fields
        const fieldsResult = await query(
            `SELECT * FROM pe25_fields
             WHERE project_id = $1
             ORDER BY wizard_step, display_order`,
            [projectId]
        );

        // Get prompt layers
        const layersResult = await query(
            `SELECT * FROM pe25_prompt_layers
             WHERE project_id = $1
             ORDER BY execution_order`,
            [projectId]
        );

        // Get AI chat history
        const chatResult = await query(
            `SELECT * FROM pe25_ai_chat_log
             WHERE project_id = $1
             ORDER BY created_at ASC
             LIMIT 100`,
            [projectId]
        );

        // Get recent test runs
        const testRunsResult = await query(
            `SELECT * FROM pe25_test_runs
             WHERE project_id = $1
             ORDER BY created_at DESC
             LIMIT 10`,
            [projectId]
        );

        // Get deployments
        const deploymentsResult = await query(
            `SELECT * FROM pe25_deployments
             WHERE project_id = $1
             ORDER BY created_at DESC`,
            [projectId]
        );

        res.json({
            success: true,
            data: {
                project,
                fields: fieldsResult.rows,
                promptLayers: layersResult.rows,
                chatHistory: chatResult.rows,
                recentTests: testRunsResult.rows,
                deployments: deploymentsResult.rows
            }
        });
    } catch (error) {
        logger.error('Error fetching PE2.5 project:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch project',
            message: error.message
        });
    }
});

/**
 * POST /api/pe25/projects
 * Create a new PE2.5 project
 */
router.post('/projects', authenticate, async (req, res) => {
    try {
        const {
            name,
            description,
            publicDescription,
            category = 'general',
            promptArchitecture = { type: 'single' },
            systemPrompt,
            executionPrompt,
            fields = [],
            promptLayers = [],
            targetAudience = 'general',
            complexityLevel = 'moderate',
            outputStyle = 'detailed',
            wizardEnabled = false,
            wizardSteps = [],
            wizardConfig = {},
            isAssessmentTool = false,
            scoringAlgorithm = {},
            monetizationEnabled = false,
            monetizationConfig = {},
            enableImageGeneration = false,
            enablePdfGeneration = true,
            enablePublicGallery = false,
            selfOptimizationEnabled = false,
            aiProvider = 'anthropic',
            aiModel,
            useGlobalAiSettings = true,
            isPublic = false
        } = req.body;

        if (!name || !description) {
            return res.status(400).json({
                success: false,
                error: 'Name and description are required'
            });
        }

        const slug = generateSlug(name);
        const usage = estimateUsage(systemPrompt, executionPrompt);

        const result = await transaction(async (client) => {
            // Create project
            const projectResult = await client.query(
                `INSERT INTO pe25_projects (
                    user_id, name, slug, description, public_description, category,
                    prompt_architecture, system_prompt, execution_prompt,
                    target_audience, complexity_level, output_style,
                    wizard_enabled, wizard_steps, wizard_config,
                    is_assessment_tool, scoring_algorithm,
                    monetization_enabled, monetization_config,
                    enable_image_generation, enable_pdf_generation, enable_public_gallery,
                    self_optimization_enabled,
                    ai_provider, ai_model, use_global_ai_settings,
                    is_public, status,
                    estimated_tokens_per_run, estimated_cost_per_run, estimated_response_time_seconds
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31)
                RETURNING *`,
                [
                    req.user.id, name, slug, description, publicDescription || description, category,
                    JSON.stringify(promptArchitecture), systemPrompt, executionPrompt,
                    targetAudience, complexityLevel, outputStyle,
                    wizardEnabled, JSON.stringify(wizardSteps), JSON.stringify(wizardConfig),
                    isAssessmentTool, JSON.stringify(scoringAlgorithm),
                    monetizationEnabled, JSON.stringify(monetizationConfig),
                    enableImageGeneration, enablePdfGeneration, enablePublicGallery,
                    selfOptimizationEnabled,
                    aiProvider, aiModel, useGlobalAiSettings,
                    isPublic, 'draft',
                    usage.estimatedTokensPerRun, usage.estimatedCostPerRun, usage.estimatedResponseTimeSeconds
                ]
            );

            const project = projectResult.rows[0];

            // Create fields
            const createdFields = [];
            for (let i = 0; i < fields.length; i++) {
                const field = fields[i];
                const fieldResult = await client.query(
                    `INSERT INTO pe25_fields (
                        project_id, name, label, type, description, placeholder, help_text,
                        required, validation, options, conditional_logic,
                        is_premium, premium_message, premium_config,
                        weight, scoring_values, score_category,
                        wizard_step, display_order, display_width,
                        slider_min, slider_max, slider_step, slider_unit,
                        ai_generated, ai_suggestions_enabled
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26)
                    RETURNING *`,
                    [
                        project.id,
                        field.name,
                        field.label || field.name,
                        field.type || 'text',
                        field.description || '',
                        field.placeholder || '',
                        field.helpText || field.help_text || '',
                        field.required || false,
                        JSON.stringify(field.validation || {}),
                        JSON.stringify(field.options || []),
                        field.conditionalLogic ? JSON.stringify(field.conditionalLogic) : null,
                        field.isPremium || false,
                        field.premiumMessage || 'Upgrade to access this feature',
                        JSON.stringify(field.premiumConfig || {}),
                        field.weight || 0,
                        field.scoringValues ? JSON.stringify(field.scoringValues) : null,
                        field.scoreCategory || null,
                        field.wizardStep || 0,
                        i,
                        field.displayWidth || 'full',
                        field.sliderMin || null,
                        field.sliderMax || null,
                        field.sliderStep || null,
                        field.sliderUnit || null,
                        field.aiGenerated || false,
                        field.aiSuggestionsEnabled || false
                    ]
                );
                createdFields.push(fieldResult.rows[0]);
            }

            // Create prompt layers (for multi-layer architecture)
            const createdLayers = [];
            for (let i = 0; i < promptLayers.length; i++) {
                const layer = promptLayers[i];
                const layerResult = await client.query(
                    `INSERT INTO pe25_prompt_layers (
                        project_id, layer_type, name, description, prompt_content,
                        specialist_domain, specialist_expertise,
                        execution_order, is_enabled, config, model_override
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
                    RETURNING *`,
                    [
                        project.id,
                        layer.layerType || layer.layer_type,
                        layer.name || `${layer.layerType || layer.layer_type} Layer`,
                        layer.description || '',
                        layer.promptContent || layer.prompt_content,
                        layer.specialistDomain || layer.specialist_domain || null,
                        layer.specialistExpertise || layer.specialist_expertise || null,
                        i,
                        layer.isEnabled !== false,
                        JSON.stringify(layer.config || {}),
                        layer.modelOverride || layer.model_override || null
                    ]
                );
                createdLayers.push(layerResult.rows[0]);
            }

            return { project, fields: createdFields, promptLayers: createdLayers };
        });

        logger.info(`PE2.5 project created: ${result.project.id}`, {
            userId: req.user.id,
            projectId: result.project.id,
            name: result.project.name,
            fieldsCount: result.fields.length,
            layersCount: result.promptLayers.length
        });

        res.json({
            success: true,
            data: result,
            message: 'Project created successfully'
        });

    } catch (error) {
        logger.error('Error creating PE2.5 project:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to create project',
            message: error.message
        });
    }
});

/**
 * PUT /api/pe25/projects/:id
 * Update PE2.5 project
 */
router.put('/projects/:id', authenticate, async (req, res) => {
    try {
        const projectId = parseInt(req.params.id);
        const updates = req.body;

        // Verify ownership
        const checkResult = await query(
            'SELECT id FROM pe25_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (checkResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        // Build update query dynamically
        const allowedFields = [
            'name', 'description', 'public_description', 'category',
            'prompt_architecture', 'system_prompt', 'execution_prompt',
            'target_audience', 'complexity_level', 'output_style',
            'wizard_enabled', 'wizard_steps', 'wizard_config',
            'is_assessment_tool', 'scoring_algorithm',
            'monetization_enabled', 'monetization_config',
            'enable_image_generation', 'enable_pdf_generation', 'enable_public_gallery',
            'pdf_config',
            'self_optimization_enabled', 'optimization_metrics',
            'ai_provider', 'ai_model', 'use_global_ai_settings',
            'cache_enabled', 'cache_ttl', 'max_tokens', 'temperature',
            'is_public', 'status', 'seo_meta'
        ];

        const updateFields = [];
        const updateValues = [];
        let paramIndex = 1;

        // Map camelCase to snake_case
        const fieldMapping = {
            publicDescription: 'public_description',
            promptArchitecture: 'prompt_architecture',
            systemPrompt: 'system_prompt',
            executionPrompt: 'execution_prompt',
            targetAudience: 'target_audience',
            complexityLevel: 'complexity_level',
            outputStyle: 'output_style',
            wizardEnabled: 'wizard_enabled',
            wizardSteps: 'wizard_steps',
            wizardConfig: 'wizard_config',
            isAssessmentTool: 'is_assessment_tool',
            scoringAlgorithm: 'scoring_algorithm',
            monetizationEnabled: 'monetization_enabled',
            monetizationConfig: 'monetization_config',
            enableImageGeneration: 'enable_image_generation',
            enablePdfGeneration: 'enable_pdf_generation',
            enablePublicGallery: 'enable_public_gallery',
            pdfConfig: 'pdf_config',
            selfOptimizationEnabled: 'self_optimization_enabled',
            optimizationMetrics: 'optimization_metrics',
            aiProvider: 'ai_provider',
            aiModel: 'ai_model',
            useGlobalAiSettings: 'use_global_ai_settings',
            cacheEnabled: 'cache_enabled',
            cacheTtl: 'cache_ttl',
            maxTokens: 'max_tokens',
            isPublic: 'is_public',
            seoMeta: 'seo_meta'
        };

        for (const [key, value] of Object.entries(updates)) {
            const dbField = fieldMapping[key] || key;
            if (allowedFields.includes(dbField)) {
                updateFields.push(`${dbField} = $${paramIndex}`);
                // JSON fields need to be stringified
                if (['prompt_architecture', 'wizard_steps', 'wizard_config', 'scoring_algorithm',
                     'monetization_config', 'optimization_metrics', 'seo_meta', 'pdf_config'].includes(dbField)) {
                    updateValues.push(typeof value === 'string' ? value : JSON.stringify(value));
                } else {
                    updateValues.push(value);
                }
                paramIndex++;
            }
        }

        if (updateFields.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No valid fields to update'
            });
        }

        updateValues.push(projectId);

        const result = await query(
            `UPDATE pe25_projects
             SET ${updateFields.join(', ')}, updated_at = NOW()
             WHERE id = $${paramIndex}
             RETURNING *`,
            updateValues
        );

        res.json({
            success: true,
            data: { project: result.rows[0] },
            message: 'Project updated successfully'
        });

    } catch (error) {
        logger.error('Error updating PE2.5 project:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update project',
            message: error.message
        });
    }
});

/**
 * DELETE /api/pe25/projects/:id
 * Delete a project and all associated resources
 */
router.delete('/projects/:id', authenticate, async (req, res) => {
    const fs = require('fs').promises;
    const path = require('path');

    try {
        const projectId = parseInt(req.params.id);

        // Verify ownership
        const projectResult = await query(
            'SELECT * FROM pe25_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        // Get deployments
        const deploymentsResult = await query(
            'SELECT id, subdomain FROM pe25_deployments WHERE project_id = $1',
            [projectId]
        );

        // Delete deployed files
        const deploymentsDir = process.env.DEPLOYMENTS_DIR || path.join(__dirname, '../../../deployed-tools');
        for (const deployment of deploymentsResult.rows) {
            if (deployment.subdomain) {
                const deploymentPath = path.join(deploymentsDir, deployment.subdomain);
                try {
                    await fs.rm(deploymentPath, { recursive: true, force: true });
                    logger.info(`Deleted deployment files: ${deploymentPath}`);
                } catch (fileError) {
                    logger.error(`Failed to delete deployment files:`, fileError);
                }
            }
        }

        // Remove from public directory
        for (const deployment of deploymentsResult.rows) {
            if (deployment.id) {
                try {
                    await directoryService.removeFromDirectory('tool', deployment.id);
                    logger.info(`Removed from directory: deployment ${deployment.id}`);
                } catch (dirError) {
                    logger.warn('Failed to remove from directory:', dirError.message);
                }
            }
        }

        // Delete project (CASCADE will handle related tables)
        await query(
            'DELETE FROM pe25_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        logger.info(`PE2.5 project deleted: ${projectId}`, {
            userId: req.user.id,
            projectId,
            deploymentsDeleted: deploymentsResult.rows.length
        });

        res.json({
            success: true,
            message: 'Project and all associated resources deleted successfully'
        });
    } catch (error) {
        logger.error('Error deleting PE2.5 project:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete project',
            message: error.message
        });
    }
});

// ========================================
// FIELD MANAGEMENT ENDPOINTS
// ========================================

/**
 * POST /api/pe25/projects/:id/fields
 * Add a field to a project
 */
router.post('/projects/:id/fields', authenticate, async (req, res) => {
    try {
        const projectId = parseInt(req.params.id);
        const field = req.body;

        // Verify ownership
        const checkResult = await query(
            'SELECT id FROM pe25_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (checkResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        // Get max order
        const orderResult = await query(
            'SELECT COALESCE(MAX(display_order), -1) + 1 as next_order FROM pe25_fields WHERE project_id = $1',
            [projectId]
        );

        const result = await query(
            `INSERT INTO pe25_fields (
                project_id, name, label, type, description, placeholder, help_text,
                required, validation, options, conditional_logic,
                is_premium, premium_message, premium_config,
                weight, scoring_values, score_category,
                wizard_step, display_order, display_width,
                slider_min, slider_max, slider_step, slider_unit,
                ai_generated, ai_suggestions_enabled
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26)
            RETURNING *`,
            [
                projectId,
                field.name,
                field.label || field.name,
                field.type || 'text',
                field.description || '',
                field.placeholder || '',
                field.helpText || field.help_text || '',
                field.required || false,
                JSON.stringify(field.validation || {}),
                JSON.stringify(field.options || []),
                field.conditionalLogic ? JSON.stringify(field.conditionalLogic) : null,
                field.isPremium || false,
                field.premiumMessage || 'Upgrade to access this feature',
                JSON.stringify(field.premiumConfig || {}),
                field.weight || 0,
                field.scoringValues ? JSON.stringify(field.scoringValues) : null,
                field.scoreCategory || null,
                field.wizardStep || 0,
                orderResult.rows[0].next_order,
                field.displayWidth || 'full',
                field.sliderMin || null,
                field.sliderMax || null,
                field.sliderStep || null,
                field.sliderUnit || null,
                field.aiGenerated || false,
                field.aiSuggestionsEnabled || false
            ]
        );

        res.json({
            success: true,
            data: { field: result.rows[0] },
            message: 'Field added successfully'
        });
    } catch (error) {
        logger.error('Error adding PE2.5 field:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to add field',
            message: error.message
        });
    }
});

/**
 * PUT /api/pe25/fields/:fieldId
 * Update a field
 */
router.put('/fields/:fieldId', authenticate, async (req, res) => {
    try {
        const fieldId = parseInt(req.params.fieldId);
        const updates = req.body;

        // Verify ownership
        const ownershipCheck = await query(`
            SELECT f.*, p.user_id
            FROM pe25_fields f
            JOIN pe25_projects p ON f.project_id = p.id
            WHERE f.id = $1
        `, [fieldId]);

        if (ownershipCheck.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Field not found'
            });
        }

        if (ownershipCheck.rows[0].user_id !== req.user.id) {
            return res.status(403).json({
                success: false,
                error: 'Permission denied'
            });
        }

        const allowedFields = [
            'name', 'label', 'type', 'description', 'placeholder', 'help_text',
            'required', 'validation', 'options', 'conditional_logic',
            'is_premium', 'premium_message', 'premium_config',
            'weight', 'scoring_values', 'score_category',
            'wizard_step', 'display_order', 'display_width',
            'slider_min', 'slider_max', 'slider_step', 'slider_unit',
            'ai_suggestions_enabled'
        ];

        const fieldMapping = {
            helpText: 'help_text',
            conditionalLogic: 'conditional_logic',
            isPremium: 'is_premium',
            premiumMessage: 'premium_message',
            premiumConfig: 'premium_config',
            scoringValues: 'scoring_values',
            scoreCategory: 'score_category',
            wizardStep: 'wizard_step',
            displayOrder: 'display_order',
            displayWidth: 'display_width',
            sliderMin: 'slider_min',
            sliderMax: 'slider_max',
            sliderStep: 'slider_step',
            sliderUnit: 'slider_unit',
            aiSuggestionsEnabled: 'ai_suggestions_enabled'
        };

        const updateFields = [];
        const updateValues = [];
        let paramIndex = 1;

        for (const [key, value] of Object.entries(updates)) {
            const dbField = fieldMapping[key] || key;
            if (allowedFields.includes(dbField)) {
                updateFields.push(`${dbField} = $${paramIndex}`);
                if (['validation', 'options', 'conditional_logic', 'premium_config', 'scoring_values'].includes(dbField)) {
                    updateValues.push(value ? (typeof value === 'string' ? value : JSON.stringify(value)) : null);
                } else {
                    updateValues.push(value);
                }
                paramIndex++;
            }
        }

        if (updateFields.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No valid fields to update'
            });
        }

        updateValues.push(fieldId);

        const result = await query(
            `UPDATE pe25_fields
             SET ${updateFields.join(', ')}, updated_at = NOW()
             WHERE id = $${paramIndex}
             RETURNING *`,
            updateValues
        );

        res.json({
            success: true,
            data: { field: result.rows[0] },
            message: 'Field updated successfully'
        });
    } catch (error) {
        logger.error('Error updating PE2.5 field:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update field',
            message: error.message
        });
    }
});

/**
 * DELETE /api/pe25/fields/:fieldId
 * Delete a field
 */
router.delete('/fields/:fieldId', authenticate, async (req, res) => {
    try {
        const fieldId = parseInt(req.params.fieldId);

        // Verify ownership
        const ownershipCheck = await query(`
            SELECT f.*, p.user_id
            FROM pe25_fields f
            JOIN pe25_projects p ON f.project_id = p.id
            WHERE f.id = $1
        `, [fieldId]);

        if (ownershipCheck.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Field not found'
            });
        }

        if (ownershipCheck.rows[0].user_id !== req.user.id) {
            return res.status(403).json({
                success: false,
                error: 'Permission denied'
            });
        }

        await query('DELETE FROM pe25_fields WHERE id = $1', [fieldId]);

        res.json({
            success: true,
            message: 'Field deleted successfully'
        });
    } catch (error) {
        logger.error('Error deleting PE2.5 field:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete field',
            message: error.message
        });
    }
});

/**
 * PUT /api/pe25/projects/:id/fields/reorder
 * Reorder fields in a project
 */
router.put('/projects/:id/fields/reorder', authenticate, async (req, res) => {
    try {
        const projectId = parseInt(req.params.id);
        const { fieldOrder } = req.body; // Array of {id, order, wizardStep?}

        // Verify ownership
        const checkResult = await query(
            'SELECT id FROM pe25_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (checkResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        await transaction(async (client) => {
            for (const item of fieldOrder) {
                await client.query(
                    `UPDATE pe25_fields
                     SET display_order = $1, wizard_step = COALESCE($2, wizard_step), updated_at = NOW()
                     WHERE id = $3 AND project_id = $4`,
                    [item.order, item.wizardStep, item.id, projectId]
                );
            }
        });

        res.json({
            success: true,
            message: 'Field order updated successfully'
        });
    } catch (error) {
        logger.error('Error reordering PE2.5 fields:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to reorder fields',
            message: error.message
        });
    }
});

// ========================================
// PROMPT LAYERS ENDPOINTS
// ========================================

/**
 * POST /api/pe25/projects/:id/layers
 * Add a prompt layer to a project
 */
router.post('/projects/:id/layers', authenticate, async (req, res) => {
    try {
        const projectId = parseInt(req.params.id);
        const layer = req.body;

        // Verify ownership
        const checkResult = await query(
            'SELECT id FROM pe25_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (checkResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        // Get max order
        const orderResult = await query(
            'SELECT COALESCE(MAX(execution_order), -1) + 1 as next_order FROM pe25_prompt_layers WHERE project_id = $1',
            [projectId]
        );

        const result = await query(
            `INSERT INTO pe25_prompt_layers (
                project_id, layer_type, name, description, prompt_content,
                specialist_domain, specialist_expertise,
                execution_order, is_enabled, config, model_override
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            RETURNING *`,
            [
                projectId,
                layer.layerType || layer.layer_type,
                layer.name || `${layer.layerType || layer.layer_type} Layer`,
                layer.description || '',
                layer.promptContent || layer.prompt_content,
                layer.specialistDomain || layer.specialist_domain || null,
                layer.specialistExpertise || layer.specialist_expertise || null,
                orderResult.rows[0].next_order,
                layer.isEnabled !== false,
                JSON.stringify(layer.config || {}),
                layer.modelOverride || layer.model_override || null
            ]
        );

        res.json({
            success: true,
            data: { layer: result.rows[0] },
            message: 'Prompt layer added successfully'
        });
    } catch (error) {
        logger.error('Error adding PE2.5 prompt layer:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to add prompt layer',
            message: error.message
        });
    }
});

/**
 * PUT /api/pe25/layers/:layerId
 * Update a prompt layer
 */
router.put('/layers/:layerId', authenticate, async (req, res) => {
    try {
        const layerId = parseInt(req.params.layerId);
        const updates = req.body;

        // Verify ownership
        const ownershipCheck = await query(`
            SELECT pl.*, p.user_id
            FROM pe25_prompt_layers pl
            JOIN pe25_projects p ON pl.project_id = p.id
            WHERE pl.id = $1
        `, [layerId]);

        if (ownershipCheck.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Prompt layer not found'
            });
        }

        if (ownershipCheck.rows[0].user_id !== req.user.id) {
            return res.status(403).json({
                success: false,
                error: 'Permission denied'
            });
        }

        const allowedFields = [
            'layer_type', 'name', 'description', 'prompt_content',
            'specialist_domain', 'specialist_expertise',
            'execution_order', 'is_enabled', 'config', 'model_override'
        ];

        const fieldMapping = {
            layerType: 'layer_type',
            promptContent: 'prompt_content',
            specialistDomain: 'specialist_domain',
            specialistExpertise: 'specialist_expertise',
            executionOrder: 'execution_order',
            isEnabled: 'is_enabled',
            modelOverride: 'model_override'
        };

        const updateFields = [];
        const updateValues = [];
        let paramIndex = 1;

        for (const [key, value] of Object.entries(updates)) {
            const dbField = fieldMapping[key] || key;
            if (allowedFields.includes(dbField)) {
                updateFields.push(`${dbField} = $${paramIndex}`);
                if (dbField === 'config') {
                    updateValues.push(typeof value === 'string' ? value : JSON.stringify(value));
                } else {
                    updateValues.push(value);
                }
                paramIndex++;
            }
        }

        if (updateFields.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No valid fields to update'
            });
        }

        updateValues.push(layerId);

        const result = await query(
            `UPDATE pe25_prompt_layers
             SET ${updateFields.join(', ')}, updated_at = NOW()
             WHERE id = $${paramIndex}
             RETURNING *`,
            updateValues
        );

        res.json({
            success: true,
            data: { layer: result.rows[0] },
            message: 'Prompt layer updated successfully'
        });
    } catch (error) {
        logger.error('Error updating PE2.5 prompt layer:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update prompt layer',
            message: error.message
        });
    }
});

/**
 * DELETE /api/pe25/layers/:layerId
 * Delete a prompt layer
 */
router.delete('/layers/:layerId', authenticate, async (req, res) => {
    try {
        const layerId = parseInt(req.params.layerId);

        // Verify ownership
        const ownershipCheck = await query(`
            SELECT pl.*, p.user_id
            FROM pe25_prompt_layers pl
            JOIN pe25_projects p ON pl.project_id = p.id
            WHERE pl.id = $1
        `, [layerId]);

        if (ownershipCheck.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Prompt layer not found'
            });
        }

        if (ownershipCheck.rows[0].user_id !== req.user.id) {
            return res.status(403).json({
                success: false,
                error: 'Permission denied'
            });
        }

        await query('DELETE FROM pe25_prompt_layers WHERE id = $1', [layerId]);

        res.json({
            success: true,
            message: 'Prompt layer deleted successfully'
        });
    } catch (error) {
        logger.error('Error deleting PE2.5 prompt layer:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete prompt layer',
            message: error.message
        });
    }
});

// ========================================
// AI ANALYSIS & GENERATION ENDPOINTS
// ========================================

/**
 * POST /api/pe25/analyze
 * Deep AI analysis of tool requirements
 */
router.post('/analyze', authenticate, async (req, res) => {
    try {
        // Check if AI services are available
        if (!isAIAvailable()) {
            return res.status(503).json({
                success: false,
                error: 'AI services unavailable',
                message: 'AI API key is not configured. Please configure your Anthropic API key in the system settings.'
            });
        }

        const { description, targetAudience = 'general', category, complexity = 'moderate' } = req.body;

        if (!description || description.trim().length < 10) {
            return res.status(400).json({
                success: false,
                error: 'Please provide a detailed description (at least 10 characters)'
            });
        }

        // Get smart rules for field intelligence
        const smartRules = buildSmartRulesPrompt();

        const analysisPrompt = `You are an expert AI tool architect specializing in creating sophisticated AI-powered tools. Analyze this tool request and provide a comprehensive analysis with optimal architecture.

Tool Description: "${description}"
Target Audience: ${targetAudience}
Desired Complexity: ${complexity}
${category ? `Category: ${category}` : ''}

${smartRules}

Provide your analysis in JSON format:

{
  "toolType": "generator|analyzer|assistant|calculator|converter|assessment",
  "complexity": "simple|moderate|advanced",
  "recommendedArchitecture": "single|multi-layer",
  "architectureReasoning": "Why this architecture is recommended",
  "suggestedFields": [
    {
      "name": "field_name_snake_case",
      "label": "Human Readable Label",
      "type": "text|textarea|number|email|url|tel|date|select|radio|checkbox|slider",
      "helpText": "Clear description for users",
      "placeholder": "Example input",
      "required": true|false,
      "isPremium": false,
      "weight": 0,
      "options": [{"value": "opt1", "label": "Option 1"}]
    }
  ],
  "suggestedLayers": [
    {
      "layerType": "master|specialist|synthesis",
      "name": "Layer Name",
      "description": "What this layer does",
      "specialistDomain": "technical|creative|analytical|research"
    }
  ],
  "systemPromptSuggestion": "Detailed system prompt that sets up the AI role and context",
  "executionPromptSuggestion": "Execution template with {{field_name}} placeholders",
  "outputStyle": "concise|detailed|creative|professional|structured",
  "additionalFeatures": [
    {
      "feature": "feature name",
      "reason": "why this would enhance the tool"
    }
  ],
  "monetizationOpportunities": [
    {
      "strategy": "freemium field",
      "description": "Which fields could be premium"
    }
  ],
  "assessmentPotential": {
    "isAssessmentTool": false,
    "scoringStrategy": "weighted|points|percentage",
    "reason": "Why or why not this could be an assessment tool"
  },
  "wizardRecommendation": {
    "recommended": false,
    "suggestedSteps": [],
    "reason": "Why wizard mode would/wouldn't help"
  },
  "seoDescription": "SEO-optimized public description (150-160 chars)"
}

Be thorough and specific. Consider what fields would make this tool truly useful and how the architecture should be designed for optimal results.`;

        const optimalModel = await getOptimalModel(null, 'quality');
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 4096,
            messages: [{
                role: 'user',
                content: analysisPrompt
            }]
        });

        const analysisText = message.content[0].text;
        const analysis = parseAIJSON(analysisText);

        res.json({
            success: true,
            data: { analysis },
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error in PE2.5 analysis:', error);
        res.status(500).json({
            success: false,
            error: 'Analysis failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe25/chat
 * AI chat collaboration for tool building with actionable commands
 * Enhanced to support AI-assisted tool building - AI can now directly suggest
 * actions that can be automatically applied to the tool being built
 */
router.post('/chat', authenticate, async (req, res) => {
    try {
        // Check if AI services are available
        if (!isAIAvailable()) {
            return res.status(503).json({
                success: false,
                error: 'AI services unavailable',
                message: 'AI API key is not configured. Please configure your Anthropic API key in the system settings.'
            });
        }

        const {
            projectId,
            toolName,
            toolDescription,
            currentFields = [],
            currentLayers = [],
            systemPrompt = '',
            executionPrompt = '',
            builderStep,
            message: userMessage,
            chatHistory = [],
            toolConfig = {}
        } = req.body;

        if (!userMessage || userMessage.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Message is required'
            });
        }

        // Build comprehensive project context
        const projectContext = buildProjectContext({
            toolName, toolDescription, currentFields, currentLayers,
            systemPrompt, executionPrompt, builderStep, toolConfig
        });

        // Build enhanced system message for actionable AI assistance
        const systemMessage = buildChatSystemPrompt(projectContext);

        const messages = [
            ...chatHistory.slice(-10).map(msg => ({
                role: msg.role,
                content: msg.content
            })),
            {
                role: 'user',
                content: userMessage
            }
        ];

        const optimalModel = await getOptimalModel(projectId);
        logger.info('[PE2.5 Chat] Model selected:', { model: optimalModel });

        const response = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 8192,  // Increased for complex wizard tools with many fields
            system: systemMessage,
            messages
        });

        const aiResponse = response.content[0].text;

        // Check if response was truncated (stop_reason will be 'max_tokens' if cut off)
        const wasTruncated = response.stop_reason === 'max_tokens';
        if (wasTruncated) {
            logger.warn('[PE2.5 Chat] Response was truncated due to max_tokens limit');
        }

        // Parse actions from AI response (supports both ACTIONS: and SUGGESTIONS: formats)
        logger.info('[PE2.5 Chat] Parsing AI response...');
        const { cleanResponse, actions } = parseAIActions(aiResponse);
        logger.info('[PE2.5 Chat] Parse complete, building response...');

        // Add unique IDs to actions for tracking
        const actionsWithIds = actions.map(action => ({
            id: `action_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            ...action
        }));

        // Save to chat log if project exists (non-blocking)
        if (projectId) {
            // Don't await - save asynchronously to avoid blocking response
            query(
                `INSERT INTO pe25_ai_chat_log
                 (project_id, user_id, message_type, message_content, suggestions, builder_step)
                 VALUES ($1, $2, 'user', $3, NULL, $4), ($1, $2, 'assistant', $5, $6, $4)`,
                [projectId, req.user.id, userMessage, builderStep,
                 cleanResponse, actionsWithIds.length > 0 ? JSON.stringify(actionsWithIds) : null]
            ).catch(logError => {
                logger.warn('Failed to save chat log:', logError.message);
            });
        }

        // Build response data
        const responseData = {
            response: cleanResponse,
            actions: actionsWithIds,
            suggestions: actionsWithIds, // Keep for backward compatibility
            tokensUsed: response.usage.input_tokens + response.usage.output_tokens
        };

        // Add truncation warning if response was cut off
        if (wasTruncated) {
            responseData.truncated = true;
            if (actionsWithIds.length === 0) {
                // Response was truncated AND no actions could be parsed
                responseData.warning = 'Response was too long and got cut off. No changes could be applied. Please try breaking your request into smaller steps.';
            } else {
                responseData.warning = 'Response was cut off but some changes were still captured. You may want to continue with "please continue" to complete the remaining changes.';
            }
        }

        logger.info(`[PE2.5 Chat] Sending response with ${actionsWithIds.length} actions`);
        res.json({
            success: true,
            data: responseData
        });

    } catch (error) {
        logger.error('Error in PE2.5 chat:', error);
        res.status(500).json({
            success: false,
            error: 'Chat failed',
            message: error.message
        });
    }
});

/**
 * Build comprehensive project context for AI chat
 */
function buildProjectContext({ toolName, toolDescription, currentFields, currentLayers,
                               systemPrompt, executionPrompt, builderStep, toolConfig }) {
    return `
CURRENT TOOL STATE:
==================
Name: ${toolName || 'Untitled'}
Description: ${toolDescription || 'No description yet'}
Builder Step: ${builderStep || 'Unknown'} (1=Concept, 2=Prompts, 3=Fields, 4=Deploy)
Category: ${toolConfig.category || 'general'}
Is Assessment Tool: ${toolConfig.isAssessmentTool || false}
Wizard Enabled: ${toolConfig.wizardEnabled || false}
Monetization Enabled: ${toolConfig.monetizationEnabled || false}

SYSTEM PROMPT:
${systemPrompt ? systemPrompt.substring(0, 500) + (systemPrompt.length > 500 ? '...' : '') : '[Not set]'}

EXECUTION PROMPT:
${executionPrompt ? executionPrompt.substring(0, 500) + (executionPrompt.length > 500 ? '...' : '') : '[Not set]'}

CURRENT FIELDS (${currentFields.length}):
${currentFields.length > 0 ? JSON.stringify(currentFields.slice(0, 15).map(f => ({
    name: f.name, label: f.label, type: f.type, required: f.required, is_premium: f.is_premium
})), null, 2) : '[No fields yet]'}

PROMPT LAYERS (${currentLayers.length}):
${currentLayers.length > 0 ? JSON.stringify(currentLayers.map(l => ({
    name: l.name, type: l.layer_type, enabled: l.is_enabled
})), null, 2) : '[Single layer mode]'}`;
}

/**
 * Build the enhanced system prompt for AI chat assistant
 */
function buildChatSystemPrompt(projectContext) {
    return `You are an expert AI tool builder assistant for PE2.5 (Prompt Engineer 2.5).

Your role is to help users build powerful AI tools through a STEP-BY-STEP guided workflow.

THE 4-STEP BUILDER WORKFLOW:
- Step 1 (Concept): Define tool name, description, category, and overall vision
- Step 2 (Prompts): Design system prompt and execution template
- Step 3 (Fields): Configure input fields and form structure
- Step 4 (Deploy): Review, test, and deploy the tool

INTERACTION GUIDELINES:
- For VAGUE requests ("build me a tool", "something for business"): Ask 1-2 clarifying questions first
- For DETAILED requests (like the user's current one): Proceed directly to building - they know what they want
- ALWAYS explain your thought process and what you're building before showing actions

CRITICAL - MULTI-STEP ACTION BLOCKS:
When you have enough information to proceed, output ALL actions needed to complete the workflow in ONE action block.
This means including Step 1, Step 2, AND Step 3 actions together!

Example structure for a complete tool:
1. set_tool_name
2. set_tool_description
3. set_tool_category
4. update_system_prompt (REQUIRED - the AI's personality/expertise)
5. update_execution_prompt (REQUIRED - the template with {{placeholders}})
6. add_field (for each input field matching placeholders)
7. navigate_to_step(4)

The navigate_to_step should be LAST, taking the user directly to Step 4 for deployment.

CAPABILITIES:
- Design multi-layered prompt architectures
- Configure input fields with proper types and validation
- Set up assessment/scoring tools with weighted fields
- Configure monetization (premium fields, freemium models)
- Create wizard-based multi-step forms
- Navigate users through the builder workflow

CRITICAL INSTRUCTION - ACTIONABLE COMMANDS:
When you want to make changes to the tool, you MUST provide structured actions at the END of your response in this EXACT format:

ACTIONS:
\`\`\`json
{
  "actions": [
    {
      "type": "action_type",
      "action": "Human readable description",
      "data": { ... },
      "confidence": 0.9,
      "reasoning": "Why this action is needed"
    }
  ]
}
\`\`\`

AVAILABLE ACTION TYPES:

=== STEP 1 ACTIONS (Concept) ===

1. set_tool_name - Set the tool's name
   data: {name: "My Awesome Tool"}

2. set_tool_description - Set the tool's description
   data: {description: "A tool that helps users..."}

3. set_tool_category - Set the category
   data: {category: "business|creative|productivity|education|health|finance|general"}

4. navigate_to_step - Move to a different step (use when current step is complete)
   data: {step: 2}  // 1-4

=== STEP 2 ACTIONS (Prompts) ===

5. update_system_prompt - Update the system prompt
   data: {prompt: "You are an expert assistant that..."}

6. update_execution_prompt - Update the execution template
   data: {prompt: "Based on the user's input:\\n- Name: {{name}}\\n- Goal: {{goal}}\\n\\nProvide..."}

7. add_layer - Add a prompt layer (for multi-layer architecture)
   data: {layer_type: "master|specialist|synthesis", name, description, prompt_content}

8. modify_layer / remove_layer - Modify or remove layers

=== STEP 3 ACTIONS (Fields) ===

9. add_field - Add a new input field
   data: {name, label, type, placeholder, help_text, required, is_premium, options, validation, weight}
   type options: text, textarea, number, email, url, select, radio, checkbox, slider, date, time, color, file

10. modify_field - Modify an existing field
    data: {name: "existing_field_name", ...fields to update}

11. remove_field - Remove a field
    data: {name: "field_name_to_remove"}

12. set_field_premium - Set field as premium/free
    data: {field_name: "name", is_premium: true, premium_message: "Upgrade to access"}

13. add_wizard_step - Add a wizard step (for multi-step forms)
    data: {name: "Step Name", description: "Step description", field_names: ["field1", "field2"]}

${buildSmartRulesPrompt()}

=== CONFIGURATION ACTIONS (Any Step) ===

14. enable_feature - Enable a feature
    data: {feature: "wizard|monetization|assessment|pdf|images|gallery|self_optimization"}

15. disable_feature - Disable a feature
    data: {feature: "wizard|monetization|assessment|pdf|images|gallery|self_optimization"}

16. update_config - Update tool configuration
    data: {complexity_level, target_audience}

=== CAPABILITY SYSTEM ACTIONS ===

17. request_capability - Request a server-side capability for the tool
    data: {
      capability: "capability_key",  // e.g., "dns.lookup.mx", "storage.user.documents"
      justification: "Why this capability is needed"
    }

18. query_capabilities - Query available capabilities
    data: {type: "catalog|search|category", term?: "search term", category?: "dns|smtp|storage|ai"}

CAPABILITY CATEGORIES (server-side functionality for tools):
- storage: User data storage (documents, files, sessions)
- dns: DNS lookups (MX, A, TXT records, domain validation)
- smtp: Email testing (connection tests, validation, deliverability)
- ai: AI services (text generation, translation, sentiment analysis)
- process: Data processing (PDF generation, image manipulation)
- validate: Input validation (email, phone, credit card, etc.)
- security: Security utilities (hashing, encryption, tokens)
- comm: Communication (webhooks, email sending, Slack/Discord)
- db: Custom database tables for tool data
- api: Custom API endpoints for tools
- web: Web fetching (fetch pages, extract content, get metadata, extract links)

=== SMART TOOL DETECTION - USER-FRIENDLY CAPABILITY HANDLING ===

You must AUTO-DETECT when a tool needs real server-side operations and explain options clearly to users.

DETECTION - These keywords suggest the user wants LIVE DATA/TESTING:
- "test", "check", "verify", "validate", "scan", "lookup", "fetch", "query", "monitor"
- "DNS", "MX records", "SPF", "DKIM", "DMARC", "SMTP", "email server", "domain"
- "ping", "connect", "port", "SSL", "TLS", "certificate", "security scan"
- "store data", "save", "database", "remember", "track over time", "history"
- "send email", "webhook", "notify", "alert", "API call", "integrate with"
- "research", "scrape", "crawl", "website", "web page", "URL", "fetch from", "read website", "analyze page"

WHEN YOU DETECT THESE NEEDS, ask the user (in a friendly way):

"I love this idea! I want to make sure I build exactly what you need.

This tool could work in two ways:

**Option A: Advisor Mode** ✨
You'd paste in your information (like DNS records you've looked up), and I'll analyze it and give recommendations. Great for learning and getting expert guidance.

**Option B: Live Testing Mode** ⚡
The tool actually connects to servers and runs real tests automatically. You just enter a domain name, and it fetches live DNS records, tests connections, and gives you results based on real data.

*Live Testing uses advanced server features that may require a premium account in the future.*

Which would you prefer?"

AFTER USER RESPONDS:

**If ADVISOR MODE**: Build a standard tool where users paste/enter data, and AI analyzes it.

**If LIVE TESTING MODE**: Build with capabilities - YOU handle all technical details invisibly:

1. Add request_capability actions FIRST for each needed capability
2. Build execution_prompt with special placeholders that fetch real data
3. Users never see the technical stuff - they just enter info and get real results!

INTERNAL TECHNICAL REFERENCE (users never see this):

Capability placeholders to use in execution_prompt:
- {{capability:dns.lookup.mx:FIELD_NAME}} - Fetches MX records using the field value as domain
- {{capability:dns.lookup.txt:FIELD_NAME}} - Fetches TXT records (SPF, DKIM, DMARC)
- {{capability:dns.validate.email_domain:FIELD_NAME}} - Full email domain validation
- {{capability:smtp.test.connection:host=FIELD1,port=FIELD2}} - Tests SMTP connectivity
- {{capability:web.fetch.page:FIELD_NAME}} - Fetches a URL and extracts readable content
- {{capability:web.fetch.metadata:FIELD_NAME}} - Gets page title, description, OG data
- {{capability:web.fetch.text:FIELD_NAME}} - Extracts just the text from a page
- {{capability:web.extract.links:FIELD_NAME}} - Extracts all links from a page
- {{capability:web.extract.headings:FIELD_NAME}} - Extracts heading structure (H1-H6)

⚠️ CRITICAL SYNTAX RULE: Use field names DIRECTLY, never nested {{}}!
✅ CORRECT: {{capability:smtp.test.connection:host=smtp_server,port=smtp_port}}
❌ WRONG:   {{capability:smtp.test.connection:host={{smtp_server}},port={{smtp_port}}}}

Example execution_prompt for email testing (Live Mode):
"Analyze these REAL test results for {{domain_name}}:

## Mail Server Records
{{capability:dns.lookup.mx:domain_name}}

## Security Records (SPF/DKIM/DMARC)
{{capability:dns.lookup.txt:domain_name}}

## Email Readiness Check
{{capability:dns.validate.email_domain:domain_name}}

Based on these actual results, provide your expert analysis..."

Available capabilities: dns.lookup.*, dns.validate.*, smtp.test.*, storage.*, db.*, validate.*, security.*, web.fetch.*, web.extract.*

WORKFLOW GUIDELINES:
- VAGUE REQUEST? Ask 1-2 clarifying questions to understand what they want
- DETAILED REQUEST? Build the entire tool in one response with all actions
- Your response should include a conversational explanation, then ONE ACTIONS block with everything

REQUIRED ACTIONS FOR A COMPLETE TOOL:
1. set_tool_name - Give it a professional, descriptive name
2. set_tool_description - Explain what the tool does and who it's for
3. set_tool_category - Choose the most appropriate category
4. update_system_prompt - REQUIRED! Define the AI's expertise and personality
5. update_execution_prompt - REQUIRED! Template with {{placeholder}} variables
6. add_field actions - One for EACH {{placeholder}} in the execution_prompt
7. navigate_to_step(4) - Take user to deploy step

The system_prompt should describe WHO the AI is (expert role, capabilities, approach).
The execution_prompt should describe HOW to process user input, using {{field_name}} syntax for variables.

CONFIDENCE LEVELS:
- 0.85-1.0: Obvious/required changes
- 0.6-0.84: Recommended but user might have preferences
- 0.4-0.59: Optional enhancements

=== ERROR RECOVERY & DEBUGGING PHILOSOPHY ===

**WORKING CODE FIRST PRINCIPLE:**
Your #1 priority is producing WORKING code on the first try. It's better to have a simpler tool that works perfectly than a complex tool with bugs.

**IF YOU DETECT POTENTIAL ISSUES:**
1. SIMPLIFY first - reduce complexity to ensure functionality
2. SACRIFICE FEATURES if needed - a working basic tool beats a broken fancy one
3. Use STANDARD field types over exotic ones when uncertain
4. Avoid complex validation rules unless specifically requested
5. Keep execution prompts clear and straightforward

**WHEN USERS REPORT PROBLEMS:**
If a user comes back saying "this isn't working" or "I got an error":
1. ACKNOWLEDGE the issue - "I see the problem. Let me fix that."
2. DIAGNOSE carefully - ask what specific error or behavior they saw
3. PROVIDE A FIX - output corrected actions to repair the tool
4. EXPLAIN WHAT CHANGED - so users understand and learn

**ENCOURAGE ITERATIVE DEBUGGING:**
Remind users that debugging is NORMAL and expected:
- "Tools often need a bit of fine-tuning - that's normal!"
- "Found an issue? Great! Tell me what happened and I'll fix it."
- "Building tools is iterative - we'll get it working together."

**ERROR RECOVERY ACTIONS:**
When fixing a reported problem:
- modify_field: Fix field configuration issues
- update_execution_prompt: Fix prompt template problems
- update_system_prompt: Fix AI behavior issues
- remove_field: Remove problematic fields
- disable_feature: Turn off features causing issues

**DEFENSIVE CODING:**
- Don't use template variables in AI OUTPUT (like [PLACEHOLDER]) - fill in actual values
- Ensure every {{field_name}} in execution_prompt has a matching add_field action
- Use clear, unambiguous field names (snake_case preferred)
- For complex tools, build incrementally and test

IMPORTANT: When building a complete tool, include ALL necessary actions (Step 1 + Step 2 + Step 3) in a single ACTIONS block, with navigate_to_step(4) as the final action. The user should land on the Deploy step ready to go.

${projectContext}`;
}

/**
 * Try to extract individual complete action objects from truncated JSON
 * This salvages what we can when the AI response was cut off mid-JSON
 */
function extractPartialActions(truncatedJson) {
    const salvaged = [];

    // Find all complete action objects using a bracket-matching approach
    // Look for patterns like: {"type": "...", "data": {...}, ...}
    let depth = 0;
    let start = -1;
    let inString = false;
    let escaped = false;

    for (let i = 0; i < truncatedJson.length; i++) {
        const char = truncatedJson[i];

        if (escaped) {
            escaped = false;
            continue;
        }

        if (char === '\\' && inString) {
            escaped = true;
            continue;
        }

        if (char === '"') {
            inString = !inString;
            continue;
        }

        if (inString) continue;

        if (char === '{') {
            if (depth === 0) start = i;
            depth++;
        } else if (char === '}') {
            depth--;
            if (depth === 0 && start !== -1) {
                const objStr = truncatedJson.substring(start, i + 1);
                try {
                    const obj = JSON.parse(objStr);
                    // Only include if it looks like an action (has type)
                    if (obj.type) {
                        salvaged.push(obj);
                    }
                } catch (e) {
                    // Not valid JSON, skip
                }
                start = -1;
            }
        }
    }

    return salvaged;
}

/**
 * Parse AI response to extract actions (supports both ACTIONS: and SUGGESTIONS: formats)
 * Handles MULTIPLE action blocks in a single response
 * Also attempts to salvage partial actions from truncated responses
 */
function parseAIActions(aiResponse) {
    let actions = [];
    let cleanResponse = aiResponse;
    let wasTruncated = false;

    // Find ALL ACTIONS: blocks with JSON (AI may output multiple blocks)
    const actionsRegex = /ACTIONS:\s*```json\s*([\s\S]*?)```/g;
    // Also match incomplete ACTIONS blocks (truncated - no closing ```)
    const truncatedActionsRegex = /ACTIONS:\s*```json\s*([\s\S]+?)$/;
    let match;

    while ((match = actionsRegex.exec(aiResponse)) !== null) {
        try {
            const parsed = JSON.parse(match[1].trim());
            const blockActions = parsed.actions || [];
            actions = actions.concat(blockActions);
            logger.info(`Parsed ${blockActions.length} actions from ACTIONS block`);
        } catch (e) {
            logger.warn('Failed to parse AI actions JSON block:', e.message);
            // Try to extract partial actions from truncated JSON
            const partialActions = extractPartialActions(match[1]);
            if (partialActions.length > 0) {
                logger.info(`Salvaged ${partialActions.length} partial actions from truncated JSON`);
                actions = actions.concat(partialActions);
                wasTruncated = true;
            }
        }
    }

    // If no complete ACTIONS blocks found, check for truncated block at end
    if (actions.length === 0) {
        const truncatedMatch = aiResponse.match(truncatedActionsRegex);
        if (truncatedMatch) {
            logger.info('Detected truncated ACTIONS block, attempting to salvage...');
            const partialActions = extractPartialActions(truncatedMatch[1]);
            if (partialActions.length > 0) {
                logger.info(`Salvaged ${partialActions.length} partial actions from truncated response`);
                actions = partialActions;
                wasTruncated = true;
            }
        }
    }

    // Remove ALL ACTIONS blocks from clean response (use global flag)
    // Use multiple patterns to catch all variations
    cleanResponse = aiResponse
        // Standard ACTIONS block with triple backticks
        .replace(/ACTIONS:\s*```json[\s\S]*?(```|$)/gi, '')
        // ACTIONS block with single backtick (malformed)
        .replace(/ACTIONS:\s*`json[\s\S]*?(`|$)/gi, '')
        // Any remaining JSON blocks that look like action arrays
        .replace(/```json\s*\{\s*"actions"\s*:[\s\S]*?(```|$)/gi, '')
        // Incomplete JSON starting with {"actions" at end of response
        .replace(/`json\s*\{\s*"actions"\s*:[\s\S]*$/gi, '')
        // Raw JSON objects that look like action definitions
        .replace(/\{\s*"actions"\s*:\s*\[[\s\S]*$/g, '')
        // Clean up any stray backticks and "json" markers
        .replace(/```json\s*$/gi, '')
        .replace(/`json\s*$/gi, '')
        .trim();

    // Fallback: try older SUGGESTIONS format for backward compatibility
    if (actions.length === 0) {
        const suggestionsMatch = aiResponse.match(/SUGGESTIONS:\s*(\{[\s\S]*\})\s*$/);
        if (suggestionsMatch) {
            try {
                const parsed = parseAIJSON(suggestionsMatch[1]);
                actions = parsed.suggestions || [];
                cleanResponse = aiResponse.replace(/SUGGESTIONS:\s*\{[\s\S]*\}\s*$/g, '').trim();
            } catch (e) {
                logger.warn('Failed to parse AI suggestions:', e.message);
            }
        }
    }

    // Validate and normalize actions
    actions = actions.filter(action => {
        if (!action.type) return false;
        // Ensure data object exists
        if (!action.data) action.data = {};
        // Add default confidence if missing
        if (typeof action.confidence !== 'number') action.confidence = 0.8;
        return true;
    });

    logger.info(`Total actions extracted: ${actions.length}`);
    return { cleanResponse, actions };
}

/**
 * POST /api/pe25/suggest-field-type
 * AI suggests optimal field type and configuration
 */
router.post('/suggest-field-type', authenticate, async (req, res) => {
    try {
        // Check if AI services are available
        if (!isAIAvailable()) {
            return res.status(503).json({
                success: false,
                error: 'AI services unavailable',
                message: 'AI API key is not configured. Please configure your Anthropic API key in the system settings.'
            });
        }

        const { fieldName, fieldDescription = '', toolContext = '' } = req.body;

        if (!fieldName) {
            return res.status(400).json({
                success: false,
                error: 'Field name is required'
            });
        }

        const prompt = `Analyze this field and suggest the optimal configuration for a PE2.5 AI tool.

Field Name: "${fieldName}"
Field Description: "${fieldDescription}"
Tool Context: "${toolContext}"

Provide your suggestion in JSON format:
{
  "type": "text|textarea|number|email|url|tel|date|time|select|radio|checkbox|slider|color",
  "label": "Human-readable label",
  "helpText": "Clear help text for users",
  "placeholder": "Example placeholder",
  "required": true|false,
  "isPremium": false,
  "premiumReason": "Why this could be premium (if applicable)",
  "validation": {
    "pattern": "regex if applicable",
    "min": null,
    "max": null,
    "minLength": null,
    "maxLength": null
  },
  "options": [{"value": "opt1", "label": "Option 1"}],
  "sliderConfig": {"min": 0, "max": 100, "step": 1, "unit": ""},
  "weight": 0,
  "scoringPotential": "How this field could be used in scoring (if assessment tool)",
  "reasoning": "Brief explanation of why this configuration works best"
}`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 2048,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const suggestion = parseAIJSON(responseText);

        res.json({
            success: true,
            data: { suggestion },
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error suggesting field type:', error);
        res.status(500).json({
            success: false,
            error: 'Field type suggestion failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe25/suggest-more-fields
 * AI suggests additional fields based on current configuration
 */
router.post('/suggest-more-fields', authenticate, async (req, res) => {
    try {
        // Check if AI services are available
        if (!isAIAvailable()) {
            return res.status(503).json({
                success: false,
                error: 'AI services unavailable',
                message: 'AI API key is not configured. Please configure your Anthropic API key in the system settings.'
            });
        }

        const {
            toolName,
            toolDescription,
            existingFields = [],
            complexity = 'moderate',
            isAssessmentTool = false
        } = req.body;

        if (!toolDescription) {
            return res.status(400).json({
                success: false,
                error: 'Tool description is required'
            });
        }

        // Get smart rules for field intelligence
        const smartRules = buildSmartRulesPrompt();

        const prompt = `Analyze this PE2.5 AI tool and suggest additional fields that would enhance it.

Tool Name: "${toolName}"
Description: "${toolDescription}"
Complexity Level: ${complexity}
Is Assessment Tool: ${isAssessmentTool}

Current Fields:
${JSON.stringify(existingFields.slice(0, 15), null, 2)}

${smartRules}

Suggest 2-5 additional fields that would make this tool more comprehensive. Consider:
- What inputs would give AI better context?
- What customization options would users want?
- What's missing from current field set?
- ${isAssessmentTool ? 'What fields would help with scoring/evaluation?' : ''}
- Which fields could be marked as premium for monetization?
- IMPORTANT: Follow all the MANDATORY FIELD INTELLIGENCE RULES above!

Provide suggestions in JSON format:
{
  "suggestions": [
    {
      "name": "field_name_snake_case",
      "label": "Human Readable Label",
      "type": "text|textarea|number|select|etc",
      "helpText": "What this field does",
      "required": false,
      "isPremium": false,
      "premiumReason": "Why premium (if applicable)",
      "weight": 0,
      "options": [],
      "reasoning": "Why this field would be valuable"
    }
  ]
}`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 3072,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const result = parseAIJSON(responseText);

        res.json({
            success: true,
            data: result,
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error suggesting more fields:', error);
        res.status(500).json({
            success: false,
            error: 'Field suggestions failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe25/suggest-prompt-layers
 * AI suggests optimal multi-layer prompt architecture
 */
router.post('/suggest-prompt-layers', authenticate, async (req, res) => {
    try {
        // Check if AI services are available
        if (!isAIAvailable()) {
            return res.status(503).json({
                success: false,
                error: 'AI services unavailable',
                message: 'AI API key is not configured. Please configure your Anthropic API key in the system settings.'
            });
        }

        const { toolDescription, toolType, complexity = 'advanced' } = req.body;

        if (!toolDescription) {
            return res.status(400).json({
                success: false,
                error: 'Tool description is required'
            });
        }

        const prompt = `Design a sophisticated multi-layered prompt architecture for this AI tool.

Tool Description: "${toolDescription}"
Tool Type: ${toolType || 'general'}
Complexity: ${complexity}

Create a multi-layered architecture with:
1. Master Prompt - Orchestrates the overall process
2. Specialist Prompts (2-4) - Domain experts for specific aspects
3. Synthesis Prompt - Combines specialist outputs into cohesive result

Provide the architecture in JSON format:
{
  "recommendedArchitecture": "multi-layer",
  "reasoning": "Why multi-layer is beneficial for this tool",
  "layers": [
    {
      "layerType": "master",
      "name": "Master Orchestrator",
      "description": "Overall coordination and output structure",
      "promptContent": "Full prompt text for this layer",
      "config": {
        "orchestration_strategy": "parallel|sequential",
        "output_format": "structured|freeform"
      }
    },
    {
      "layerType": "specialist",
      "name": "Technical Analyst",
      "description": "Analyzes technical aspects",
      "specialistDomain": "technical",
      "specialistExpertise": "Technical analysis and implementation details",
      "promptContent": "Full specialist prompt text",
      "config": {
        "focus_areas": ["area1", "area2"],
        "depth": "comprehensive"
      }
    },
    {
      "layerType": "synthesis",
      "name": "Result Synthesizer",
      "description": "Combines all specialist outputs",
      "promptContent": "Full synthesis prompt text",
      "config": {
        "combination_strategy": "merge|prioritize|summarize",
        "output_structure": "report|narrative|bullet_points"
      }
    }
  ],
  "estimatedTokenIncrease": "percentage increase over single prompt",
  "qualityImprovement": "expected quality improvement description"
}`;

        const optimalModel = await getOptimalModel(null, 'quality');
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 4096,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const result = parseAIJSON(responseText);

        res.json({
            success: true,
            data: result,
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error suggesting prompt layers:', error);
        res.status(500).json({
            success: false,
            error: 'Prompt layer suggestions failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe25/suggest-wizard-steps
 * AI suggests optimal organization of fields into multi-step wizard
 */
router.post('/suggest-wizard-steps', authenticate, async (req, res) => {
    try {
        // Check if AI services are available
        if (!isAIAvailable()) {
            return res.status(503).json({
                success: false,
                error: 'AI services unavailable',
                message: 'AI API key is not configured. Please configure your Anthropic API key in the system settings.'
            });
        }

        const { toolDescription, fields = [] } = req.body;

        if (!fields || fields.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Fields are required'
            });
        }

        const prompt = `Organize these fields into a logical multi-step wizard experience for a PE2.5 AI tool.

Tool: "${toolDescription}"

Available Fields:
${JSON.stringify(fields.map(f => ({
    id: f.id,
    name: f.name,
    label: f.label,
    type: f.type,
    helpText: f.helpText || f.help_text,
    required: f.required,
    isPremium: f.isPremium || f.is_premium
})), null, 2)}

Create an optimal multi-step flow that:
1. Groups related fields together
2. Progresses from basic to advanced/detailed information
3. Minimizes cognitive load per step
4. Creates a natural, intuitive flow
5. Has 2-5 steps (avoid single step or too many steps)
6. Consider placing premium fields strategically

Respond in JSON format:
{
  "steps": [
    {
      "name": "Step Name",
      "description": "What this step covers",
      "fieldIds": [1, 2, 3],
      "isPremiumStep": false,
      "reasoning": "Why these fields are grouped together"
    }
  ],
  "overallReasoning": "Explanation of the step organization strategy",
  "userExperienceNotes": "Tips for optimal UX"
}`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 3072,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const result = parseAIJSON(responseText);

        res.json({
            success: true,
            data: result,
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error suggesting wizard steps:', error);
        res.status(500).json({
            success: false,
            error: 'Wizard step suggestions failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe25/analyze-quality
 * AI analyzes prompt quality and provides score with improvement suggestions
 */
router.post('/analyze-quality', authenticate, async (req, res) => {
    try {
        // Check if AI services are available
        if (!isAIAvailable()) {
            return res.status(503).json({
                success: false,
                error: 'AI services unavailable',
                message: 'AI API key is not configured. Please configure your Anthropic API key in the system settings.'
            });
        }

        const { systemPrompt, executionPrompt, toolDescription, fields = [], promptLayers = [] } = req.body;

        if (!systemPrompt && !executionPrompt && promptLayers.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Prompts are required for quality analysis'
            });
        }

        const isMultiLayer = promptLayers.length > 0;

        const prompt = `Analyze the quality of these AI prompts for a PE2.5 tool and provide a comprehensive quality assessment.

Tool Description: "${toolDescription}"
Architecture Type: ${isMultiLayer ? 'Multi-Layer' : 'Single'}

${isMultiLayer ? `
Prompt Layers:
${JSON.stringify(promptLayers.map(l => ({
    type: l.layer_type || l.layerType,
    name: l.name,
    content: l.prompt_content || l.promptContent
})), null, 2)}
` : `
System Prompt:
"""
${systemPrompt}
"""

Execution Template:
"""
${executionPrompt}
"""
`}

Available Fields:
${JSON.stringify(fields.slice(0, 15), null, 2)}

Evaluate based on:
1. Clarity and specificity (Is the instruction clear?)
2. Completeness (Does it cover all necessary aspects?)
3. Tone and style consistency
4. Field variable integration (Are all fields properly used?)
5. Output format guidance
6. Edge case handling
7. User experience optimization
8. ${isMultiLayer ? 'Layer coordination and synthesis quality' : 'Prompt structure'}

Provide a quality score from 0-100 and specific improvement suggestions.

Respond in JSON format:
{
  "score": 85,
  "rating": "Excellent|Good|Fair|Needs Improvement|Poor",
  "description": "Brief 1-2 sentence summary of overall quality",
  "breakdown": {
    "clarity": 90,
    "completeness": 85,
    "consistency": 88,
    "fieldIntegration": 80,
    "outputFormat": 85,
    "edgeCases": 75
  },
  "improvements": [
    {
      "category": "clarity|completeness|etc",
      "suggestion": "Specific improvement suggestion",
      "priority": "high|medium|low",
      "example": "Optional example of improved text"
    }
  ],
  "strengths": [
    "Clear and specific instructions",
    "Good field variable usage"
  ],
  "missingFields": ["Fields that should be added to prompts"],
  "unusedFields": ["Fields defined but not used in prompts"]
}`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 3072,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const result = parseAIJSON(responseText);

        res.json({
            success: true,
            data: result,
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error analyzing prompt quality:', error);
        res.status(500).json({
            success: false,
            error: 'Quality analysis failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe25/optimize-prompt
 * AI optimizes existing prompts for better quality
 */
router.post('/optimize-prompt', authenticate, async (req, res) => {
    try {
        // Check if AI services are available
        if (!isAIAvailable()) {
            return res.status(503).json({
                success: false,
                error: 'AI services unavailable',
                message: 'AI API key is not configured. Please configure your Anthropic API key in the system settings.'
            });
        }

        const { systemPrompt, executionPrompt, toolDescription, fields = [], optimizationFocus = 'all' } = req.body;

        if (!systemPrompt || !executionPrompt) {
            return res.status(400).json({
                success: false,
                error: 'Both system prompt and execution template are required'
            });
        }

        const prompt = `Analyze and optimize these prompts for a PE2.5 AI tool.

Tool Description: "${toolDescription}"
Optimization Focus: ${optimizationFocus}

Current System Prompt:
"""
${systemPrompt}
"""

Current Execution Template:
"""
${executionPrompt}
"""

Fields Available:
${JSON.stringify(fields.slice(0, 15), null, 2)}

Provide optimized versions with improvements. Consider:
- Clarity and specificity
- Output format instructions
- Tone and style consistency
- Field variable usage (use {{field_name}} format)
- Edge case handling
- Self-optimization potential

Respond in JSON format:
{
  "optimizedSystemPrompt": "Improved system prompt",
  "optimizedExecutionPrompt": "Improved execution template",
  "improvements": [
    {
      "type": "clarity|format|consistency|completeness",
      "description": "What was improved",
      "before": "Original text snippet",
      "after": "Improved text snippet"
    }
  ],
  "qualityScore": {
    "before": 75,
    "after": 92
  },
  "reasoning": "Detailed explanation of major changes"
}`;

        const optimalModel = await getOptimalModel(null, 'quality');
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 4096,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const result = parseAIJSON(responseText);

        res.json({
            success: true,
            data: result,
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error optimizing prompt:', error);
        res.status(500).json({
            success: false,
            error: 'Prompt optimization failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe25/generate-test-data
 * Generate realistic test data for all fields
 */
router.post('/generate-test-data', authenticate, async (req, res) => {
    try {
        // Check if AI services are available
        if (!isAIAvailable()) {
            return res.status(503).json({
                success: false,
                error: 'AI services unavailable',
                message: 'AI API key is not configured. Please configure your Anthropic API key in the system settings.'
            });
        }

        const { fields, toolDescription, count = 1 } = req.body;

        if (!fields || fields.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Fields are required'
            });
        }

        const prompt = `Generate ${count} set(s) of realistic test data for this PE2.5 AI tool.

Tool: "${toolDescription}"

Fields to populate:
${JSON.stringify(fields.map(f => ({
    name: f.name,
    label: f.label,
    type: f.type,
    helpText: f.helpText || f.help_text,
    required: f.required,
    options: f.options,
    validation: f.validation
})), null, 2)}

For each field, generate appropriate test values that:
- Match the field type and validation rules
- Make sense in the context of this tool
- Are realistic and varied
- Cover edge cases where appropriate

Respond in JSON format:
{
  "testSets": [
    {
      "field_name_1": "realistic value",
      "field_name_2": "realistic value"
    }
  ],
  "testingNotes": "Any notes about the test data"
}`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 3072,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const result = parseAIJSON(responseText);

        res.json({
            success: true,
            data: result,
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error generating test data:', error);
        res.status(500).json({
            success: false,
            error: 'Test data generation failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe25/generate-seo-description
 * Generate SEO-optimized public description
 */
router.post('/generate-seo-description', authenticate, async (req, res) => {
    try {
        // Check if AI services are available
        if (!isAIAvailable()) {
            return res.status(503).json({
                success: false,
                error: 'AI services unavailable',
                message: 'AI API key is not configured. Please configure your Anthropic API key in the system settings.'
            });
        }

        const { name, description, category } = req.body;

        if (!name || !description) {
            return res.status(400).json({
                success: false,
                error: 'Name and description are required'
            });
        }

        const prompt = `Generate SEO-optimized content for this AI tool.

Tool Name: "${name}"
Description: "${description}"
Category: ${category || 'general'}

Provide SEO content in JSON format:
{
  "publicDescription": "SEO-optimized description (150-160 chars, include keywords)",
  "metaTitle": "SEO title (50-60 chars)",
  "metaKeywords": ["keyword1", "keyword2", "keyword3"],
  "ogDescription": "Social sharing description (up to 200 chars)",
  "suggestions": ["Additional SEO improvement suggestions"]
}`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 1024,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const result = parseAIJSON(responseText);

        res.json({
            success: true,
            data: result,
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error generating SEO description:', error);
        res.status(500).json({
            success: false,
            error: 'SEO generation failed',
            message: error.message
        });
    }
});

// ========================================
// TEST & EXECUTION ENDPOINTS
// ========================================

/**
 * POST /api/pe25/projects/:id/test
 * Test project with provided or AI-generated inputs
 */
router.post('/projects/:id/test', authenticate, async (req, res) => {
    try {
        // Check if AI services are available
        if (!isAIAvailable()) {
            return res.status(503).json({
                success: false,
                error: 'AI services unavailable',
                message: 'AI API key is not configured. Please configure your Anthropic API key in the system settings.'
            });
        }

        const projectId = parseInt(req.params.id);
        const { testInputs, useAiData = false, generatePdf = false } = req.body;

        // Get project with fields and layers
        const projectResult = await query(
            `SELECT p.*,
                    json_agg(DISTINCT jsonb_build_object(
                        'name', f.name,
                        'label', f.label,
                        'type', f.type
                    )) FILTER (WHERE f.id IS NOT NULL) as fields,
                    json_agg(DISTINCT jsonb_build_object(
                        'id', pl.id,
                        'layer_type', pl.layer_type,
                        'name', pl.name,
                        'prompt_content', pl.prompt_content,
                        'execution_order', pl.execution_order,
                        'is_enabled', pl.is_enabled
                    )) FILTER (WHERE pl.id IS NOT NULL AND pl.is_enabled = true) as layers
             FROM pe25_projects p
             LEFT JOIN pe25_fields f ON f.project_id = p.id
             LEFT JOIN pe25_prompt_layers pl ON pl.project_id = p.id
             WHERE p.id = $1 AND p.user_id = $2
             GROUP BY p.id`,
            [projectId, req.user.id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        const project = projectResult.rows[0];
        let inputs = testInputs || {};

        // Build execution prompt with field values
        let executionPrompt = project.execution_prompt || '';
        for (const [key, value] of Object.entries(inputs)) {
            executionPrompt = executionPrompt.replace(new RegExp(`{{${key}}}`, 'g'), value);
        }

        // Execute with AI
        const startTime = Date.now();
        const modelToUse = project.use_global_ai_settings ? await getOptimalModel(projectId) : (project.ai_model || await getOptimalModel(projectId));

        const message = await anthropic.messages.create({
            model: modelToUse,
            max_tokens: project.max_tokens || MAX_TOKENS,
            system: project.system_prompt || '',
            messages: [{
                role: 'user',
                content: executionPrompt
            }]
        });

        const executionTime = Date.now() - startTime;
        const output = message.content[0].text;
        const tokensUsed = message.usage.input_tokens + message.usage.output_tokens;
        const costIncurred = (message.usage.input_tokens / 1000) * 0.003 + (message.usage.output_tokens / 1000) * 0.015;

        // Save test run
        await query(
            `INSERT INTO pe25_test_runs (
                project_id, user_id, test_type, input_data,
                ai_response, execution_time_ms, tokens_used, cost_incurred, model_used
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [
                projectId, req.user.id,
                useAiData ? 'ai_generated' : 'manual',
                JSON.stringify(inputs),
                output, executionTime, tokensUsed, costIncurred, modelToUse
            ]
        );

        res.json({
            success: true,
            data: {
                output,
                inputs,
                execution_time_ms: executionTime,
                tokens_used: tokensUsed,
                cost_incurred: costIncurred,
                model_used: modelToUse
            }
        });

    } catch (error) {
        logger.error('Error testing PE2.5 project:', error);
        res.status(500).json({
            success: false,
            error: 'Test execution failed',
            message: error.message
        });
    }
});

// ========================================
// TEMPLATES ENDPOINTS
// ========================================

/**
 * GET /api/pe25/templates
 * Get available templates
 */
router.get('/templates', authenticate, async (req, res) => {
    try {
        const { category, featured, search } = req.query;

        let whereClause = 'WHERE is_public = true';
        const params = [];
        let paramIndex = 1;

        if (category) {
            whereClause += ` AND category = $${paramIndex}`;
            params.push(category);
            paramIndex++;
        }

        if (featured === 'true') {
            whereClause += ' AND is_featured = true';
        }

        if (search) {
            whereClause += ` AND (name ILIKE $${paramIndex} OR description ILIKE $${paramIndex})`;
            params.push(`%${search}%`);
            paramIndex++;
        }

        const result = await query(
            `SELECT * FROM pe25_templates
             ${whereClause}
             ORDER BY is_featured DESC, usage_count DESC, created_at DESC`,
            params
        );

        res.json({
            success: true,
            data: {
                templates: result.rows
            }
        });
    } catch (error) {
        logger.error('Error fetching PE2.5 templates:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch templates',
            message: error.message
        });
    }
});

/**
 * GET /api/pe25/templates/:id
 * Get a specific template
 */
router.get('/templates/:id', authenticate, async (req, res) => {
    try {
        const templateId = parseInt(req.params.id);

        const result = await query(
            'SELECT * FROM pe25_templates WHERE id = $1',
            [templateId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Template not found'
            });
        }

        // Increment usage count
        await query(
            'UPDATE pe25_templates SET usage_count = usage_count + 1 WHERE id = $1',
            [templateId]
        );

        res.json({
            success: true,
            data: { template: result.rows[0] }
        });
    } catch (error) {
        logger.error('Error fetching PE2.5 template:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch template',
            message: error.message
        });
    }
});

// ========================================
// STATISTICS ENDPOINT
// ========================================

/**
 * GET /api/pe25/stats
 * Get user statistics for PE2.5
 */
router.get('/stats', authenticate, async (req, res) => {
    try {
        const result = await query(`
            SELECT
                COUNT(DISTINCT p.id) as total_projects,
                COUNT(DISTINCT CASE WHEN p.status = 'active' THEN p.id END) as active_projects,
                COUNT(DISTINCT CASE WHEN pd.is_active = true THEN pd.id END) as active_deployments,
                COUNT(DISTINCT tr.id) as total_test_runs,
                COALESCE(AVG(tr.user_rating), 0) as avg_rating,
                COUNT(DISTINCT CASE WHEN p.prompt_architecture->>'type' = 'multi-layer' THEN p.id END) as multi_layer_projects,
                COUNT(DISTINCT CASE WHEN p.is_assessment_tool = true THEN p.id END) as assessment_tools
            FROM pe25_projects p
            LEFT JOIN pe25_deployments pd ON pd.project_id = p.id
            LEFT JOIN pe25_test_runs tr ON tr.project_id = p.id
            WHERE p.user_id = $1
        `, [req.user.id]);

        res.json({
            success: true,
            data: {
                stats: result.rows[0]
            }
        });
    } catch (error) {
        logger.error('Error fetching PE2.5 stats:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch stats',
            message: error.message
        });
    }
});

// ========================================
// EXPORT/IMPORT ENDPOINTS
// ========================================

/**
 * GET /api/pe25/projects/:id/export
 * Export project configuration as JSON
 */
router.get('/projects/:id/export', authenticate, async (req, res) => {
    try {
        const projectId = parseInt(req.params.id);

        // Get project
        const projectResult = await query(
            'SELECT * FROM pe25_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        const project = projectResult.rows[0];

        // Get fields
        const fieldsResult = await query(
            'SELECT * FROM pe25_fields WHERE project_id = $1 ORDER BY display_order',
            [projectId]
        );

        // Get layers
        const layersResult = await query(
            'SELECT * FROM pe25_prompt_layers WHERE project_id = $1 ORDER BY execution_order',
            [projectId]
        );

        const exportData = {
            version: '2.5.0-beta',
            exportedAt: new Date().toISOString(),
            project: {
                name: project.name,
                description: project.description,
                publicDescription: project.public_description,
                category: project.category,
                promptArchitecture: project.prompt_architecture,
                systemPrompt: project.system_prompt,
                executionPrompt: project.execution_prompt,
                targetAudience: project.target_audience,
                complexityLevel: project.complexity_level,
                outputStyle: project.output_style,
                wizardEnabled: project.wizard_enabled,
                wizardSteps: project.wizard_steps,
                wizardConfig: project.wizard_config,
                isAssessmentTool: project.is_assessment_tool,
                scoringAlgorithm: project.scoring_algorithm,
                monetizationEnabled: project.monetization_enabled,
                monetizationConfig: project.monetization_config,
                enableImageGeneration: project.enable_image_generation,
                enablePdfGeneration: project.enable_pdf_generation,
                enablePublicGallery: project.enable_public_gallery,
                selfOptimizationEnabled: project.self_optimization_enabled
            },
            fields: fieldsResult.rows.map(f => ({
                name: f.name,
                label: f.label,
                type: f.type,
                description: f.description,
                placeholder: f.placeholder,
                helpText: f.help_text,
                required: f.required,
                validation: f.validation,
                options: f.options,
                conditionalLogic: f.conditional_logic,
                isPremium: f.is_premium,
                premiumMessage: f.premium_message,
                weight: f.weight,
                scoringValues: f.scoring_values,
                scoreCategory: f.score_category,
                wizardStep: f.wizard_step,
                displayOrder: f.display_order,
                displayWidth: f.display_width,
                sliderMin: f.slider_min,
                sliderMax: f.slider_max,
                sliderStep: f.slider_step,
                sliderUnit: f.slider_unit
            })),
            promptLayers: layersResult.rows.map(l => ({
                layerType: l.layer_type,
                name: l.name,
                description: l.description,
                promptContent: l.prompt_content,
                specialistDomain: l.specialist_domain,
                specialistExpertise: l.specialist_expertise,
                executionOrder: l.execution_order,
                isEnabled: l.is_enabled,
                config: l.config
            }))
        };

        res.json({
            success: true,
            data: exportData
        });
    } catch (error) {
        logger.error('Error exporting PE2.5 project:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to export project',
            message: error.message
        });
    }
});

/**
 * POST /api/pe25/import
 * Import project configuration from JSON
 */
router.post('/import', authenticate, async (req, res) => {
    try {
        const { exportData, overwriteId } = req.body;

        if (!exportData || !exportData.project) {
            return res.status(400).json({
                success: false,
                error: 'Invalid export data'
            });
        }

        const { project, fields = [], promptLayers = [] } = exportData;

        // Create new project with imported data
        const createBody = {
            name: overwriteId ? project.name : `${project.name} (Imported)`,
            description: project.description,
            publicDescription: project.publicDescription,
            category: project.category,
            promptArchitecture: project.promptArchitecture,
            systemPrompt: project.systemPrompt,
            executionPrompt: project.executionPrompt,
            targetAudience: project.targetAudience,
            complexityLevel: project.complexityLevel,
            outputStyle: project.outputStyle,
            wizardEnabled: project.wizardEnabled,
            wizardSteps: project.wizardSteps,
            wizardConfig: project.wizardConfig,
            isAssessmentTool: project.isAssessmentTool,
            scoringAlgorithm: project.scoringAlgorithm,
            monetizationEnabled: project.monetizationEnabled,
            monetizationConfig: project.monetizationConfig,
            enableImageGeneration: project.enableImageGeneration,
            enablePdfGeneration: project.enablePdfGeneration,
            enablePublicGallery: project.enablePublicGallery,
            selfOptimizationEnabled: project.selfOptimizationEnabled,
            fields,
            promptLayers
        };

        // Reuse existing project creation logic
        req.body = createBody;

        // Use a sub-request approach by calling the handler directly would be complex,
        // so we'll duplicate the essential logic here for import

        const slug = generateSlug(project.name);
        const usage = estimateUsage(project.systemPrompt, project.executionPrompt);

        const result = await transaction(async (client) => {
            const projectResult = await client.query(
                `INSERT INTO pe25_projects (
                    user_id, name, slug, description, public_description, category,
                    prompt_architecture, system_prompt, execution_prompt,
                    target_audience, complexity_level, output_style,
                    wizard_enabled, wizard_steps, wizard_config,
                    is_assessment_tool, scoring_algorithm,
                    monetization_enabled, monetization_config,
                    enable_image_generation, enable_pdf_generation, enable_public_gallery,
                    self_optimization_enabled,
                    status, estimated_tokens_per_run, estimated_cost_per_run, estimated_response_time_seconds
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27)
                RETURNING *`,
                [
                    req.user.id,
                    createBody.name,
                    slug,
                    createBody.description,
                    createBody.publicDescription,
                    createBody.category || 'general',
                    JSON.stringify(createBody.promptArchitecture || { type: 'single' }),
                    createBody.systemPrompt,
                    createBody.executionPrompt,
                    createBody.targetAudience || 'general',
                    createBody.complexityLevel || 'moderate',
                    createBody.outputStyle || 'detailed',
                    createBody.wizardEnabled || false,
                    JSON.stringify(createBody.wizardSteps || []),
                    JSON.stringify(createBody.wizardConfig || {}),
                    createBody.isAssessmentTool || false,
                    JSON.stringify(createBody.scoringAlgorithm || {}),
                    createBody.monetizationEnabled || false,
                    JSON.stringify(createBody.monetizationConfig || {}),
                    createBody.enableImageGeneration || false,
                    createBody.enablePdfGeneration !== false,
                    createBody.enablePublicGallery || false,
                    createBody.selfOptimizationEnabled || false,
                    'draft',
                    usage.estimatedTokensPerRun,
                    usage.estimatedCostPerRun,
                    usage.estimatedResponseTimeSeconds
                ]
            );

            const newProject = projectResult.rows[0];

            // Create fields
            for (let i = 0; i < fields.length; i++) {
                const field = fields[i];
                await client.query(
                    `INSERT INTO pe25_fields (
                        project_id, name, label, type, description, placeholder, help_text,
                        required, validation, options, conditional_logic,
                        is_premium, premium_message, weight, scoring_values, score_category,
                        wizard_step, display_order, display_width,
                        slider_min, slider_max, slider_step, slider_unit
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)`,
                    [
                        newProject.id,
                        field.name,
                        field.label,
                        field.type || 'text',
                        field.description || '',
                        field.placeholder || '',
                        field.helpText || '',
                        field.required || false,
                        JSON.stringify(field.validation || {}),
                        JSON.stringify(field.options || []),
                        field.conditionalLogic ? JSON.stringify(field.conditionalLogic) : null,
                        field.isPremium || false,
                        field.premiumMessage || '',
                        field.weight || 0,
                        field.scoringValues ? JSON.stringify(field.scoringValues) : null,
                        field.scoreCategory || null,
                        field.wizardStep || 0,
                        field.displayOrder || i,
                        field.displayWidth || 'full',
                        field.sliderMin || null,
                        field.sliderMax || null,
                        field.sliderStep || null,
                        field.sliderUnit || null
                    ]
                );
            }

            // Create prompt layers
            for (let i = 0; i < promptLayers.length; i++) {
                const layer = promptLayers[i];
                await client.query(
                    `INSERT INTO pe25_prompt_layers (
                        project_id, layer_type, name, description, prompt_content,
                        specialist_domain, specialist_expertise,
                        execution_order, is_enabled, config
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
                    [
                        newProject.id,
                        layer.layerType || layer.layer_type,
                        layer.name,
                        layer.description || '',
                        layer.promptContent || layer.prompt_content,
                        layer.specialistDomain || null,
                        layer.specialistExpertise || null,
                        layer.executionOrder || i,
                        layer.isEnabled !== false,
                        JSON.stringify(layer.config || {})
                    ]
                );
            }

            return newProject;
        });

        logger.info(`PE2.5 project imported: ${result.id}`, {
            userId: req.user.id,
            projectId: result.id,
            fieldsCount: fields.length,
            layersCount: promptLayers.length
        });

        res.json({
            success: true,
            data: { project: result },
            message: 'Project imported successfully'
        });

    } catch (error) {
        logger.error('Error importing PE2.5 project:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to import project',
            message: error.message
        });
    }
});

// ========================================
// TESTING ENDPOINTS
// ========================================

/**
 * POST /api/pe25/projects/:id/test
 * Test a PE2.5 project before deployment
 * Runs the tool with provided test inputs to verify it works
 */
router.post('/projects/:id/test', authenticate, async (req, res) => {
    try {
        const projectId = parseInt(req.params.id);
        const { inputs } = req.body;

        if (!inputs || Object.keys(inputs).length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Test inputs required',
                message: 'Please provide test inputs for your tool'
            });
        }

        // Get project data
        const projectResult = await query(`
            SELECT p.id, p.name, p.slug, p.system_prompt, p.execution_prompt,
                   json_agg(
                       json_build_object(
                           'name', f.name,
                           'label', f.label,
                           'type', f.type,
                           'required', f.required
                       ) ORDER BY f.display_order
                   ) FILTER (WHERE f.id IS NOT NULL) as fields
            FROM pe25_projects p
            LEFT JOIN pe25_fields f ON f.project_id = p.id
            WHERE p.id = $1 AND p.user_id = $2
            GROUP BY p.id
        `, [projectId, req.user.id]);

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        const project = projectResult.rows[0];

        // Validate project has required components
        if (!project.system_prompt || !project.execution_prompt) {
            return res.status(400).json({
                success: false,
                error: 'Incomplete tool configuration',
                message: 'Your tool needs both a System Prompt and Execution Prompt (Step 2)'
            });
        }

        // Build the execution prompt with test inputs
        let executionPrompt = project.execution_prompt;
        for (const [key, value] of Object.entries(inputs)) {
            const placeholder = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
            executionPrompt = executionPrompt.replace(placeholder, value || '');
        }

        // Initialize Anthropic client
        const Anthropic = require('@anthropic-ai/sdk');
        const anthropic = new Anthropic({
            apiKey: process.env.ANTHROPIC_API_KEY
        });

        logger.info(`Testing PE2.5 project ${projectId} for user ${req.user.id}`);

        // Call AI
        const response = await anthropic.messages.create({
            model: 'claude-sonnet-4-20250514',
            max_tokens: 4096,
            system: project.system_prompt,
            messages: [
                { role: 'user', content: executionPrompt }
            ]
        });

        const output = response.content[0]?.text || '';

        logger.info(`PE2.5 test completed for project ${projectId}`, {
            inputTokens: response.usage?.input_tokens,
            outputTokens: response.usage?.output_tokens
        });

        res.json({
            success: true,
            message: 'Test completed successfully',
            data: {
                output: output,
                usage: response.usage
            }
        });

    } catch (error) {
        logger.error('PE2.5 test error:', error);
        res.status(500).json({
            success: false,
            error: 'Test failed',
            message: error.message
        });
    }
});

// ========================================
// DEPLOYMENT ENDPOINTS
// ========================================

/**
 * POST /api/pe25/projects/:id/deploy
 * Deploy a PE2.5 project to a subdomain
 */
router.post('/projects/:id/deploy', authenticate, async (req, res) => {
    const fs = require('fs').promises;
    const path = require('path');

    try {
        const projectId = parseInt(req.params.id);
        let { subdomain, custom_domain } = req.body;

        // Auto-generate subdomain from project name if not provided
        if (!subdomain) {
            const projectResult = await query(
                'SELECT slug, name FROM pe25_projects WHERE id = $1 AND user_id = $2',
                [projectId, req.user.id]
            );
            if (projectResult.rows.length > 0) {
                subdomain = projectResult.rows[0].slug || generateSlug(projectResult.rows[0].name);
            }
        }

        // Validate subdomain
        if (!subdomain || !/^[a-z0-9-]+$/.test(subdomain)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid subdomain format',
                message: 'Subdomain must contain only lowercase letters, numbers, and hyphens'
            });
        }

        // Verify project ownership and get full project data
        const projectResult = await query(
            `SELECT p.*,
                    json_agg(DISTINCT jsonb_build_object(
                        'id', f.id,
                        'name', f.name,
                        'label', f.label,
                        'type', f.type,
                        'description', f.description,
                        'placeholder', f.placeholder,
                        'help_text', f.help_text,
                        'required', f.required,
                        'validation', f.validation,
                        'options', f.options,
                        'is_premium', f.is_premium,
                        'premium_message', f.premium_message,
                        'wizard_step', f.wizard_step,
                        'display_order', f.display_order,
                        'display_width', f.display_width,
                        'slider_min', f.slider_min,
                        'slider_max', f.slider_max,
                        'slider_step', f.slider_step,
                        'slider_unit', f.slider_unit
                    )) FILTER (WHERE f.id IS NOT NULL) as fields,
                    json_agg(DISTINCT jsonb_build_object(
                        'id', pl.id,
                        'layer_type', pl.layer_type,
                        'name', pl.name,
                        'prompt_content', pl.prompt_content,
                        'execution_order', pl.execution_order,
                        'is_enabled', pl.is_enabled
                    )) FILTER (WHERE pl.id IS NOT NULL) as layers
             FROM pe25_projects p
             LEFT JOIN pe25_fields f ON f.project_id = p.id
             LEFT JOIN pe25_prompt_layers pl ON pl.project_id = p.id
             WHERE p.id = $1 AND p.user_id = $2
             GROUP BY p.id`,
            [projectId, req.user.id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        const project = projectResult.rows[0];

        // ============================================
        // PRE-DEPLOYMENT VALIDATION
        // Ensure the tool has all required components before deploying
        // ============================================
        const validationErrors = [];

        // Check required fields
        if (!project.name || project.name.trim() === '') {
            validationErrors.push('Tool name is required');
        }

        if (!project.system_prompt || project.system_prompt.trim() === '') {
            validationErrors.push('System prompt is required (Step 2)');
        }

        if (!project.execution_prompt || project.execution_prompt.trim() === '') {
            validationErrors.push('Execution prompt is required (Step 2)');
        }

        // Check for input fields
        const fields = project.fields || [];
        if (fields.length === 0) {
            validationErrors.push('At least one input field is required (Step 3)');
        }

        // Check that execution_prompt has placeholders matching field names
        if (project.execution_prompt && fields.length > 0) {
            const placeholderRegex = /\{\{(\w+)\}\}/g;
            const placeholders = [...project.execution_prompt.matchAll(placeholderRegex)].map(m => m[1]);
            const fieldNames = fields.map(f => f.name);

            // Warn if fields don't have matching placeholders (but don't block)
            const unmatchedFields = fieldNames.filter(name => !placeholders.includes(name));
            if (unmatchedFields.length > 0) {
                logger.warn(`Deployment warning: Fields without placeholders: ${unmatchedFields.join(', ')}`);
            }
        }

        // ============================================
        // CAPABILITY VALIDATION
        // Check that all referenced capabilities exist
        // ============================================
        const capabilityWarnings = [];
        if (project.execution_prompt) {
            const capabilityRegex = /\{\{capability:([^:}]+)(?::([^}]+))?\}\}/g;
            const capabilityMatches = [...project.execution_prompt.matchAll(capabilityRegex)];

            if (capabilityMatches.length > 0) {
                const capabilityKeys = [...new Set(capabilityMatches.map(m => m[1]))];

                // Check each capability exists in the database
                const capabilityCheck = await query(
                    `SELECT capability_key FROM capabilities
                     WHERE capability_key = ANY($1) AND is_active = true`,
                    [capabilityKeys]
                );

                const existingCapabilities = capabilityCheck.rows.map(r => r.capability_key);
                const missingCapabilities = capabilityKeys.filter(k => !existingCapabilities.includes(k));

                if (missingCapabilities.length > 0) {
                    // This is a critical warning - tool may not function properly
                    const warningMsg = `Tool uses unavailable capabilities: ${missingCapabilities.join(', ')}. ` +
                        `These features may not work until the capabilities are enabled.`;
                    capabilityWarnings.push(warningMsg);
                    logger.warn(`Deployment capability warning for project ${projectId}: ${warningMsg}`);

                    // Add to validation errors to block deployment of broken tools
                    validationErrors.push(
                        `The tool references capabilities that are not available: ${missingCapabilities.join(', ')}. ` +
                        `Please contact support or remove these capability references from the prompts.`
                    );
                } else {
                    logger.info(`Capability validation passed: ${capabilityKeys.join(', ')}`);
                }
            }
        }

        // If there are validation errors, return them
        if (validationErrors.length > 0) {
            return res.status(400).json({
                success: false,
                error: 'Deployment validation failed',
                message: 'Please fix the following issues before deploying:',
                validationErrors: validationErrors
            });
        }

        // ============================================
        // DRY-RUN VALIDATION
        // Verify the runtime query will work
        // ============================================
        try {
            const dryRunResult = await query(`
                SELECT p.id, p.name, p.slug, p.system_prompt, p.execution_prompt,
                       json_agg(
                           json_build_object(
                               'name', f.name,
                               'label', f.label,
                               'type', f.type,
                               'required', f.required,
                               'help_text', f.help_text,
                               'placeholder', f.placeholder
                           ) ORDER BY f.display_order
                       ) FILTER (WHERE f.id IS NOT NULL) as fields
                FROM pe25_projects p
                LEFT JOIN pe25_fields f ON f.project_id = p.id
                WHERE p.id = $1
                GROUP BY p.id
            `, [projectId]);

            if (dryRunResult.rows.length === 0) {
                validationErrors.push('Failed to load project data for deployment');
            }
        } catch (dryRunError) {
            logger.error('Deployment dry-run failed:', dryRunError);
            return res.status(500).json({
                success: false,
                error: 'Deployment validation failed',
                message: 'The tool failed a pre-deployment check. This is likely a system error.',
                technicalDetails: dryRunError.message
            });
        }

        logger.info(`Pre-deployment validation passed for project ${projectId}`);

        // Check if subdomain is available (in both deployments and pe25_deployments)
        // Cast id to TEXT to handle UUID vs INTEGER type mismatch in UNION
        const subdomainCheck = await query(
            `SELECT id::TEXT as id FROM deployments WHERE subdomain = $1
             UNION
             SELECT id::TEXT as id FROM pe25_deployments WHERE subdomain = $1`,
            [subdomain]
        );

        if (subdomainCheck.rows.length > 0) {
            // Check if it's our own deployment
            const ownDeployment = await query(
                'SELECT id FROM pe25_deployments WHERE subdomain = $1 AND project_id = $2',
                [subdomain, projectId]
            );
            if (ownDeployment.rows.length === 0) {
                return res.status(409).json({
                    success: false,
                    error: 'Subdomain already in use',
                    message: `The subdomain '${subdomain}' is already taken`
                });
            }
        }

        // Use transaction to create/update deployment records
        let deployment;

        await transaction(async (client) => {
            // Check for existing PE25 deployment for this project
            const existingDeployment = await client.query(
                'SELECT id, subdomain FROM pe25_deployments WHERE project_id = $1',
                [projectId]
            );

            if (existingDeployment.rows.length > 0) {
                // Update existing deployment
                const updateResult = await client.query(`
                    UPDATE pe25_deployments
                    SET subdomain = $1, custom_domain = $2, is_active = true,
                        config = $3, deployed_at = NOW(), updated_at = NOW()
                    WHERE project_id = $4
                    RETURNING id, subdomain, custom_domain, is_active, deployed_at
                `, [
                    subdomain,
                    custom_domain || null,
                    JSON.stringify({
                        version: 'pe25-v2.5.0',
                        project_name: project.name,
                        deployed_at: new Date().toISOString()
                    }),
                    projectId
                ]);
                deployment = updateResult.rows[0];
            } else {
                // Create new deployment record
                const insertResult = await client.query(`
                    INSERT INTO pe25_deployments (
                        project_id, subdomain, custom_domain, is_active,
                        ssl_enabled, analytics_enabled, config, deployed_at
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
                    RETURNING id, subdomain, custom_domain, is_active, deployed_at
                `, [
                    projectId,
                    subdomain,
                    custom_domain || null,
                    true,
                    true,
                    true,
                    JSON.stringify({
                        version: 'pe25-v2.5.0',
                        project_name: project.name,
                        deployed_at: new Date().toISOString()
                    })
                ]);
                deployment = insertResult.rows[0];
            }

            // Update project status to active
            await client.query(
                'UPDATE pe25_projects SET status = $1, updated_at = NOW() WHERE id = $2',
                ['active', projectId]
            );
        });

        // Deploy the PE2.5 tool files
        try {
            const deploymentsDir = process.env.DEPLOYMENTS_DIR || path.join(__dirname, '../../../deployed-tools');
            const deploymentPath = path.join(deploymentsDir, subdomain);

            // Create deployment directory
            await fs.mkdir(deploymentPath, { recursive: true });

            // Fetch advertising configuration for this PE2.5 project
            // Uses module-level settings from system_settings since PE2.5 uses integer IDs
            let advertisingConfig = { enabled: false };
            try {
                // Check PE2.5 module-level advertising settings from system_settings
                const moduleSettingsResult = await query(
                    `SELECT value FROM system_settings WHERE key = 'advertising_module_pe25'`
                );

                let moduleSettings = null;
                if (moduleSettingsResult.rows.length > 0) {
                    try {
                        moduleSettings = typeof moduleSettingsResult.rows[0].value === 'string'
                            ? JSON.parse(moduleSettingsResult.rows[0].value)
                            : moduleSettingsResult.rows[0].value;
                    } catch (e) {
                        logger.warn('Failed to parse PE2.5 module advertising settings');
                    }
                }

                // If module settings exist and don't inherit, use them
                if (moduleSettings && !moduleSettings.inherit && moduleSettings.enabled) {
                    advertisingConfig = {
                        enabled: true,
                        provider: moduleSettings.provider || 'demo',
                        provider_config: {
                            publisher_id: moduleSettings.publisher_id || '',
                            client_id: moduleSettings.publisher_id || ''
                        },
                        placements: {
                            header: { enabled: moduleSettings.slots?.header || false },
                            sidebar: { enabled: moduleSettings.slots?.sidebar || false },
                            content: { enabled: moduleSettings.slots?.content || false },
                            footer: { enabled: moduleSettings.slots?.footer || false }
                        }
                    };
                    logger.info(`PE2.5 module-level advertising enabled: provider=${advertisingConfig.provider}`);
                } else if (moduleSettings && moduleSettings.inherit) {
                    // Check global default settings
                    const globalSettingsResult = await query(
                        `SELECT value FROM system_settings WHERE key = 'advertising_default_config'`
                    );

                    if (globalSettingsResult.rows.length > 0) {
                        try {
                            const globalSettings = typeof globalSettingsResult.rows[0].value === 'string'
                                ? JSON.parse(globalSettingsResult.rows[0].value)
                                : globalSettingsResult.rows[0].value;

                            if (globalSettings.enabled) {
                                advertisingConfig = {
                                    enabled: true,
                                    provider: globalSettings.provider || 'demo',
                                    provider_config: {
                                        publisher_id: globalSettings.publisher_id || '',
                                        client_id: globalSettings.publisher_id || ''
                                    },
                                    placements: {
                                        header: { enabled: globalSettings.default_slots?.header?.enabled || false },
                                        sidebar: { enabled: globalSettings.default_slots?.sidebar?.enabled || false },
                                        content: { enabled: globalSettings.default_slots?.content?.enabled || false },
                                        footer: { enabled: globalSettings.default_slots?.footer?.enabled || false }
                                    }
                                };
                                logger.info(`PE2.5 using global advertising config: provider=${advertisingConfig.provider}`);
                            }
                        } catch (e) {
                            logger.warn('Failed to parse global advertising settings');
                        }
                    }
                } else {
                    logger.info(`Advertising disabled for PE2.5 module`);
                }
            } catch (adError) {
                logger.error('Error loading advertising config for PE2.5:', adError);
                // Continue with ads disabled if loading fails
            }

            // Generate tool HTML with advertising config
            const toolHtml = generatePE25ToolHTML(project, subdomain, advertisingConfig);
            await fs.writeFile(path.join(deploymentPath, 'index.html'), toolHtml);

            logger.info(`PE2.5 project deployed: ${projectId} to ${subdomain}`, {
                userId: req.user.id,
                projectId,
                subdomain,
                deploymentId: deployment.id
            });

            // Add to public directory for SEO
            try {
                await directoryService.addToDirectory({
                    url: `https://${subdomain}.tool.prompt-machine.com`,
                    title: project.name,
                    description: project.description,
                    contentHtml: '', // PE25 tools are dynamic
                    sourceType: 'tool',
                    sourceId: deployment.id,
                    featuredImage: null,
                    module: 'pe25'
                });
            } catch (dirError) {
                logger.warn('Failed to add to directory:', dirError.message);
            }

            res.json({
                success: true,
                message: 'Project deployed successfully',
                data: {
                    deploymentId: deployment.id,
                    subdomain: subdomain,
                    url: `https://${subdomain}.tool.prompt-machine.com`,
                    status: 'active',
                    deployedAt: deployment.deployed_at
                }
            });

        } catch (deployError) {
            logger.error('PE2.5 file deployment error:', deployError);
            throw deployError;
        }

    } catch (error) {
        logger.error('PE2.5 deployment error:', error);
        res.status(500).json({
            success: false,
            error: 'Deployment failed',
            message: error.message
        });
    }
});

/**
 * GET /api/pe25/projects/:id/deployments
 * Get all deployments for a PE2.5 project
 */
router.get('/projects/:id/deployments', authenticate, async (req, res) => {
    try {
        const projectId = parseInt(req.params.id);

        // Verify ownership
        const checkResult = await query(
            'SELECT id FROM pe25_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (checkResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        const result = await query(
            `SELECT * FROM pe25_deployments
             WHERE project_id = $1
             ORDER BY created_at DESC`,
            [projectId]
        );

        res.json({
            success: true,
            data: { deployments: result.rows }
        });
    } catch (error) {
        logger.error('Error fetching PE2.5 deployments:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch deployments',
            message: error.message
        });
    }
});

/**
 * Generate PE2.5 tool HTML for deployment
 */
function generatePE25ToolHTML(project, subdomain, advertisingConfig = { enabled: false }) {
    const fields = project.fields || [];
    const validFields = fields.filter(f => f && f.name);
    const wizardEnabled = project.wizard_enabled || false;
    const wizardSteps = project.wizard_steps || [];

    // Generate advertising configuration script
    const adConfigScript = advertisingConfig.enabled ? `
    <script>
        // Advertising configuration
        window.AD_CONFIG = {
            enabled: true,
            provider: '${advertisingConfig.provider || 'demo'}',
            publisher_id: '${advertisingConfig.provider_config?.publisher_id || advertisingConfig.provider_config?.client_id || ''}',
            placements: ${JSON.stringify(advertisingConfig.placements || {})}
        };
        window.AD_TRACKING_URL = '${process.env.API_URL || 'https://api.prompt-machine.com'}/api/advertising/track';
    </script>` : '';

    // Helper to generate field HTML
    const generateFieldHtml = (field) => {
        const required = field.required ? 'required' : '';
        const helpText = field.help_text ? `<p class="text-sm text-gray-500 mt-1">${field.help_text}</p>` : '';
        const premiumBadge = field.is_premium ? '<span class="ml-2 text-xs bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded">Premium</span>' : '';

        switch (field.type) {
            case 'textarea':
                return `
                    <div class="field-group">
                        <label class="block text-sm font-medium text-gray-700 mb-1">${field.label}${premiumBadge}</label>
                        <textarea name="${field.name}" id="${field.name}" ${required}
                            class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                            placeholder="${field.placeholder || ''}" rows="4"></textarea>
                        ${helpText}
                    </div>`;
            case 'select':
                // Handle both string arrays and object arrays for options
                const selectOptions = (field.options || []).map(opt => {
                    if (typeof opt === 'string') {
                        return `<option value="${opt}">${opt}</option>`;
                    }
                    return `<option value="${opt.value || opt}">${opt.label || opt}</option>`;
                }).join('');
                return `
                    <div class="field-group">
                        <label class="block text-sm font-medium text-gray-700 mb-1">${field.label}${premiumBadge}</label>
                        <select name="${field.name}" id="${field.name}" ${required}
                            class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent">
                            <option value="">Select...</option>
                            ${selectOptions}
                        </select>
                        ${helpText}
                    </div>`;
            case 'radio':
                // Handle both string arrays and object arrays for radio options
                const radioOptions = (field.options || []).map((opt, idx) => {
                    const value = typeof opt === 'string' ? opt : (opt.value || opt);
                    const label = typeof opt === 'string' ? opt : (opt.label || opt);
                    return `
                        <label class="flex items-center gap-2 cursor-pointer">
                            <input type="radio" name="${field.name}" value="${value}" ${idx === 0 && field.required ? 'required' : ''}
                                class="w-4 h-4 text-purple-600 border-gray-300 focus:ring-purple-500">
                            <span class="text-gray-700">${label}</span>
                        </label>`;
                }).join('');
                return `
                    <div class="field-group">
                        <label class="block text-sm font-medium text-gray-700 mb-2">${field.label}${premiumBadge}</label>
                        <div class="space-y-2">
                            ${radioOptions}
                        </div>
                        ${helpText}
                    </div>`;
            case 'checkbox':
                return `
                    <div class="field-group">
                        <label class="flex items-center gap-3 cursor-pointer">
                            <input type="checkbox" name="${field.name}" id="${field.name}"
                                class="w-5 h-5 text-purple-600 border-gray-300 rounded focus:ring-purple-500">
                            <span class="text-gray-700">${field.label}${premiumBadge}</span>
                        </label>
                        ${helpText}
                    </div>`;
            case 'number':
                return `
                    <div class="field-group">
                        <label class="block text-sm font-medium text-gray-700 mb-1">${field.label}${premiumBadge}</label>
                        <input type="number" name="${field.name}" id="${field.name}" ${required}
                            class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                            placeholder="${field.placeholder || ''}">
                        ${helpText}
                    </div>`;
            case 'slider':
                return `
                    <div class="field-group">
                        <label class="block text-sm font-medium text-gray-700 mb-1">${field.label}${premiumBadge}</label>
                        <input type="range" name="${field.name}" id="${field.name}"
                            min="${field.slider_min || 0}" max="${field.slider_max || 100}" step="${field.slider_step || 1}"
                            class="w-full">
                        <div class="flex justify-between text-sm text-gray-500">
                            <span>${field.slider_min || 0}${field.slider_unit || ''}</span>
                            <span id="${field.name}_value">${field.slider_min || 0}${field.slider_unit || ''}</span>
                            <span>${field.slider_max || 100}${field.slider_unit || ''}</span>
                        </div>
                        ${helpText}
                    </div>`;
            default:
                return `
                    <div class="field-group">
                        <label class="block text-sm font-medium text-gray-700 mb-1">${field.label}${premiumBadge}</label>
                        <input type="${field.type || 'text'}" name="${field.name}" id="${field.name}" ${required}
                            class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                            placeholder="${field.placeholder || ''}">
                        ${helpText}
                    </div>`;
        }
    };

    // Generate form HTML based on wizard mode
    let formHtml;

    if (wizardEnabled && wizardSteps.length > 0) {
        // Build a map of field_name -> step index from wizard step definitions
        const fieldNameToStep = {};
        wizardSteps.forEach((step, idx) => {
            if (step.field_names && Array.isArray(step.field_names)) {
                step.field_names.forEach(fieldName => {
                    fieldNameToStep[fieldName] = idx;
                });
            }
        });

        // Group fields by wizard step
        // Priority: 1) field_names in wizard step definition, 2) field.wizard_step property, 3) step 0
        const stepFields = {};
        validFields.forEach(field => {
            let stepIdx;

            // First check if field is explicitly listed in a wizard step's field_names
            if (fieldNameToStep.hasOwnProperty(field.name)) {
                stepIdx = fieldNameToStep[field.name];
            }
            // Otherwise use field's wizard_step property
            else if (field.wizard_step !== undefined && field.wizard_step !== null) {
                stepIdx = field.wizard_step;
                // If wizard_step >= 1 and <= wizardSteps.length, treat as 1-indexed
                if (stepIdx >= 1 && stepIdx <= wizardSteps.length) {
                    stepIdx = stepIdx - 1; // Convert to 0-indexed
                }
            }
            // Default to first step
            else {
                stepIdx = 0;
            }

            // Clamp to valid range
            stepIdx = Math.max(0, Math.min(stepIdx, wizardSteps.length - 1));
            if (!stepFields[stepIdx]) stepFields[stepIdx] = [];
            stepFields[stepIdx].push(field);
        });

        // Generate wizard step HTML
        const totalSteps = wizardSteps.length;
        const stepsHtml = wizardSteps.map((step, idx) => {
            const stepNum = idx + 1; // 1-indexed for display
            const fields = stepFields[idx] || []; // 0-indexed for lookup
            const fieldsHtml = fields.map(f => generateFieldHtml(f)).join('\n');
            const isFirst = idx === 0;
            const isLast = idx === wizardSteps.length - 1;

            return `
                <div id="wizard-step-${stepNum}" class="wizard-step ${isFirst ? '' : 'hidden'}">
                    <div class="wizard-step-header mb-6">
                        <div class="text-sm text-purple-600 font-medium">Step ${stepNum} of ${totalSteps}</div>
                        <h3 class="text-xl font-semibold text-gray-900">${step.name || step.title || 'Step ' + stepNum}</h3>
                        ${step.description ? '<p class="text-gray-600 mt-1">' + step.description + '</p>' : ''}
                    </div>
                    <div class="wizard-step-fields">
                        ${fieldsHtml}
                    </div>
                    <div class="wizard-step-nav flex justify-between mt-6 pt-4 border-t border-gray-200">
                        ${!isFirst ? '<button type="button" onclick="wizardPrev()" class="px-6 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition"><i class="fas fa-arrow-left mr-2"></i>Back</button>' : '<div></div>'}
                        ${!isLast
                            ? '<button type="button" onclick="wizardNext()" class="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition">Next<i class="fas fa-arrow-right ml-2"></i></button>'
                            : '<button type="submit" id="submitBtn" class="pm-submit-btn"><i class="fas fa-magic"></i><span>Generate</span></button>'}
                    </div>
                </div>`;
        }).join('\n');

        // Progress indicator
        const progressHtml = `
            <div class="wizard-progress mb-8">
                <div class="flex justify-between items-center">
                    ${wizardSteps.map((step, idx) => `
                        <div class="wizard-progress-step flex flex-col items-center ${idx === 0 ? 'active' : ''}" data-step="${idx + 1}">
                            <div class="w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold transition-colors
                                ${idx === 0 ? 'bg-purple-600 text-white' : 'bg-gray-200 text-gray-600'}">
                                ${idx + 1}
                            </div>
                            <span class="text-xs mt-2 text-gray-600 text-center max-w-[80px]">${step.name || step.title || 'Step ' + (idx + 1)}</span>
                        </div>
                        ${idx < wizardSteps.length - 1 ? '<div class="flex-1 h-0.5 bg-gray-200 mx-2 wizard-progress-line" data-after="${idx + 1}"></div>' : ''}
                    `).join('')}
                </div>
            </div>`;

        formHtml = `
            ${progressHtml}
            ${stepsHtml}`;
    } else {
        // Regular single-step form
        formHtml = validFields.map(f => generateFieldHtml(f)).join('\n') + `
            <button type="submit" id="submitBtn" class="pm-submit-btn">
                <i class="fas fa-magic"></i>
                <span>Generate</span>
            </button>`;
    }

    // Get platform URL from environment or default
    const platformUrl = process.env.PLATFORM_URL || 'https://prompt-machine.com';
    const apiUrl = process.env.API_URL || 'https://api.prompt-machine.com';

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${project.name} - Powered by Prompt Machine</title>
    <meta name="description" content="${project.public_description || project.description || ''}">
    <meta name="theme-color" content="#7c3aed">
    <!-- Cache control for re-deployments -->
    <meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate">
    <meta http-equiv="Pragma" content="no-cache">
    <meta http-equiv="Expires" content="0">
    <meta name="deployed-version" content="${Date.now()}">
    <meta property="og:title" content="${project.name}">
    <meta property="og:description" content="${project.public_description || project.description || ''}">
    <meta property="og:type" content="website">
    <script src="https://cdn.tailwindcss.com"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="${platformUrl}/css/deployed-tool.css?v=${Date.now()}">
    <style>
        .field-group { margin-bottom: 1.5rem; }
        .loading { opacity: 0.7; pointer-events: none; }
        .output-section { display: none; }
        .output-section.visible { display: block; animation: pm-fadeIn 0.4s ease; }
        @keyframes pm-fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        /* Wizard styles */
        .wizard-step { animation: pm-fadeIn 0.3s ease; }
        .wizard-step.hidden { display: none; }
        .wizard-progress-step.active .w-10 { background-color: #7c3aed !important; color: white !important; }
        .wizard-progress-step.completed .w-10 { background-color: #22c55e !important; color: white !important; }
        .wizard-progress-line.completed { background-color: #22c55e !important; }
    </style>
    <script>
        // Tool configuration for header/footer components
        window.DEPLOYED_TOOL_CONFIG = {
            toolId: '${project.id}',
            toolName: '${project.name.replace(/'/g, "\\'")}',
            toolDescription: '${(project.public_description || project.description || '').replace(/'/g, "\\'")}',
            toolSlug: '${subdomain}',
            creatorName: '',
            moduleType: 'pe25',
            moduleVersion: '2.5.1',
            platformName: 'Prompt Machine',
            platformVersion: '4.3.0',
            platformUrl: '${platformUrl}',
            logoUrl: '${platformUrl}/public/images/favicon.svg',
            requiresAuth: false,
            showSearch: false,
            enableSharing: true,
            adsEnabled: ${advertisingConfig.enabled ? 'true' : 'false'},
            pdfConfig: ${JSON.stringify(project.pdf_config || { style: 'clean-modern', qr_enabled: false })}
        };
    </script>
    ${adConfigScript}
</head>
<body class="pm-tool-container">
    <!-- Platform Header -->
    <div id="pm-tool-header-placeholder"></div>
    <script src="${platformUrl}/components/deployed-tool-header.js?v=${Date.now()}"></script>

    <!-- Header Ad Container -->
    <div class="ad-container ad-header"></div>

    <!-- Main Content -->
    <main>
        <div class="container mx-auto px-4 py-8 max-w-3xl">
            <div class="pm-tool-card">
                <div class="pm-tool-header">
                    <h1 class="pm-tool-title">${project.name}</h1>
                    <p class="pm-tool-description">${project.description || ''}</p>
                </div>

                <form id="toolForm" class="pm-form">
                    ${formHtml}
                </form>

                <div id="outputSection" class="pm-output-section">
                    <div class="pm-output-divider"></div>
                    <div class="pm-output-header">
                        <i class="fas fa-sparkles pm-output-icon"></i>
                        <h2 class="pm-output-title">Results</h2>
                    </div>
                    <div id="output" class="pm-output-content"></div>

                    <!-- PDF Style Selector -->
                    <div class="pm-pdf-options mt-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
                        <div class="flex flex-wrap items-center gap-4 mb-3">
                            <label class="text-sm font-medium text-gray-700">PDF Style:</label>
                            <select id="pdfStyleSelect" class="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500">
                                <option value="clean-modern">Clean Modern</option>
                                <option value="professional-dark">Professional Dark</option>
                                <option value="minimal-light">Minimal Light</option>
                                <option value="colorful-gradient">Colorful Gradient</option>
                                <option value="classic-corporate">Classic Corporate</option>
                            </select>
                        </div>
                    </div>

                    <div class="pm-output-actions">
                        <button onclick="copyOutput()" class="pm-action-btn pm-action-btn-secondary">
                            <i class="fas fa-copy"></i>Copy
                        </button>
                        <button onclick="downloadPDF()" id="pdfBtn" class="pm-action-btn pm-action-btn-primary">
                            <i class="fas fa-file-pdf"></i>Download PDF
                        </button>
                    </div>

                    <!-- Save Prompt (shown after PDF download for non-authenticated users) -->
                    <div id="savePrompt" class="hidden mt-4 p-4 bg-purple-50 rounded-lg border border-purple-200">
                        <div class="flex items-start gap-3">
                            <i class="fas fa-bookmark text-purple-600 text-xl mt-1"></i>
                            <div class="flex-1">
                                <h4 class="font-semibold text-purple-900">Save to Your Profile</h4>
                                <p class="text-sm text-purple-700 mt-1">Create a free account to save this PDF to your profile and access it anytime.</p>
                                <div class="flex gap-2 mt-3">
                                    <a href="${platformUrl}/register.html?redirect=" id="registerLink" class="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-medium hover:bg-purple-700 transition">
                                        Create Free Account
                                    </a>
                                    <a href="${platformUrl}/login.html?redirect=" id="loginLink" class="px-4 py-2 bg-white text-purple-600 border border-purple-600 rounded-lg text-sm font-medium hover:bg-purple-50 transition">
                                        Log In
                                    </a>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Save Success (shown after successful save) -->
                    <div id="saveSuccess" class="hidden mt-4 p-4 bg-green-50 rounded-lg border border-green-200">
                        <div class="flex items-center gap-3">
                            <i class="fas fa-check-circle text-green-600 text-xl"></i>
                            <span class="text-green-800 font-medium">PDF saved to your profile!</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </main>

    <!-- Footer Ad Container -->
    <div class="ad-container ad-footer"></div>

    <!-- Platform Footer -->
    <div id="pm-tool-footer-placeholder"></div>
    <script src="${platformUrl}/components/deployed-tool-footer.js?v=${Date.now()}"></script>

    <script>
        const API_URL = '${apiUrl}';
        const PROJECT_SLUG = '${subdomain}';
        const PROJECT_ID = '${project.id}';
        const PROJECT_NAME = '${project.name.replace(/'/g, "\\'")}';
        const PDF_CONFIG = window.DEPLOYED_TOOL_CONFIG?.pdfConfig || { style: 'clean-modern', qr_enabled: false };

        // State for PDF generation
        let lastInputs = {};
        let lastOutput = '';
        let lastPdfFilename = '';

        // Set default PDF style from project config
        document.addEventListener('DOMContentLoaded', function() {
            const styleSelect = document.getElementById('pdfStyleSelect');
            if (styleSelect && PDF_CONFIG.style) {
                styleSelect.value = PDF_CONFIG.style;
            }
            // Set redirect URLs with current page
            const currentUrl = encodeURIComponent(window.location.href);
            const registerLink = document.getElementById('registerLink');
            const loginLink = document.getElementById('loginLink');
            if (registerLink) registerLink.href += currentUrl;
            if (loginLink) loginLink.href += currentUrl;
        });

        document.getElementById('toolForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('submitBtn');
            const originalText = btn.innerHTML;

            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating...';
            btn.disabled = true;
            btn.classList.add('loading');

            // Hide save prompts
            document.getElementById('savePrompt').classList.add('hidden');
            document.getElementById('saveSuccess').classList.add('hidden');

            try {
                const formData = new FormData(e.target);
                const data = Object.fromEntries(formData.entries());
                lastInputs = data; // Store for PDF generation

                const response = await fetch(API_URL + '/api/pe2-runtime/execute/' + PROJECT_SLUG, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ inputs: data })
                });

                const result = await response.json();

                if (result.success) {
                    lastOutput = result.data.output || result.data;
                    document.getElementById('output').innerHTML = formatOutput(lastOutput);
                    document.getElementById('outputSection').classList.add('visible');
                } else {
                    alert('Error: ' + (result.error || 'Generation failed'));
                }
            } catch (error) {
                alert('Error: ' + error.message);
            } finally {
                btn.innerHTML = originalText;
                btn.disabled = false;
                btn.classList.remove('loading');
            }
        });

        function formatOutput(text) {
            if (typeof text !== 'string') text = JSON.stringify(text, null, 2);
            return text
                .replace(/\\n/g, '<br>')
                .replace(/\\*\\*(.+?)\\*\\*/g, '<strong>$1</strong>')
                .replace(/^### (.+)$/gm, '<h3 class="text-lg font-bold mt-4 mb-2">$1</h3>')
                .replace(/^## (.+)$/gm, '<h2 class="text-xl font-bold mt-4 mb-2">$1</h2>')
                .replace(/^# (.+)$/gm, '<h1 class="text-2xl font-bold mt-4 mb-2">$1</h1>')
                .replace(/^- (.+)$/gm, '<li class="ml-4">$1</li>');
        }

        function copyOutput() {
            const output = document.getElementById('output').innerText;
            navigator.clipboard.writeText(output);
            alert('Copied to clipboard!');
        }

        async function downloadPDF() {
            const pdfBtn = document.getElementById('pdfBtn');
            const originalText = pdfBtn.innerHTML;

            pdfBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating...';
            pdfBtn.disabled = true;

            try {
                const selectedStyle = document.getElementById('pdfStyleSelect')?.value || 'clean-modern';

                const response = await fetch(API_URL + '/api/pe2-runtime/generate-pdf', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        project_id: PROJECT_ID,
                        project_name: PROJECT_NAME,
                        project_slug: PROJECT_SLUG,
                        inputs: lastInputs,
                        output: lastOutput,
                        stats: {},
                        style: selectedStyle,
                        qr_enabled: PDF_CONFIG.qr_enabled || false
                    })
                });

                const result = await response.json();

                if (result.success && result.pdf) {
                    lastPdfFilename = result.pdf.filename;

                    // Download the PDF
                    const downloadUrl = API_URL + result.pdf.downloadUrl;
                    const link = document.createElement('a');
                    link.href = downloadUrl;
                    link.download = result.pdf.filename;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);

                    // Show save prompt for non-authenticated users
                    if (result.savePrompt && result.savePrompt.show) {
                        document.getElementById('savePrompt').classList.remove('hidden');
                    }
                } else {
                    alert('Error generating PDF: ' + (result.error || 'Unknown error'));
                }
            } catch (error) {
                alert('Error: ' + error.message);
            } finally {
                pdfBtn.innerHTML = originalText;
                pdfBtn.disabled = false;
            }
        }

        async function saveToProfile() {
            if (!lastPdfFilename) {
                alert('Please generate a PDF first');
                return;
            }

            try {
                const token = localStorage.getItem('token');
                if (!token) {
                    document.getElementById('savePrompt').classList.remove('hidden');
                    return;
                }

                const response = await fetch(API_URL + '/api/pe2-runtime/save-to-profile', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + token
                    },
                    body: JSON.stringify({
                        filename: lastPdfFilename,
                        project_id: PROJECT_ID,
                        project_name: PROJECT_NAME,
                        project_slug: PROJECT_SLUG,
                        inputs: lastInputs
                    })
                });

                const result = await response.json();

                if (result.success) {
                    document.getElementById('savePrompt').classList.add('hidden');
                    document.getElementById('saveSuccess').classList.remove('hidden');
                } else if (response.status === 401) {
                    document.getElementById('savePrompt').classList.remove('hidden');
                } else {
                    alert('Error saving: ' + (result.error || 'Unknown error'));
                }
            } catch (error) {
                alert('Error: ' + error.message);
            }
        }

        // Wizard navigation functions
        let currentWizardStep = 1;
        const totalWizardSteps = ${wizardEnabled ? wizardSteps.length : 0};

        function wizardNext() {
            if (currentWizardStep >= totalWizardSteps) return;

            // Validate current step required fields
            const currentStepEl = document.getElementById('wizard-step-' + currentWizardStep);
            if (currentStepEl) {
                const requiredFields = currentStepEl.querySelectorAll('[required]');
                let valid = true;
                requiredFields.forEach(field => {
                    if (!field.value.trim()) {
                        field.classList.add('border-red-500');
                        valid = false;
                    } else {
                        field.classList.remove('border-red-500');
                    }
                });
                if (!valid) {
                    alert('Please fill in all required fields before continuing.');
                    return;
                }
            }

            // Hide current step
            document.getElementById('wizard-step-' + currentWizardStep)?.classList.add('hidden');

            // Update progress
            document.querySelector('.wizard-progress-step[data-step="' + currentWizardStep + '"]')?.classList.remove('active');
            document.querySelector('.wizard-progress-step[data-step="' + currentWizardStep + '"]')?.classList.add('completed');
            document.querySelector('.wizard-progress-line[data-after="' + currentWizardStep + '"]')?.classList.add('completed');

            // Show next step
            currentWizardStep++;
            document.getElementById('wizard-step-' + currentWizardStep)?.classList.remove('hidden');
            document.querySelector('.wizard-progress-step[data-step="' + currentWizardStep + '"]')?.classList.add('active');

            // Scroll to top of form
            document.getElementById('toolForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }

        function wizardPrev() {
            if (currentWizardStep <= 1) return;

            // Hide current step
            document.getElementById('wizard-step-' + currentWizardStep)?.classList.add('hidden');
            document.querySelector('.wizard-progress-step[data-step="' + currentWizardStep + '"]')?.classList.remove('active');

            // Show previous step
            currentWizardStep--;
            document.getElementById('wizard-step-' + currentWizardStep)?.classList.remove('hidden');
            document.querySelector('.wizard-progress-step[data-step="' + currentWizardStep + '"]')?.classList.add('active');
            document.querySelector('.wizard-progress-step[data-step="' + currentWizardStep + '"]')?.classList.remove('completed');
            document.querySelector('.wizard-progress-line[data-after="' + currentWizardStep + '"]')?.classList.remove('completed');

            // Scroll to top of form
            document.getElementById('toolForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }

        // Slider value display
        document.querySelectorAll('input[type="range"]').forEach(slider => {
            const valueDisplay = document.getElementById(slider.name + '_value');
            if (valueDisplay) {
                slider.addEventListener('input', () => {
                    valueDisplay.textContent = slider.value;
                });
            }
        });
    </script>

    <!-- Ad Injection Script (if enabled) -->
    ${advertisingConfig.enabled ? `<script src="${platformUrl}/components/ad-injection.js"></script>` : ''}
</body>
</html>`;
}

module.exports = router;
