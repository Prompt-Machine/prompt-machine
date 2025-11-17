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
const tierService = require('../services/tierService');
const aiService = require('../services/aiService');
const promptValidator = require('../services/promptValidator');

// Initialize services
const universalGenerator = new UniversalGeneratorService();
const calculationEngine = new CalculationEngineService();
const fieldPermission = new FieldPermissionService();
const VersionTracker = require('../services/versionTracker');
const versionTracker = new VersionTracker();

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

        // Check project limit for Prompt Engineer
        const projectCount = await query(
            'SELECT COUNT(*) FROM projects WHERE user_id = $1 AND status != $2',
            [userId, 'archived']
        );

        const currentCount = parseInt(projectCount.rows[0].count);
        const limit = await tierService.getPromptEngineerProjectLimit(userId);
        const tierInfo = await tierService.getUserTierInfo(userId, 'prompt-engineer');

        // -1 means unlimited, so only enforce limit if it's not unlimited
        if (limit !== -1 && currentCount >= limit) {
            return res.status(403).json({
                error: 'Project limit reached',
                message: `You have reached your project limit of ${limit} on the ${tierInfo.tier} plan. Please upgrade your plan or archive existing projects.`,
                current: currentCount,
                limit: limit,
                tier: tierInfo.tier,
                package: tierInfo.package?.package_name || 'Free',
                upgrade_url: 'https://prompt-machine.com/packages/'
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

        // CRITICAL FIX: Generate execution-focused prompt template
        // This prevents the recurring issue where tools produce meta-level responses
        const executionTemplate = await universalGenerator.generatePromptTemplate(
            {
                ...project,
                tool_type: toolType || 'utility',
                category: toolType || 'utility'
            },
            projectFields
        );

        // Validate prompts before storing
        const validation = promptValidator.validateToolPrompts(
            prompts.master,
            executionTemplate,
            projectFields
        );

        // Log validation results
        promptValidator.logValidation(projectId, name, validation);

        // If validation fails critically, use fallback template
        let finalTemplate = executionTemplate;
        if (!validation.overall.isValid && validation.overall.severity === 'critical') {
            logger.warn(`Critical validation failure for ${name}, using fallback template`);
            finalTemplate = universalGenerator.generateFallbackTemplate(
                {
                    ...project,
                    tool_type: toolType || 'utility',
                    category: toolType || 'utility'
                },
                projectFields
            );
        }

        // Store validation results in metadata
        await query(
            `UPDATE projects
             SET ai_metadata = ai_metadata || $1::jsonb
             WHERE id = $2`,
            [JSON.stringify({
                promptValidation: promptValidator.getValidationSummary(validation),
                validatedAt: new Date().toISOString()
            }), projectId]
        );
        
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

            // Add choices if it's a select/checkbox/radio field
            if ((field.type === 'select' || field.type === 'checkbox' || field.type === 'radio') && field.choices) {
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
            } else if (field.type === 'select' || field.type === 'checkbox' || field.type === 'radio') {
                // Log warning if choices are missing for these field types
                logger.warn(`Field "${field.name}" of type "${field.type}" is missing choices array`);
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

        // Store AI prompts (using validated execution template)
        await query(
            `UPDATE projects
             SET prompt_system = $1, prompt_template = $2
             WHERE id = $3`,
            [prompts.master, finalTemplate, projectId]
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

// ========================================
// AI FIELD ENHANCEMENT ENDPOINTS
// ========================================

/**
 * POST /api/prompt-engineer/v2/suggest-fields
 * AI suggests additional fields based on tool description and existing fields
 */
router.post('/suggest-fields', authenticate, async (req, res) => {
    try {
        const { toolName, toolDescription, existingFields = [] } = req.body;
        const userId = req.user.id;

        // Validate input
        if (!toolDescription) {
            return res.status(400).json({
                error: 'Tool description is required',
                message: 'Please provide a tool description for AI field suggestions'
            });
        }

        logger.info(`AI field suggestion requested by user ${userId} for tool: ${toolName}`);

        // Use AI service to suggest additional fields
        const suggestedFields = await aiService.suggestFields(
            toolDescription,
            existingFields
        );

        if (!suggestedFields || suggestedFields.length === 0) {
            return res.json({
                success: true,
                data: {
                    fields: [],
                    message: 'No additional field suggestions at this time'
                }
            });
        }

        // Log the AI generation
        await query(
            `INSERT INTO ai_generation_logs
            (user_id, generation_type, prompt_used, success, created_at)
            VALUES ($1, 'field_suggestions', $2, TRUE, NOW())`,
            [userId, `${toolName}: ${toolDescription}`]
        );

        res.json({
            success: true,
            data: {
                fields: suggestedFields,
                count: suggestedFields.length,
                message: `AI suggested ${suggestedFields.length} additional field${suggestedFields.length !== 1 ? 's' : ''}`
            }
        });

    } catch (error) {
        logger.error('AI field suggestion error:', error);
        res.status(500).json({
            error: 'Failed to get AI field suggestions',
            message: 'Could not generate field suggestions. Please try again.'
        });
    }
});

/**
 * POST /api/prompt-engineer/v2/design-field
 * AI designs a custom field based on natural language description
 */
router.post('/design-field', authenticate, async (req, res) => {
    try {
        const { fieldDescription, toolContext } = req.body;
        const userId = req.user.id;

        // Validate input
        if (!fieldDescription) {
            return res.status(400).json({
                error: 'Field description is required',
                message: 'Please describe the field you want to create'
            });
        }

        logger.info(`AI custom field design requested by user ${userId}`);

        // Create a specialized prompt for field design
        const designPrompt = `Design a single form field based on this description:

Field Description: ${fieldDescription}

${toolContext ? `Tool Context: ${toolContext}` : ''}

Create a complete field configuration with:
1. Appropriate field type (text, textarea, select, number, radio, checkbox, etc.)
2. A clear, descriptive label
3. Helpful placeholder text
4. A brief help text to guide users
5. Validation rules if needed (required, min/max, pattern, etc.)
6. For select/radio/checkbox fields, provide appropriate choices
7. Whether this should be a required field

Return ONLY a JSON object with this exact structure:
{
    "name": "field_name_in_snake_case",
    "type": "text|textarea|select|number|radio|checkbox|email|url|tel|date",
    "label": "Field Label",
    "placeholder": "Example placeholder text",
    "helpText": "Help text to guide the user",
    "required": true|false,
    "validation": {
        "min": number (optional),
        "max": number (optional),
        "pattern": "regex pattern" (optional),
        "minLength": number (optional),
        "maxLength": number (optional)
    },
    "choices": [
        {"label": "Option 1", "value": "option1"},
        {"label": "Option 2", "value": "option2"}
    ] (only for select/radio/checkbox)
}`;

        // Call Claude API directly
        const Anthropic = require('@anthropic-ai/sdk');
        const anthropic = new Anthropic({
            apiKey: process.env.ANTHROPIC_API_KEY
        });

        const response = await anthropic.messages.create({
            model: process.env.ANTHROPIC_MODEL || 'claude-3-5-sonnet-20241022',
            max_tokens: 2048,
            temperature: 0.7,
            system: 'You are an expert UX designer and form builder. Design intuitive, user-friendly form fields based on natural language descriptions. Always return valid JSON.',
            messages: [
                {
                    role: 'user',
                    content: designPrompt
                }
            ]
        });

        const content = response.content[0].text;

        // Parse JSON response
        let fieldConfig;
        try {
            // Try to extract JSON from the response
            const jsonMatch = content.match(/```json\n?([\s\S]*?)\n?```/) || content.match(/\{[\s\S]*\}/);
            const jsonString = jsonMatch[1] || jsonMatch[0];
            fieldConfig = JSON.parse(jsonString);
        } catch (parseError) {
            logger.error('Failed to parse AI field design:', parseError);
            return res.status(500).json({
                error: 'AI response parsing failed',
                message: 'Could not parse the AI-generated field design'
            });
        }

        // Validate the field configuration
        if (!fieldConfig.name || !fieldConfig.type || !fieldConfig.label) {
            return res.status(500).json({
                error: 'Invalid field configuration',
                message: 'AI generated an incomplete field configuration'
            });
        }

        // Log the AI generation
        await query(
            `INSERT INTO ai_generation_logs
            (user_id, generation_type, prompt_used, success, response_metadata, created_at)
            VALUES ($1, 'custom_field_design', $2, TRUE, $3, NOW())`,
            [
                userId,
                fieldDescription,
                JSON.stringify({
                    tokens: response.usage,
                    fieldType: fieldConfig.type
                })
            ]
        );

        res.json({
            success: true,
            data: {
                field: fieldConfig,
                message: 'Custom field designed successfully by AI'
            }
        });

    } catch (error) {
        logger.error('AI custom field design error:', error);
        res.status(500).json({
            error: 'Failed to design custom field',
            message: 'Could not generate custom field design. Please try again.'
        });
    }
});

// ========================================
// PE2 DEPLOYMENT ENDPOINTS
// ========================================

/**
 * POST /api/prompt-engineer/v2/projects/:id/deploy
 * Deploy a PE2 project to a subdomain
 */
router.post('/projects/:id/deploy', authenticate, validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const { subdomain, custom_domain, deployment_config = {} } = req.body;
        const userId = req.user.id;

        // Verify project ownership
        const projectResult = await query(
            'SELECT * FROM projects WHERE id = $1 AND user_id = $2',
            [id, userId]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Project not found',
                message: 'The specified project does not exist or you do not have access'
            });
        }

        const project = projectResult.rows[0];

        // Validate subdomain
        if (!subdomain) {
            return res.status(400).json({
                error: 'Subdomain required',
                message: 'Please provide a subdomain for deployment'
            });
        }

        // Use the existing deployment service
        const { deployTool } = require('../services/deploymentService');
        const domainSettings = require('../services/domainSettings');

        // Check if subdomain is available
        const subdomainCheck = await query(
            'SELECT id, project_id FROM deployments WHERE subdomain = $1 AND status = $2',
            [subdomain, 'active']
        );

        if (subdomainCheck.rows.length > 0) {
            const existingDeployment = subdomainCheck.rows[0];
            if (existingDeployment.project_id !== id) {
                return res.status(409).json({
                    error: 'Subdomain taken',
                    message: 'This subdomain is already in use by another tool'
                });
            }
        }

        // Check deployment limit
        if (req.user.role !== 'superadmin') {
            const deploymentCount = await query(`
                SELECT COUNT(*) FROM deployments d
                JOIN projects p ON p.id = d.project_id
                WHERE p.user_id = $1 AND d.status = $2 AND d.project_id != $3
            `, [userId, 'active', id]);

            const limit = req.user.subscription?.limits?.deployments || 1;
            if (limit !== -1 && parseInt(deploymentCount.rows[0].count) >= limit) {
                return res.status(403).json({
                    error: 'Deployment limit reached',
                    message: `Your plan allows only ${limit} active deployments`
                });
            }
        }

        // Delete existing deployments for this project
        await query('DELETE FROM deployments WHERE project_id = $1', [id]);

        // Create deployment record
        const deploymentResult = await query(`
            INSERT INTO deployments (
                project_id, version, subdomain, custom_domain,
                ssl_enabled, status, deployment_config
            ) VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING *
        `, [id, project.version, subdomain, custom_domain, true, 'pending', deployment_config]);

        const deployment = deploymentResult.rows[0];

        // Deploy asynchronously
        const toolUrl = await domainSettings.buildToolUrl(subdomain);

        deployTool(deployment.id, project, subdomain)
            .then(() => {
                query(
                    'UPDATE deployments SET status = $1, deployed_at = NOW() WHERE id = $2',
                    ['active', deployment.id]
                );
            })
            .catch(error => {
                query(
                    'UPDATE deployments SET status = $1, error_log = $2 WHERE id = $3',
                    ['failed', error.message, deployment.id]
                );
            });

        // Track event
        await db.trackEvent({
            user_id: userId,
            project_id: id,
            event_type: 'pe2_deployment_created',
            event_category: 'pe2_deployments',
            event_action: 'create',
            metadata: { deployment_id: deployment.id, subdomain }
        });

        logger.info(`PE2 project ${id} deployed to ${subdomain} by user ${req.user.email}`);

        res.status(201).json({
            success: true,
            message: 'Deployment initiated',
            deployment: {
                ...deployment,
                url: toolUrl
            }
        });

    } catch (error) {
        logger.error('PE2 deployment error:', error);
        res.status(500).json({
            error: 'Failed to deploy project',
            message: 'Could not deploy the project'
        });
    }
});

/**
 * GET /api/prompt-engineer/v2/projects/:id/deployments
 * Get all deployments for a PE2 project
 */
router.get('/projects/:id/deployments', authenticate, validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        // Verify project ownership
        const projectResult = await query(
            'SELECT * FROM projects WHERE id = $1 AND user_id = $2',
            [id, userId]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Project not found',
                message: 'The specified project does not exist or you do not have access'
            });
        }

        // Get deployments
        const deploymentsResult = await query(
            'SELECT * FROM deployments WHERE project_id = $1 ORDER BY created_at DESC',
            [id]
        );

        res.json({
            success: true,
            deployments: deploymentsResult.rows
        });

    } catch (error) {
        logger.error('Get PE2 deployments error:', error);
        res.status(500).json({
            error: 'Failed to retrieve deployments',
            message: 'Could not load deployment information'
        });
    }
});

/**
 * DELETE /api/prompt-engineer/v2/deployments/:deploymentId
 * Delete a PE2 deployment
 */
router.delete('/deployments/:deploymentId', authenticate, validateUUID('deploymentId'), async (req, res) => {
    try {
        const { deploymentId } = req.params;
        const userId = req.user.id;

        // Verify ownership
        const deploymentCheck = await query(`
            SELECT d.*, p.user_id
            FROM deployments d
            JOIN projects p ON p.id = d.project_id
            WHERE d.id = $1
        `, [deploymentId]);

        if (deploymentCheck.rows.length === 0) {
            return res.status(404).json({
                error: 'Deployment not found',
                message: 'The requested deployment does not exist'
            });
        }

        const deployment = deploymentCheck.rows[0];

        if (deployment.user_id !== userId && !['admin', 'superadmin'].includes(req.user.role)) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to delete this deployment'
            });
        }

        // Undeploy if active
        const { undeployTool } = require('../services/deploymentService');
        if (deployment.status === 'active') {
            await undeployTool(deployment);
        }

        // Delete deployment record
        await query('DELETE FROM deployments WHERE id = $1', [deploymentId]);

        // Track event
        await db.trackEvent({
            user_id: userId,
            project_id: deployment.project_id,
            event_type: 'pe2_deployment_deleted',
            event_category: 'pe2_deployments',
            event_action: 'delete',
            metadata: { deployment_id: deploymentId }
        });

        logger.info(`PE2 deployment ${deploymentId} deleted by user ${req.user.email}`);

        res.json({
            success: true,
            message: 'Deployment deleted successfully'
        });

    } catch (error) {
        logger.error('Delete PE2 deployment error:', error);
        res.status(500).json({
            error: 'Failed to delete deployment',
            message: 'Could not delete the deployment'
        });
    }
});

/**
 * GET /api/prompt-engineer/v2/projects
 * List all PE2 projects for the authenticated user
 */
router.get('/projects', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const { status, category, limit = 50, offset = 0 } = req.query;

        let projectsQuery = `
            SELECT p.*,
                   COUNT(DISTINCT pf.id) as field_count,
                   COUNT(DISTINCT d.id) FILTER (WHERE d.status = 'active') as active_deployments,
                   MAX(d.deployed_at) as last_deployed_at
            FROM projects p
            LEFT JOIN project_fields pf ON pf.project_id = p.id
            LEFT JOIN deployments d ON d.project_id = p.id
            WHERE p.user_id = $1
        `;

        const queryParams = [userId];
        let paramCount = 2;

        if (status) {
            projectsQuery += ` AND p.status = $${paramCount}`;
            queryParams.push(status);
            paramCount++;
        }

        if (category) {
            projectsQuery += ` AND p.category = $${paramCount}`;
            queryParams.push(category);
            paramCount++;
        }

        projectsQuery += `
            GROUP BY p.id
            ORDER BY p.updated_at DESC
            LIMIT $${paramCount} OFFSET $${paramCount + 1}
        `;
        queryParams.push(limit, offset);

        const projectsResult = await query(projectsQuery, queryParams);

        res.json({
            success: true,
            data: {
                projects: projectsResult.rows,
                pagination: {
                    limit: parseInt(limit),
                    offset: parseInt(offset),
                    total: projectsResult.rows.length
                }
            }
        });

    } catch (error) {
        logger.error('List PE2 projects error:', error);
        res.status(500).json({
            error: 'Failed to retrieve projects',
            message: 'Could not load your projects'
        });
    }
});

/**
 * DELETE /api/prompt-engineer/v2/projects/:id
 * Delete a PE2 project and all associated data
 */
router.delete('/projects/:id', authenticate, validateUUID('id'), async (req, res) => {
    const client = await db.connect ? await db.connect() : null;

    try {
        if (client) await client.query('BEGIN');

        const { id } = req.params;
        const userId = req.user.id;

        // Verify ownership
        const projectResult = await query(
            'SELECT * FROM projects WHERE id = $1 AND user_id = $2',
            [id, userId]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Project not found',
                message: 'The specified project does not exist or you do not have access'
            });
        }

        // Get active deployments
        const deploymentsResult = await query(
            'SELECT * FROM deployments WHERE project_id = $1 AND status = $2',
            [id, 'active']
        );

        // Undeploy active deployments
        const { undeployTool } = require('../services/deploymentService');
        for (const deployment of deploymentsResult.rows) {
            await undeployTool(deployment);
        }

        // Delete related data
        await query('DELETE FROM deployments WHERE project_id = $1', [id]);
        await query('DELETE FROM project_choices WHERE field_id IN (SELECT id FROM project_fields WHERE project_id = $1)', [id]);
        await query('DELETE FROM project_fields WHERE project_id = $1', [id]);
        await query('DELETE FROM calculation_rules WHERE project_id = $1', [id]);
        await query('DELETE FROM ai_generation_logs WHERE project_id = $1', [id]);
        await query('DELETE FROM tool_analytics_v2 WHERE project_id = $1', [id]);

        // Delete project
        await query('DELETE FROM projects WHERE id = $1', [id]);

        if (client) await client.query('COMMIT');

        // Track event
        await db.trackEvent({
            user_id: userId,
            project_id: id,
            event_type: 'pe2_project_deleted',
            event_category: 'pe2_projects',
            event_action: 'delete'
        });

        logger.info(`PE2 project ${id} deleted by user ${req.user.email}`);

        res.json({
            success: true,
            message: 'Project deleted successfully'
        });

    } catch (error) {
        if (client) await client.query('ROLLBACK');
        logger.error('Delete PE2 project error:', error);
        res.status(500).json({
            error: 'Failed to delete project',
            message: 'Could not delete the project'
        });
    } finally {
        if (client) client.release();
    }
});

module.exports = router;