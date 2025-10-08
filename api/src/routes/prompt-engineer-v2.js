// ========================================
// PROMPT ENGINEER v2.0.0 - API ROUTES
// Universal AI Tool Creator Endpoints
// ========================================

const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { db, query, transaction } = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { validateRequest, validateUUID } = require('../middleware/validation');
const { logger } = require('../utils/logger');
const UniversalGeneratorService = require('../services/universalGenerator');
const CalculationEngineService = require('../services/calculationEngine');
const FieldPermissionService = require('../services/fieldPermission');

// Initialize services
const universalGenerator = new UniversalGeneratorService();
const calculationEngine = new CalculationEngineService();
const fieldPermission = new FieldPermissionService();

// ========================================
// ANALYSIS ENDPOINTS
// ========================================

/**
 * POST /api/prompt-engineer/v2/analyze
 * Analyzes user's tool request using AI to determine the best approach
 */
router.post('/analyze', authenticate, async (req, res) => {
    try {
        const { description, toolType, targetAudience, complexity, features } = req.body;
        const userId = req.user.id;

        // Validate input
        if (!description) {
            return res.status(400).json({
                error: 'Tool description is required',
                message: 'Please provide a description of the tool you want to create'
            });
        }

        // Log AI generation request
        await query(
            `INSERT INTO ai_generation_logs 
            (user_id, generation_type, prompt_used, created_at)
            VALUES ($1, 'tool_analysis', $2, NOW())`,
            [userId, description]
        );

        // Use AI to analyze the request
        const analysis = await universalGenerator.analyzeToolRequest({
            description,
            toolType: toolType || 'auto-detect',
            targetAudience,
            complexity: complexity || 'auto',
            features
        });

        // Get matching templates
        let templatesQuery = 'SELECT * FROM tool_templates WHERE is_active = TRUE';
        const queryParams = [];
        
        if (analysis.suggestedCategory) {
            queryParams.push(analysis.suggestedCategory);
            templatesQuery += ` AND category = $${queryParams.length}`;
        }
        
        templatesQuery += ' ORDER BY usage_count DESC LIMIT 5';
        
        const templatesResult = await query(templatesQuery, queryParams);

        res.json({
            success: true,
            data: {
                analysis,
                suggestedTemplates: templatesResult.rows,
                estimatedComplexity: analysis.complexity,
                fieldSuggestions: analysis.suggestedFields,
                calculationType: analysis.calculationType,
                systemPrompt: analysis.systemPrompt,
                feasibility: analysis.feasibility
            }
        });

    } catch (error) {
        logger.error('Tool analysis error:', error);
        res.status(500).json({
            error: 'Failed to analyze tool request',
            message: 'Could not analyze your tool request. Please try again.'
        });
    }
});

// ========================================
// GENERATION ENDPOINTS
// ========================================

/**
 * POST /api/prompt-engineer/v2/generate
 * Generates a complete AI tool with all configurations
 */
router.post('/generate', authenticate, async (req, res) => {
    const client = await db.connect ? await db.connect() : null;
    
    try {
        if (client) await client.query('BEGIN');
        
        const {
            name,
            description,
            toolType,
            templateId,
            enableCalculations,
            accessLevel = 'public',
            fields = [],
            systemPrompt
        } = req.body;
        
        const userId = req.user.id;
        const projectId = uuidv4();
        const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '-');

        // Validate required fields
        if (!name || !description) {
            return res.status(400).json({
                error: 'Missing required fields',
                message: 'Name and description are required'
            });
        }

        // Check if slug exists
        const slugCheck = await query(
            'SELECT id FROM projects WHERE slug = $1',
            [slug]
        );

        if (slugCheck.rows.length > 0) {
            return res.status(400).json({
                error: 'Tool name already exists',
                message: 'Please choose a different name for your tool'
            });
        }

        // Get template if provided
        let template = null;
        if (templateId) {
            const templateResult = await query(
                'SELECT * FROM tool_templates WHERE id = $1',
                [templateId]
            );
            template = templateResult.rows[0];
        }

        // Determine optimal strategy
        const strategy = await universalGenerator.determineOptimalStrategy({
            category: toolType || template?.category || 'utility',
            complexity: template?.complexity_level || 2,
            targetAudience: 'general'
        });

        // Create the project
        const projectResult = await query(
            `INSERT INTO projects (
                id, user_id, name, slug, description,
                prompt_system, prompt_template, 
                settings, metadata, version,
                is_public, category, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW(), NOW())
            RETURNING *`,
            [
                projectId, 
                userId, 
                name, 
                slug, 
                description,
                systemPrompt || template?.system_instructions || '',
                template?.base_prompt || '',
                JSON.stringify({ enableCalculations, strategy }),
                JSON.stringify({ 
                    tool_type: toolType,
                    template_id: templateId,
                    calculation_enabled: enableCalculations,
                    ai_metadata: { strategy }
                }),
                '2.0.0',
                accessLevel === 'public',
                toolType || 'utility'
            ]
        );

        const project = projectResult.rows[0];

        // Generate tool architecture
        const architecture = await universalGenerator.constructToolArchitecture(
            project,
            template
        );

        // Enhance with intelligence
        const enhancedArchitecture = await universalGenerator.enhanceWithIntelligence(
            project,
            architecture
        );

        // Generate multi-layered prompts
        const prompts = await universalGenerator.generateMultiLayeredPrompts(
            project,
            strategy
        );

        // Create fields if provided or generate from template
        const projectFields = fields.length > 0 ? fields : (architecture.fields || []);
        
        for (const field of projectFields) {
            const fieldId = uuidv4();
            
            await query(
                `INSERT INTO project_fields (
                    id, project_id, field_type, field_name,
                    field_label, field_placeholder, field_description,
                    field_required, sort_order, metadata,
                    created_at, updated_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())`,
                [
                    fieldId,
                    projectId,
                    field.type || 'text',
                    field.name,
                    field.label,
                    field.placeholder || '',
                    field.helpText || '',
                    field.required || false,
                    field.sortOrder || 0,
                    JSON.stringify({
                        weight: field.weight || 50,
                        isPremium: field.isPremium || false,
                        validation: field.validation || {}
                    })
                ]
            );

            // Set field permissions if premium
            if (field.isPremium) {
                await query(
                    `INSERT INTO field_permissions (
                        id, field_id, access_level, upgrade_prompt
                    ) VALUES ($1, $2, $3, $4)`,
                    [
                        uuidv4(),
                        fieldId,
                        'premium',
                        field.upgradePrompt || 'Upgrade to access this premium field'
                    ]
                );
            }

            // Add choices if it's a select field
            if ((field.type === 'select' || field.type === 'checkbox') && field.choices) {
                for (const choice of field.choices) {
                    await query(
                        `INSERT INTO project_choices (
                            id, field_id, choice_value, choice_label, sort_order
                        ) VALUES ($1, $2, $3, $4, $5)`,
                        [
                            uuidv4(),
                            fieldId,
                            choice.value,
                            choice.label || choice.text,
                            choice.sortOrder || 0
                        ]
                    );
                }
            }
        }

        // Create calculation rules if enabled
        if (enableCalculations) {
            const calculationRules = architecture.calculations || 
                await calculationEngine.generateRules({
                    projectId,
                    toolType,
                    fields: projectFields
                });

            await query(
                `INSERT INTO calculation_rules (
                    id, project_id, rule_name, rule_type,
                    base_score, score_ranges, factor_weights,
                    outcome_mapping, is_active
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE)`,
                [
                    uuidv4(),
                    projectId,
                    `${name} Calculation Rules`,
                    calculationRules.type || 'weighted',
                    calculationRules.baseScore || 50,
                    JSON.stringify(calculationRules.interpretation?.ranges || {}),
                    JSON.stringify(calculationRules.factors || {}),
                    JSON.stringify(calculationRules.outcomes || {})
                ]
            );
        }

        // Store AI prompts
        await query(
            `UPDATE projects 
             SET prompt_system = $1, prompt_template = $2 
             WHERE id = $3`,
            [prompts.master, prompts.synthesis || prompts.master, projectId]
        );

        // Log successful generation
        await query(
            `INSERT INTO ai_generation_logs (
                user_id, project_id, generation_type,
                success, response_metadata, created_at
            ) VALUES ($1, $2, $3, $4, $5, NOW())`,
            [
                userId,
                projectId,
                'complete_tool',
                true,
                JSON.stringify({
                    architecture: enhancedArchitecture,
                    strategy,
                    fieldsGenerated: projectFields.length
                })
            ]
        );

        if (client) await client.query('COMMIT');

        // Validate and optimize the generated tool
        const { validationResults, optimizedConfig } = await universalGenerator.validateAndOptimize({
            ...project,
            fields: projectFields,
            aiChains: architecture.aiChains,
            calculations: architecture.calculations
        });

        res.json({
            success: true,
            data: {
                project: {
                    id: projectId,
                    name,
                    slug,
                    description,
                    url: `/tools/${slug}`
                },
                architecture: optimizedConfig,
                validation: validationResults,
                message: 'AI tool generated successfully with v2 intelligence'
            }
        });

    } catch (error) {
        if (client) await client.query('ROLLBACK');
        logger.error('Tool generation error:', error);
        res.status(500).json({
            error: 'Failed to generate tool',
            message: 'Could not generate your AI tool. Please try again.'
        });
    } finally {
        if (client) client.release();
    }
});

// ========================================
// TEMPLATE ENDPOINTS
// ========================================

/**
 * GET /api/prompt-engineer/v2/templates
 * Lists available tool templates
 */
router.get('/templates', authenticate, async (req, res) => {
    try {
        const { category, complexity, premium } = req.query;
        
        let templatesQuery = 'SELECT * FROM tool_templates WHERE is_active = TRUE';
        const queryParams = [];
        
        if (category) {
            queryParams.push(category);
            templatesQuery += ` AND category = $${queryParams.length}`;
        }
        
        if (complexity) {
            queryParams.push(parseInt(complexity));
            templatesQuery += ` AND complexity_level <= $${queryParams.length}`;
        }
        
        if (premium !== undefined) {
            queryParams.push(premium === 'true');
            templatesQuery += ` AND is_premium = $${queryParams.length}`;
        }
        
        templatesQuery += ' ORDER BY category, complexity_level, usage_count DESC';
        
        const templatesResult = await query(templatesQuery, queryParams);
        
        // Group templates by category
        const groupedTemplates = {};
        templatesResult.rows.forEach(template => {
            if (!groupedTemplates[template.category]) {
                groupedTemplates[template.category] = [];
            }
            groupedTemplates[template.category].push(template);
        });
        
        res.json({
            success: true,
            data: {
                templates: templatesResult.rows,
                grouped: groupedTemplates,
                total: templatesResult.rows.length
            }
        });
        
    } catch (error) {
        logger.error('Templates retrieval error:', error);
        res.status(500).json({
            error: 'Failed to retrieve templates',
            message: 'Could not load tool templates'
        });
    }
});

// ========================================
// CALCULATION ENDPOINTS
// ========================================

/**
 * POST /api/prompt-engineer/v2/calculate
 * Runs calculations for assessment tools
 */
router.post('/calculate', async (req, res) => {
    try {
        const { projectId, responses, includeUpgradePrompts = false } = req.body;
        const userId = req.user?.id;

        // Validate input
        if (!projectId || !responses) {
            return res.status(400).json({
                error: 'Missing required fields',
                message: 'Project ID and responses are required'
            });
        }

        // Get project details
        const projectResult = await query(
            'SELECT * FROM projects WHERE id = $1',
            [projectId]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Project not found',
                message: 'The specified tool does not exist'
            });
        }

        const project = projectResult.rows[0];

        // Check if calculations are enabled
        const metadata = project.metadata || {};
        if (!metadata.calculation_enabled) {
            return res.json({
                success: true,
                data: {
                    score: null,
                    message: 'This tool does not include calculations',
                    responses: responses
                }
            });
        }

        // Filter responses based on permissions if user is authenticated
        let accessibleResponses = responses;
        let blockedFields = [];
        
        if (userId) {
            const permissionResult = await fieldPermission.filterResponsesByPermission({
                responses,
                userId,
                projectId
            });
            accessibleResponses = permissionResult.accessible;
            blockedFields = permissionResult.blocked;
        }

        // Perform calculation
        const result = await calculationEngine.calculate({
            project,
            responses: accessibleResponses,
            includeUpgradePrompts: includeUpgradePrompts && blockedFields.length > 0
        });

        // Add blocked fields information
        if (blockedFields.length > 0) {
            result.restrictedAccess = {
                blockedFields,
                message: 'Some premium fields were not included in the calculation',
                upgradeUrl: '/pricing'
            };
        }

        // Log analytics
        await query(
            `INSERT INTO tool_analytics_v2 (
                project_id, user_id, session_id,
                fields_completed, calculation_result,
                upgrade_prompts_shown, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
            [
                projectId,
                userId,
                uuidv4(),
                JSON.stringify(accessibleResponses),
                JSON.stringify(result),
                result.upgradePrompts ? result.upgradePrompts.length : 0
            ]
        );

        res.json({
            success: true,
            data: result
        });

    } catch (error) {
        logger.error('Calculation error:', error);
        res.status(500).json({
            error: 'Failed to calculate results',
            message: 'Could not process your responses'
        });
    }
});

// ========================================
// FIELD PERMISSION ENDPOINTS
// ========================================

/**
 * GET /api/prompt-engineer/v2/field-permissions
 * Gets field access permissions for a project
 */
router.get('/field-permissions', async (req, res) => {
    try {
        const { projectId } = req.query;
        const userId = req.user?.id;

        if (!projectId) {
            return res.status(400).json({
                error: 'Missing project ID',
                message: 'Project ID is required'
            });
        }

        // Get field permissions for the project
        const fieldsResult = await fieldPermission.getAccessibleFields(
            userId || null,
            projectId
        );

        // Generate upgrade prompts if there are locked fields
        let upgradePrompts = null;
        if (fieldsResult.locked.length > 0 || fieldsResult.upgradeable.length > 0) {
            upgradePrompts = await fieldPermission.generateUpgradePrompts(
                projectId,
                userId
            );
        }

        res.json({
            success: true,
            data: {
                fields: fieldsResult,
                upgradePrompts,
                userAccess: userId ? 'authenticated' : 'anonymous'
            }
        });

    } catch (error) {
        logger.error('Field permissions error:', error);
        res.status(500).json({
            error: 'Failed to get field permissions',
            message: 'Could not determine field access permissions'
        });
    }
});

/**
 * POST /api/prompt-engineer/v2/field-permissions/check
 * Checks access to specific fields
 */
router.post('/field-permissions/check', authenticate, async (req, res) => {
    try {
        const { fieldIds } = req.body;
        const userId = req.user.id;

        if (!fieldIds || !Array.isArray(fieldIds)) {
            return res.status(400).json({
                error: 'Invalid field IDs',
                message: 'Please provide an array of field IDs to check'
            });
        }

        // Check access for each field
        const accessResults = {};
        
        for (const fieldId of fieldIds) {
            accessResults[fieldId] = await fieldPermission.checkFieldAccess(
                userId,
                fieldId,
                req.user.subscription?.plan_id
            );
        }

        res.json({
            success: true,
            data: {
                access: accessResults,
                checkedCount: fieldIds.length
            }
        });

    } catch (error) {
        logger.error('Field access check error:', error);
        res.status(500).json({
            error: 'Failed to check field access',
            message: 'Could not verify field permissions'
        });
    }
});

// ========================================
// PROJECT MANAGEMENT ENDPOINTS
// ========================================

/**
 * GET /api/prompt-engineer/v2/projects/:id
 * Gets project details with v2 enhancements
 */
router.get('/projects/:id', validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user?.id;

        // Get project
        const projectResult = await query(
            'SELECT * FROM projects WHERE id = $1',
            [id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Project not found',
                message: 'The specified tool does not exist'
            });
        }

        const project = projectResult.rows[0];

        // Check project access
        const accessResult = await fieldPermission.checkProjectAccess(
            userId,
            id
        );

        if (!accessResult.hasAccess) {
            return res.status(403).json({
                error: 'Access denied',
                message: accessResult.reason || 'You do not have access to this tool',
                requiredPackage: accessResult.requiredPackage
            });
        }

        // Get fields
        const fieldsResult = await query(
            `SELECT pf.*, 
                    array_agg(
                        json_build_object(
                            'value', pc.choice_value,
                            'label', pc.choice_label
                        ) ORDER BY pc.sort_order
                    ) FILTER (WHERE pc.id IS NOT NULL) as choices
             FROM project_fields pf
             LEFT JOIN project_choices pc ON pc.field_id = pf.id
             WHERE pf.project_id = $1
             GROUP BY pf.id
             ORDER BY pf.sort_order`,
            [id]
        );

        // Get calculation rules if any
        const calculationResult = await query(
            'SELECT * FROM calculation_rules WHERE project_id = $1 AND is_active = TRUE',
            [id]
        );

        // Get field permissions
        let fieldAccess = null;
        if (userId) {
            fieldAccess = await fieldPermission.getAccessibleFields(userId, id);
        }

        res.json({
            success: true,
            data: {
                project,
                fields: fieldsResult.rows,
                calculations: calculationResult.rows[0] || null,
                fieldAccess,
                userAccess: accessResult.level
            }
        });

    } catch (error) {
        logger.error('Get project error:', error);
        res.status(500).json({
            error: 'Failed to retrieve project',
            message: 'Could not load tool details'
        });
    }
});

/**
 * PUT /api/prompt-engineer/v2/projects/:id/optimize
 * Optimizes a project using AI
 */
router.put('/projects/:id/optimize', authenticate, validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        // Verify ownership
        const ownership = await query(
            'SELECT * FROM projects WHERE id = $1 AND user_id = $2',
            [id, userId]
        );

        if (ownership.rows.length === 0) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to optimize this tool'
            });
        }

        const project = ownership.rows[0];

        // Get current configuration
        const fieldsResult = await query(
            'SELECT * FROM project_fields WHERE project_id = $1',
            [id]
        );

        // Validate and optimize
        const { validationResults, optimizedConfig } = await universalGenerator.validateAndOptimize({
            ...project,
            fields: fieldsResult.rows
        });

        // Apply optimizations
        if (validationResults.optimizations.length > 0) {
            // Update project metadata with optimizations
            await query(
                `UPDATE projects 
                 SET metadata = metadata || $1::jsonb,
                     updated_at = NOW()
                 WHERE id = $2`,
                [
                    JSON.stringify({
                        lastOptimized: new Date().toISOString(),
                        optimizations: validationResults.optimizations
                    }),
                    id
                ]
            );

            // Log optimization
            await query(
                `INSERT INTO ai_optimization_metrics (
                    project_id, optimization_type,
                    before_state, after_state,
                    improvement_metrics, ai_confidence,
                    applied, created_at
                ) VALUES ($1, $2, $3, $4, $5, $6, TRUE, NOW())`,
                [
                    id,
                    'full_optimization',
                    JSON.stringify(project),
                    JSON.stringify(optimizedConfig),
                    JSON.stringify(validationResults),
                    95.0
                ]
            );
        }

        res.json({
            success: true,
            data: {
                validationResults,
                optimizedConfig,
                applied: validationResults.optimizations.length > 0,
                message: validationResults.optimizations.length > 0 
                    ? 'Tool optimized successfully' 
                    : 'Tool is already optimized'
            }
        });

    } catch (error) {
        logger.error('Project optimization error:', error);
        res.status(500).json({
            error: 'Failed to optimize project',
            message: 'Could not optimize your tool'
        });
    }
});

// ========================================
// ANALYTICS ENDPOINTS
// ========================================

/**
 * GET /api/prompt-engineer/v2/analytics
 * Gets overall system analytics (admin only)
 */
router.get('/analytics', authenticate, async (req, res) => {
    try {
        // Check if user is admin
        if (req.user.role !== 'admin') {
            return res.status(403).json({
                error: 'Access denied',
                message: 'Admin access required'
            });
        }

        // Get total tools generated
        const toolsResult = await query(
            `SELECT COUNT(*) as count FROM projects WHERE created_via = 'prompt-engineer-v2'`
        );

        // Get AI token usage
        const tokensResult = await query(
            `SELECT 
                SUM(tokens_input + tokens_output) as total_tokens,
                AVG(tokens_input + tokens_output) as avg_tokens,
                SUM(cost_estimate) as total_cost
             FROM ai_generation_logs`
        );

        // Get calculations run
        const calculationsResult = await query(
            `SELECT COUNT(*) as count FROM tool_analytics_v2 WHERE upgrade_prompts_shown > 0`
        );

        // Get upgrade prompts shown
        const upgradePromptsResult = await query(
            `SELECT 
                SUM(upgrade_prompts_shown) as total_prompts,
                COUNT(CASE WHEN upgrade_clicked THEN 1 END) as upgrade_clicks
             FROM tool_analytics_v2`
        );

        res.json({
            success: true,
            data: {
                toolsGenerated: parseInt(toolsResult.rows[0]?.count || 0),
                tokensUsed: parseInt(tokensResult.rows[0]?.total_tokens || 0),
                avgTokensPerGeneration: parseInt(tokensResult.rows[0]?.avg_tokens || 0),
                totalCost: parseFloat(tokensResult.rows[0]?.total_cost || 0),
                calculationsRun: parseInt(calculationsResult.rows[0]?.count || 0),
                upgradePromptsShown: parseInt(upgradePromptsResult.rows[0]?.total_prompts || 0),
                upgradeClickRate: upgradePromptsResult.rows[0]?.total_prompts > 0 
                    ? (upgradePromptsResult.rows[0]?.upgrade_clicks / upgradePromptsResult.rows[0]?.total_prompts * 100).toFixed(2)
                    : 0
            }
        });

    } catch (error) {
        logger.error('Analytics error:', error);
        res.status(500).json({
            error: 'Failed to fetch analytics',
            message: 'Could not load system analytics'
        });
    }
});

/**
 * GET /api/prompt-engineer/v2/analytics/:projectId
 * Gets analytics for a project
 */
router.get('/analytics/:projectId', authenticate, validateUUID('projectId'), async (req, res) => {
    try {
        const { projectId } = req.params;
        const userId = req.user.id;
        const { startDate, endDate } = req.query;

        // Verify ownership
        const ownership = await query(
            'SELECT * FROM projects WHERE id = $1 AND user_id = $2',
            [projectId, userId]
        );

        if (ownership.rows.length === 0) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to view analytics for this tool'
            });
        }

        // Build analytics query
        let analyticsQuery = `
            SELECT 
                COUNT(DISTINCT session_id) as total_sessions,
                COUNT(DISTINCT user_id) as unique_users,
                AVG(time_spent_seconds) as avg_time_spent,
                COUNT(CASE WHEN upgrade_clicked THEN 1 END) as upgrade_clicks,
                SUM(upgrade_prompts_shown) as total_upgrade_prompts,
                COUNT(DISTINCT DATE(created_at)) as active_days
            FROM tool_analytics_v2
            WHERE project_id = $1
        `;
        
        const queryParams = [projectId];
        
        if (startDate) {
            queryParams.push(startDate);
            analyticsQuery += ` AND created_at >= $${queryParams.length}`;
        }
        
        if (endDate) {
            queryParams.push(endDate);
            analyticsQuery += ` AND created_at <= $${queryParams.length}`;
        }

        const analyticsResult = await query(analyticsQuery, queryParams);

        // Get field analytics
        const fieldAnalytics = await fieldPermission.getFieldAccessAnalytics(projectId);

        // Get AI generation logs
        const aiLogsResult = await query(
            `SELECT 
                COUNT(*) as total_generations,
                AVG(tokens_input + tokens_output) as avg_tokens,
                SUM(cost_estimate) as total_cost
             FROM ai_generation_logs
             WHERE project_id = $1`,
            [projectId]
        );

        res.json({
            success: true,
            data: {
                usage: analyticsResult.rows[0],
                fields: fieldAnalytics,
                aiUsage: aiLogsResult.rows[0],
                period: {
                    start: startDate || 'all-time',
                    end: endDate || 'current'
                }
            }
        });

    } catch (error) {
        logger.error('Analytics retrieval error:', error);
        res.status(500).json({
            error: 'Failed to retrieve analytics',
            message: 'Could not load analytics data'
        });
    }
});

module.exports = router;