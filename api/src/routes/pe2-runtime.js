// ========================================
// PE2 Runtime Handler
// Executes deployed PE2 tools
// ========================================

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const Anthropic = require('@anthropic-ai/sdk');
const outputGalleryService = require('../services/outputGalleryService');
const { cache } = require('../config/redis');
const pe2PdfService = require('../services/pe2PdfService');
const pe2ImageService = require('../services/pe2ImageService');
const pe2FileStorageService = require('../services/pe2FileStorageService');
const modelRouter = require('../services/modelRouter');
const {
    resolveToolFromSlug,
    optionalToolAuth,
    verifyToolToken
} = require('../middleware/toolAuth');

const router = express.Router();

// Initialize Anthropic client
const anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || ''
});

// PE2 Runtime uses 'balanced' tier by default
const PE2_SPEED_TIER = process.env.PE2_SPEED_TIER || 'balanced';
const MAX_TOKENS = 8192;

/**
 * Get optimal AI model for PE2 tool execution
 * Uses 'balanced' tier by default for production tool runs
 */
async function getOptimalModel(toolId = null) {
    try {
        const selectedModel = await modelRouter.selectModel({
            speedTier: PE2_SPEED_TIER,
            toolId: toolId
        });

        logger.info('[PE2 Runtime Cost Optimization] Selected model:', {
            model: selectedModel.model_name,
            tier: selectedModel.speed_tier,
            provider: selectedModel.provider,
            tool_id: toolId
        });

        return selectedModel.model_name;
    } catch (error) {
        logger.error('[PE2 Runtime] Model selection failed, using fallback:', error);
        return 'claude-sonnet-4-5-20250929';
    }
}

/**
 * Extract client IP address
 */
function getClientIp(req) {
    if (req.app.get('trust proxy')) {
        const forwarded = req.headers['x-forwarded-for'];
        if (forwarded) {
            return forwarded.split(',')[0].trim();
        }
        if (req.headers['x-real-ip']) {
            return req.headers['x-real-ip'];
        }
    }
    return req.socket.remoteAddress || req.connection.remoteAddress || null;
}

/**
 * Check tool auth requirements and authenticate user if needed
 * Returns { authenticated: boolean, toolUser: object|null, error: string|null }
 */
async function checkToolAuth(projectId, req) {
    try {
        // Get tool auth settings
        const authResult = await query(`
            SELECT tas.auth_enabled, tas.auth_mode, tas.data_scope_mode
            FROM tool_auth_settings tas
            WHERE tas.tool_id = $1
        `, [projectId]);

        // No auth settings = public tool
        if (authResult.rows.length === 0 || !authResult.rows[0].auth_enabled) {
            return { authenticated: false, toolUser: null, authRequired: false, error: null };
        }

        const authSettings = authResult.rows[0];

        // Public mode = no auth required
        if (authSettings.auth_mode === 'public') {
            // Try to authenticate if token provided, but don't require it
            const authHeader = req.headers.authorization;
            if (authHeader && authHeader.startsWith('Bearer ')) {
                try {
                    const token = authHeader.split(' ')[1];
                    const decoded = verifyToolToken(token, projectId);

                    // Get user details
                    const userResult = await query(`
                        SELECT id, email, display_name, status FROM tool_users WHERE id = $1
                    `, [decoded.id]);

                    if (userResult.rows.length > 0 && userResult.rows[0].status === 'active') {
                        return {
                            authenticated: true,
                            toolUser: userResult.rows[0],
                            authRequired: false,
                            dataScopeMode: authSettings.data_scope_mode,
                            error: null
                        };
                    }
                } catch (e) {
                    // Invalid token in public mode - just ignore it
                }
            }
            return { authenticated: false, toolUser: null, authRequired: false, error: null };
        }

        // Auth required modes: 'private' or 'invite_only'
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return {
                authenticated: false,
                toolUser: null,
                authRequired: true,
                error: 'Authentication required. Please log in to use this tool.'
            };
        }

        try {
            const token = authHeader.split(' ')[1];
            const decoded = verifyToolToken(token, projectId);

            // Get user details and verify status
            const userResult = await query(`
                SELECT id, email, display_name, status FROM tool_users WHERE id = $1 AND tool_id = $2
            `, [decoded.id, projectId]);

            if (userResult.rows.length === 0) {
                return {
                    authenticated: false,
                    toolUser: null,
                    authRequired: true,
                    error: 'User not found'
                };
            }

            const toolUser = userResult.rows[0];

            if (toolUser.status !== 'active') {
                return {
                    authenticated: false,
                    toolUser: null,
                    authRequired: true,
                    error: `Your account is ${toolUser.status}`
                };
            }

            return {
                authenticated: true,
                toolUser,
                authRequired: true,
                dataScopeMode: authSettings.data_scope_mode,
                error: null
            };
        } catch (e) {
            if (e.message === 'Token expired') {
                return {
                    authenticated: false,
                    toolUser: null,
                    authRequired: true,
                    error: 'Session expired. Please log in again.'
                };
            }
            return {
                authenticated: false,
                toolUser: null,
                authRequired: true,
                error: 'Invalid authentication token'
            };
        }
    } catch (error) {
        logger.error('Tool auth check error:', error);
        return { authenticated: false, toolUser: null, authRequired: false, error: null };
    }
}

/**
 * POST /api/pe2-runtime/execute/:slug
 * Execute a deployed PE2 or PE2.5 tool by slug
 * This endpoint is used by deployed tools that call /api/pe2-runtime/execute/SLUG
 */
router.post('/execute/:slug', async (req, res) => {
    try {
        const { slug } = req.params;
        const { inputs } = req.body;

        if (!inputs) {
            return res.status(400).json({
                success: false,
                error: 'Missing inputs',
                message: 'inputs are required in request body'
            });
        }

        logger.info(`PE2 Runtime: Executing tool by slug: ${slug}`);

        // First, try to find PE2.5 project by deployment subdomain or project slug
        let projectData = null;
        let isPE25 = false;

        // Try to find by deployment subdomain first (most common for deployed tools),
        // then by project slug, then by ID if slug is numeric
        const isNumeric = /^\d+$/.test(slug);
        const pe25Result = await query(`
            SELECT p.*,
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
            LEFT JOIN pe25_deployments d ON d.project_id = p.id AND d.is_active = true
            WHERE d.subdomain = $1 OR p.slug = $1 ${isNumeric ? 'OR p.id = $2' : ''}
            GROUP BY p.id
        `, isNumeric ? [slug, parseInt(slug)] : [slug]);

        if (pe25Result.rows.length > 0) {
            projectData = pe25Result.rows[0];
            isPE25 = true;
            logger.info(`Found PE2.5 project: ${projectData.name} (ID: ${projectData.id})`);
        }

        // If not found as PE2.5, try PE2 project by slug
        if (!projectData) {
            const pe2Result = await query(`
                SELECT p.*,
                       json_agg(
                           json_build_object(
                               'name', f.name,
                               'label', f.label,
                               'type', f.type,
                               'required', f.required,
                               'help_text', f.help_text,
                               'placeholder', f.placeholder
                           ) ORDER BY f.field_order
                       ) FILTER (WHERE f.id IS NOT NULL) as fields
                FROM pe2_projects p
                LEFT JOIN pe2_fields f ON f.project_id = p.id
                WHERE p.slug = $1
                GROUP BY p.id
            `, [slug]);

            if (pe2Result.rows.length > 0) {
                projectData = pe2Result.rows[0];
                logger.info(`Found PE2 project: ${projectData.name} (ID: ${projectData.id})`);
            }
        }

        if (!projectData) {
            logger.warn(`Tool not found for slug: ${slug}`);
            return res.status(404).json({
                success: false,
                error: 'Tool not found',
                message: `No tool found with slug: ${slug}`
            });
        }

        // Check tool auth requirements
        const authCheck = await checkToolAuth(projectData.id, req);

        if (authCheck.authRequired && authCheck.error) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: authCheck.error,
                authRequired: true
            });
        }

        // Store tool user context for data scoping
        const toolUserContext = authCheck.authenticated ? {
            toolUserId: authCheck.toolUser.id,
            toolUserEmail: authCheck.toolUser.email,
            dataScopeMode: authCheck.dataScopeMode
        } : null;

        // Build the prompt
        const systemPrompt = projectData.system_prompt || 'You are a helpful assistant.';
        let executionPrompt = projectData.execution_prompt || '';

        // Replace placeholders with input values
        for (const [key, value] of Object.entries(inputs)) {
            const placeholder = new RegExp(`{{${key}}}`, 'g');
            executionPrompt = executionPrompt.replace(placeholder, value || '');
        }

        // Process Handlebars-style conditionals: {{#if field == "value"}}...{{else}}...{{/if}}
        // Supports: ==, !=, and simple existence checks
        const ifRegex = /\{\{#if\s+(\w+)\s*(==|!=)?\s*"?([^"}]*)"?\s*\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/g;
        executionPrompt = executionPrompt.replace(ifRegex, (match, field, operator, compareValue, ifBlock, elseBlock = '') => {
            const inputValue = inputs[field] || '';
            let condition = false;

            if (!operator) {
                // Simple existence check: {{#if field}}
                condition = !!inputValue && inputValue !== 'false' && inputValue !== '0';
            } else if (operator === '==') {
                condition = inputValue === compareValue;
            } else if (operator === '!=') {
                condition = inputValue !== compareValue;
            }

            return condition ? ifBlock.trim() : elseBlock.trim();
        });

        // Execute capability placeholders if present
        // Format: {{capability:category.action:param_source}}
        // Example: {{capability:dns.lookup.mx:domain_name}} uses inputs.domain_name as domain
        const capabilityRegex = /\{\{capability:([^:}]+)(?::([^}]+))?\}\}/g;
        const capabilityMatches = [...executionPrompt.matchAll(capabilityRegex)];

        if (capabilityMatches.length > 0) {
            logger.info(`Executing ${capabilityMatches.length} capabilities for tool ${slug}`);
            const capabilityService = require('../services/capabilities');

            for (const match of capabilityMatches) {
                const [fullMatch, capabilityKey, paramSource] = match;
                try {
                    // Build params from input values
                    // paramSource can be a field name or a colon-separated list of param mappings
                    let params = {};

                    if (paramSource) {
                        // Check if it's a simple field reference or complex mapping
                        if (paramSource.includes('=')) {
                            // Complex: domain=domain_name,server=smtp_server
                            paramSource.split(',').forEach(mapping => {
                                const [paramName, inputField] = mapping.split('=');
                                params[paramName.trim()] = inputs[inputField.trim()] || '';
                            });
                        } else {
                            // Simple: assume it's the domain/primary param based on capability type
                            let primaryParam;
                            if (capabilityKey.includes('dns')) {
                                primaryParam = 'domain';
                            } else if (capabilityKey.includes('smtp')) {
                                primaryParam = 'server';
                            } else if (capabilityKey.includes('web.')) {
                                primaryParam = 'url';
                            } else {
                                primaryParam = 'input';
                            }
                            params[primaryParam] = inputs[paramSource] || paramSource;
                        }
                    } else {
                        // No param source - try to infer from inputs
                        if (inputs.domain || inputs.domain_name) {
                            params.domain = inputs.domain || inputs.domain_name;
                        }
                        if (inputs.server || inputs.smtp_server) {
                            params.server = inputs.server || inputs.smtp_server;
                        }
                        if (inputs.port || inputs.smtp_port) {
                            params.port = parseInt(inputs.port || inputs.smtp_port);
                        }
                        // Infer URL for web capabilities
                        if (inputs.url || inputs.website_url || inputs.page_url) {
                            params.url = inputs.url || inputs.website_url || inputs.page_url;
                        }
                    }

                    logger.info(`Executing capability: ${capabilityKey}`, { params });

                    // Execute the capability
                    const result = await capabilityService.executeCapability(
                        capabilityKey,
                        params,
                        {
                            toolId: projectData.id,
                            userId: null,
                            toolUserId: toolUserContext?.toolUserId || null,
                            dataScopeMode: toolUserContext?.dataScopeMode || 'shared'
                        }
                    );

                    // Format result for inclusion in prompt
                    const resultText = typeof result === 'string'
                        ? result
                        : JSON.stringify(result, null, 2);

                    // Replace the capability placeholder with the result
                    executionPrompt = executionPrompt.replace(fullMatch, resultText);
                    logger.info(`Capability ${capabilityKey} executed successfully`);

                } catch (capError) {
                    logger.error(`Capability ${capabilityKey} failed:`, capError);
                    // Replace with error message so AI knows the test failed
                    executionPrompt = executionPrompt.replace(
                        fullMatch,
                        `[ERROR: ${capabilityKey} failed - ${capError.message}]`
                    );
                }
            }
        }

        // Get optimal model
        const model = await getOptimalModel(projectData.id);

        // Call AI
        logger.info(`Calling AI for ${isPE25 ? 'PE2.5' : 'PE2'} project ${projectData.id} with model ${model}`);

        const response = await anthropic.messages.create({
            model: model,
            max_tokens: projectData.max_tokens || MAX_TOKENS,
            system: systemPrompt,
            messages: [
                { role: 'user', content: executionPrompt }
            ]
        });

        const output = response.content[0]?.text || '';

        // Log execution
        logger.info(`${isPE25 ? 'PE2.5' : 'PE2'} tool execution complete`, {
            projectId: projectData.id,
            slug: slug,
            inputTokens: response.usage?.input_tokens,
            outputTokens: response.usage?.output_tokens,
            toolUserId: toolUserContext?.toolUserId || null,
            authenticated: authCheck.authenticated
        });

        res.json({
            success: true,
            data: {
                output: output,
                tool_name: projectData.name,
                model: model,
                usage: response.usage,
                authenticated: authCheck.authenticated,
                user: authCheck.authenticated ? {
                    id: toolUserContext.toolUserId,
                    email: toolUserContext.toolUserEmail
                } : null
            }
        });

    } catch (error) {
        logger.error('PE2 Runtime execute by slug error:', error);
        res.status(500).json({
            success: false,
            error: 'Execution failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2-runtime/execute
 * Execute a deployed PE2 tool
 */
router.post('/execute', async (req, res) => {
    try {
        const { tool_id, inputs, subdomain, stream = false } = req.body;

        // Validate input
        if (!tool_id || !inputs) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields',
                message: 'tool_id and inputs are required'
            });
        }

        logger.info(`PE2 Runtime: Executing tool ${tool_id} from subdomain ${subdomain}`);

        // Check if this is a PE2 project by checking deployment config
        let projectData;
        let isPE2Project = false;

        // First, try to find PE2 project directly by integer ID (if tool_id is numeric)
        if (!isNaN(tool_id)) {
            const pe2Result = await query(`
                SELECT p.*,
                       json_agg(
                           json_build_object(
                               'name', f.name,
                               'label', f.label,
                               'type', f.type,
                               'required', f.required,
                               'help_text', f.help_text,
                               'placeholder', f.placeholder
                           ) ORDER BY f.field_order
                       ) FILTER (WHERE f.id IS NOT NULL) as fields
                FROM pe2_projects p
                LEFT JOIN pe2_fields f ON f.project_id = p.id
                WHERE p.id = $1
                GROUP BY p.id
            `, [parseInt(tool_id)]);

            if (pe2Result.rows.length > 0) {
                projectData = pe2Result.rows[0];
                isPE2Project = true;
                logger.info(`Found PE2 project: ${projectData.name} (ID: ${projectData.id})`);
            }
        }

        // If not found as PE2 project, check deployments table for subdomain mapping
        if (!projectData && subdomain) {
            // First check if deployment exists but is inactive
            const inactiveCheck = await query(`
                SELECT d.*, pd.project_id as pe2_project_id
                FROM deployments d
                LEFT JOIN pe2_deployments pd ON pd.deployment_id = d.id
                WHERE d.subdomain = $1 AND d.status = 'inactive'
            `, [subdomain]);

            if (inactiveCheck.rows.length > 0) {
                return res.status(503).json({
                    success: false,
                    error: 'Tool temporarily disabled',
                    message: 'This tool has been temporarily disabled by its owner. Please check back later.'
                });
            }

            // Check for active deployment
            const deploymentResult = await query(`
                SELECT d.*, pd.project_id as pe2_project_id
                FROM deployments d
                LEFT JOIN pe2_deployments pd ON pd.deployment_id = d.id
                WHERE d.subdomain = $1 AND d.status = 'active'
            `, [subdomain]);

            if (deploymentResult.rows.length > 0) {
                const deployment = deploymentResult.rows[0];

                // Check if this is a PE2 deployment
                if (deployment.pe2_project_id) {
                    const pe2Result = await query(`
                        SELECT p.*,
                               json_agg(
                                   json_build_object(
                                       'name', f.name,
                                       'label', f.label,
                                       'type', f.type,
                                       'required', f.required,
                                       'help_text', f.help_text,
                                       'placeholder', f.placeholder
                                   ) ORDER BY f.field_order
                               ) FILTER (WHERE f.id IS NOT NULL) as fields
                        FROM pe2_projects p
                        LEFT JOIN pe2_fields f ON f.project_id = p.id
                        WHERE p.id = $1
                        GROUP BY p.id
                    `, [deployment.pe2_project_id]);

                    if (pe2Result.rows.length > 0) {
                        projectData = pe2Result.rows[0];
                        isPE2Project = true;
                        logger.info(`Found PE2 project via subdomain: ${projectData.name} (ID: ${projectData.id})`);
                    }
                } else if (deployment.deployment_config) {
                    // Check deployment_config for PE2 source
                    const config = typeof deployment.deployment_config === 'string'
                        ? JSON.parse(deployment.deployment_config)
                        : deployment.deployment_config;

                    if (config.source === 'pe2' && config.pe2_project_id) {
                        const pe2Result = await query(`
                            SELECT p.*,
                                   json_agg(
                                       json_build_object(
                                           'name', f.name,
                                           'label', f.label,
                                           'type', f.type,
                                           'required', f.required,
                                           'help_text', f.help_text,
                                           'placeholder', f.placeholder
                                       ) ORDER BY f.field_order
                                   ) FILTER (WHERE f.id IS NOT NULL) as fields
                            FROM pe2_projects p
                            LEFT JOIN pe2_fields f ON f.project_id = p.id
                            WHERE p.id = $1
                            GROUP BY p.id
                        `, [config.pe2_project_id]);

                        if (pe2Result.rows.length > 0) {
                            projectData = pe2Result.rows[0];
                            isPE2Project = true;
                            logger.info(`Found PE2 project via deployment config: ${projectData.name} (ID: ${projectData.id})`);
                        }
                    }
                }
            }
        }

        if (!projectData) {
            logger.error(`PE2 Runtime: Tool not found - tool_id: ${tool_id}, subdomain: ${subdomain}`);
            return res.status(404).json({
                success: false,
                error: 'Tool not found',
                message: 'The specified PE2 tool does not exist or is not deployed'
            });
        }

        // Validate required fields
        if (projectData.fields) {
            for (const field of projectData.fields) {
                if (field.required && !inputs[field.name]) {
                    return res.status(400).json({
                        success: false,
                        error: 'Missing required field',
                        message: `${field.label} is required`
                    });
                }
            }
        }

        // Check cache
        const inputHash = crypto.createHash('md5')
            .update(JSON.stringify(inputs))
            .digest('hex');
        const cacheKey = `pe2:exec:${projectData.id}:${inputHash}`;

        if (!req.body.skipCache && !stream && projectData.cache_enabled !== false) {
            const cached = await cache.get(cacheKey);
            if (cached) {
                logger.info(`Cache hit for PE2 tool ${projectData.id}`);
                return res.json({
                    success: true,
                    ...cached,
                    cached: true,
                    cached_at: cached.timestamp
                });
            }
        }

        // Build execution prompt
        let executionPrompt = projectData.execution_template || '';

        // Replace field placeholders with actual values
        for (const [key, value] of Object.entries(inputs)) {
            const regex = new RegExp(`{{${key}}}`, 'g');
            executionPrompt = executionPrompt.replace(regex, value || '');
        }

        // Execute with AI
        const startTime = Date.now();

        // Use tool's preferred model if set, otherwise use cost-optimized model
        const optimalModel = projectData.ai_model || await getOptimalModel(tool_id);

        logger.info(`Executing PE2 tool ${projectData.id} with AI model ${optimalModel}`);

        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: projectData.max_tokens || MAX_TOKENS,
            temperature: parseFloat(projectData.temperature) || 0.7,
            system: projectData.system_prompt,
            messages: [{
                role: 'user',
                content: executionPrompt
            }]
        });

        const executionTime = Date.now() - startTime;
        const output = message.content[0].text;
        const tokensUsed = message.usage.input_tokens + message.usage.output_tokens;
        const costIncurred = (message.usage.input_tokens / 1000) * 0.003 + (message.usage.output_tokens / 1000) * 0.015;

        // Update execution count
        await query(
            'UPDATE pe2_projects SET total_executions = total_executions + 1 WHERE id = $1',
            [projectData.id]
        );

        // Save to test runs for analytics
        await query(
            `INSERT INTO pe2_test_runs (
                project_id, user_id, test_type, test_inputs,
                output_text, execution_time_ms, tokens_used, cost_incurred
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
                projectData.id,
                projectData.user_id,
                'public_execution',
                JSON.stringify(inputs),
                output,
                executionTime,
                tokensUsed,
                costIncurred
            ]
        );

        // Save to gallery if enabled
        let galleryOutput = null;
        if (projectData.enable_public_gallery) {
            try {
                galleryOutput = await outputGalleryService.saveOutputForPE2({
                    projectId: projectData.id,
                    projectSlug: projectData.slug,
                    userId: null, // Anonymous for public execution
                    sessionId: req.sessionID || null,
                    inputs: inputs,
                    output: output,
                    tokensUsed: {
                        input: message.usage.input_tokens,
                        output: message.usage.output_tokens,
                        total: tokensUsed
                    },
                    modelUsed: projectData.ai_model || MODEL,
                    cost: costIncurred,
                    generationTimeMs: executionTime,
                    ipAddress: getClientIp(req),
                    userAgent: req.headers['user-agent'] || null,
                    isPublic: true
                });

                logger.info(`PE2 output saved to gallery: ${galleryOutput.id}`);
            } catch (galleryError) {
                logger.error('Failed to save PE2 output to gallery:', galleryError);
            }
        }

        // Cache the response
        const response = {
            success: true,
            result: output,
            tool_name: projectData.name,
            execution_time_ms: executionTime,
            tokens_used: tokensUsed,
            cost_incurred: costIncurred,
            timestamp: new Date().toISOString()
        };

        if (projectData.cache_enabled !== false) {
            const cacheTTL = projectData.cache_ttl || 3600;
            await cache.set(cacheKey, response, cacheTTL);
            logger.info(`Cached PE2 response for tool ${projectData.id} (TTL: ${cacheTTL}s)`);
        }

        // Add gallery info if saved
        if (galleryOutput) {
            response.gallery = {
                share_token: galleryOutput.share_token,
                share_url: `/o/${galleryOutput.share_token}`,
                gallery_url: `/gallery/${projectData.slug}`
            };
        }

        res.json(response);

    } catch (error) {
        logger.error('PE2 Runtime execution error:', error);
        res.status(500).json({
            success: false,
            error: 'Execution failed',
            message: error.message || 'Failed to execute PE2 tool'
        });
    }
});

/**
 * GET /api/pe2-runtime/pdf-styles
 * Get available PDF style templates
 */
router.get('/pdf-styles', async (req, res) => {
    try {
        // Get styles from service (includes static definitions)
        const styles = pe2PdfService.getAvailableStyles();

        // Also try to get from database for any custom styles
        try {
            const dbStyles = await query(`
                SELECT id, name, description, preview_image_url, config, display_order
                FROM pdf_style_templates
                WHERE is_active = true
                ORDER BY display_order
            `);

            // Merge database styles with static styles (DB takes precedence)
            if (dbStyles.rows.length > 0) {
                const styleMap = new Map(styles.map(s => [s.id, s]));
                dbStyles.rows.forEach(row => {
                    styleMap.set(row.id, {
                        id: row.id,
                        name: row.name,
                        description: row.description,
                        previewUrl: row.preview_image_url,
                        config: row.config,
                        displayOrder: row.display_order
                    });
                });

                res.json({
                    success: true,
                    styles: Array.from(styleMap.values()).sort((a, b) =>
                        (a.displayOrder || 0) - (b.displayOrder || 0)
                    )
                });
                return;
            }
        } catch (dbError) {
            // Database not available, use static styles
            logger.warn('Could not fetch PDF styles from database:', dbError.message);
        }

        res.json({
            success: true,
            styles
        });

    } catch (error) {
        logger.error('Get PDF styles error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get PDF styles',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2-runtime/generate-pdf
 * Generate PDF from PE2 tool result with optional styling and QR code
 */
router.post('/generate-pdf', async (req, res) => {
    try {
        const {
            project_id,
            project_name,
            project_slug,
            inputs,
            output,
            stats,
            generated_image_path,
            save_to_files = false,
            style = 'clean-modern',
            qr_enabled = false
        } = req.body;

        // Validate input
        if (!project_id || !project_name || !output) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields',
                message: 'project_id, project_name, and output are required'
            });
        }

        // Get user ID if authenticated
        const userId = req.user?.id || req.session?.userId;
        const isAuthenticated = !!userId;

        // Generate styled PDF using new method
        const pdfInfo = await pe2PdfService.generateStyledPDF({
            projectId: project_id,
            projectName: project_name,
            toolSlug: project_slug || '',
            inputs: inputs || {},
            output,
            stats: stats || {},
            userId: userId || crypto.randomUUID(), // Use random UUID for anonymous users
            generatedImage: generated_image_path,
            saveToFiles: save_to_files && isAuthenticated, // Only save if user is authenticated
            style: style,
            qrEnabled: qr_enabled
        });

        logger.info('PE2 styled PDF generated via API', {
            projectId: project_id,
            userId,
            style,
            qrEnabled: qr_enabled,
            savedToFiles: pdfInfo.savedToFiles
        });

        // Build response
        const response = {
            success: true,
            pdf: {
                filename: pdfInfo.filename,
                fileSize: pdfInfo.fileSize,
                downloadUrl: `/api/pe2-runtime/download-temp/${pdfInfo.filename}`,
                savedToFiles: pdfInfo.savedToFiles,
                savedFileId: pdfInfo.savedFileId,
                shareUrl: pdfInfo.shareUrl,
                style: style,
                qrEnabled: qr_enabled
            }
        };

        // Add save prompt for non-authenticated users
        if (!isAuthenticated) {
            response.savePrompt = {
                show: true,
                title: 'Save to Your Profile',
                message: 'Create a free account to save this PDF to your profile and access it anytime.',
                loginUrl: '/login.html?redirect=' + encodeURIComponent(`/public/tool.html?slug=${project_slug}`),
                registerUrl: '/register.html?redirect=' + encodeURIComponent(`/public/tool.html?slug=${project_slug}`)
            };
        }

        res.json(response);

    } catch (error) {
        logger.error('PE2 PDF generation error:', error);
        res.status(500).json({
            success: false,
            error: 'PDF generation failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2-runtime/save-to-profile
 * Save a temporary PDF to user's profile (requires authentication)
 */
router.post('/save-to-profile', async (req, res) => {
    try {
        const {
            filename,
            project_id,
            project_name,
            project_slug,
            inputs,
            metadata
        } = req.body;

        // Validate input
        if (!filename || !project_id || !project_name) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields',
                message: 'filename, project_id, and project_name are required'
            });
        }

        // Require authentication
        const userId = req.user?.id || req.session?.userId;
        if (!userId) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'You must be logged in to save files to your profile',
                loginUrl: '/login.html',
                registerUrl: '/register.html'
            });
        }

        // Validate filename (prevent directory traversal)
        if (filename.includes('..') || filename.includes('/')) {
            return res.status(400).json({
                success: false,
                error: 'Invalid filename'
            });
        }

        // Find the temporary file
        const storageDir = process.env.FILE_STORAGE_DIR || '/opt/prompt-machine/user-files';
        const glob = require('glob');
        const pattern = path.join(storageDir, 'generated', '**', filename);
        const files = glob.sync(pattern);

        if (files.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'File not found',
                message: 'The temporary file has expired or does not exist. Please regenerate the PDF.'
            });
        }

        const tempFilePath = files[0];

        // Save to user's permanent files
        const savedFile = await pe2FileStorageService.saveToUserFiles({
            userId,
            projectId: project_id,
            projectName: project_name,
            fileType: 'pdf',
            fileData: tempFilePath,
            filename: filename,
            metadata: {
                ...metadata,
                originalSlug: project_slug,
                savedFromTemp: true,
                savedAt: new Date().toISOString()
            },
            inputs: inputs || {}
        });

        logger.info('PE2 PDF saved to user profile', {
            userId,
            projectId: project_id,
            fileId: savedFile.id,
            filename
        });

        res.json({
            success: true,
            message: 'PDF saved to your profile successfully!',
            file: {
                id: savedFile.id,
                filename: savedFile.filename,
                fileSize: savedFile.fileSize,
                downloadUrl: savedFile.downloadUrl,
                shareUrl: savedFile.shareUrl,
                createdAt: savedFile.createdAt
            }
        });

    } catch (error) {
        logger.error('Save to profile error:', error);
        res.status(500).json({
            success: false,
            error: 'Save failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2-runtime/generate-image
 * Generate AI image for PE2 tool
 */
router.post('/generate-image', async (req, res) => {
    try {
        const {
            project_id,
            project_name,
            prompt,
            tool_output,
            style = {},
            provider = 'openai',
            save_to_files = false
        } = req.body;

        // Validate input
        if (!project_id || !project_name) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields',
                message: 'project_id and project_name are required'
            });
        }

        if (!prompt && !tool_output) {
            return res.status(400).json({
                success: false,
                error: 'Missing prompt',
                message: 'Either prompt or tool_output is required'
            });
        }

        // Get user ID if authenticated
        const userId = req.user?.id || req.session?.userId;

        if (!userId) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'You must be logged in to generate images'
            });
        }

        // Generate image
        let imageInfo;
        if (tool_output && !prompt) {
            // Generate from tool output
            imageInfo = await pe2ImageService.generateFromToolOutput({
                toolOutput: tool_output,
                projectName: project_name,
                projectId: project_id,
                userId,
                inputs: req.body.inputs || {}
            });
        } else {
            // Generate from explicit prompt
            imageInfo = await pe2ImageService.generateImage({
                prompt,
                projectName: project_name,
                projectId: project_id,
                userId,
                style,
                provider
            });
        }

        // Save to user files if requested
        if (save_to_files) {
            const savedFile = await pe2FileStorageService.saveToUserFiles({
                userId,
                projectId: project_id,
                projectName: project_name,
                fileType: 'image',
                fileData: imageInfo.absolutePath,
                filename: imageInfo.filename,
                metadata: imageInfo.metadata,
                inputs: req.body.inputs || {}
            });

            imageInfo.savedToFiles = true;
            imageInfo.savedFileId = savedFile.id;
            imageInfo.shareUrl = savedFile.shareUrl;
        }

        logger.info('PE2 Image generated via API', {
            projectId: project_id,
            userId,
            provider,
            savedToFiles: save_to_files
        });

        res.json({
            success: true,
            image: {
                filename: imageInfo.filename,
                fileSize: imageInfo.fileSize,
                imageUrl: `/api/pe2-runtime/download-temp/${imageInfo.filename}`,
                savedToFiles: imageInfo.savedToFiles || false,
                savedFileId: imageInfo.savedFileId,
                shareUrl: imageInfo.shareUrl,
                metadata: imageInfo.metadata
            }
        });

    } catch (error) {
        logger.error('PE2 Image generation error:', error);
        res.status(500).json({
            success: false,
            error: 'Image generation failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2-runtime/save-result
 * Save PE2 tool result to user's files
 */
router.post('/save-result', async (req, res) => {
    try {
        const {
            project_id,
            project_name,
            file_type,
            file_path,
            inputs,
            metadata
        } = req.body;

        // Validate input
        if (!project_id || !project_name || !file_type || !file_path) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields',
                message: 'project_id, project_name, file_type, and file_path are required'
            });
        }

        // Get user ID - authentication required
        const userId = req.user?.id || req.session?.userId;
        if (!userId) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'You must be logged in to save files'
            });
        }

        // Save to user files
        const savedFile = await pe2FileStorageService.saveToUserFiles({
            userId,
            projectId: project_id,
            projectName: project_name,
            fileType: file_type,
            fileData: file_path,
            filename: path.basename(file_path),
            metadata: metadata || {},
            inputs: inputs || {}
        });

        logger.info('PE2 result saved to user files', {
            projectId: project_id,
            userId,
            fileId: savedFile.id,
            fileType: file_type
        });

        res.json({
            success: true,
            file: {
                id: savedFile.id,
                filename: savedFile.filename,
                fileSize: savedFile.fileSize,
                fileType: savedFile.fileType,
                downloadUrl: savedFile.downloadUrl,
                shareUrl: savedFile.shareUrl,
                createdAt: savedFile.createdAt
            }
        });

    } catch (error) {
        logger.error('PE2 save result error:', error);
        res.status(500).json({
            success: false,
            error: 'Save failed',
            message: error.message
        });
    }
});

/**
 * GET /api/pe2-runtime/download/:fileId
 * Download a PE2-generated file by ID or share token
 */
router.get('/download/:fileId', async (req, res) => {
    try {
        const { fileId } = req.params;
        const userId = req.user?.id || req.session?.userId;

        let fileInfo;

        // Check if fileId is a UUID (file ID) or hex string (share token)
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

        if (uuidRegex.test(fileId)) {
            // File ID - requires authentication
            if (!userId) {
                return res.status(401).json({
                    success: false,
                    error: 'Authentication required',
                    message: 'You must be logged in to download this file'
                });
            }
            fileInfo = await pe2FileStorageService.getFileById(userId, fileId);
        } else {
            // Share token - public access
            fileInfo = await pe2FileStorageService.getFileByShareToken(fileId);
        }

        // Set headers for file download
        res.setHeader('Content-Type', fileInfo.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${fileInfo.filename}"`);

        // Stream file
        const fs = require('fs');
        const fileStream = fs.createReadStream(fileInfo.filePath);
        fileStream.pipe(res);

        logger.info('PE2 file downloaded', {
            fileId: fileInfo.id,
            userId,
            filename: fileInfo.filename
        });

    } catch (error) {
        logger.error('PE2 file download error:', error);
        res.status(404).json({
            success: false,
            error: 'File not found',
            message: error.message
        });
    }
});

/**
 * GET /api/pe2-runtime/download-temp/:filename
 * Download a temporarily generated file (for anonymous users)
 */
router.get('/download-temp/:filename', async (req, res) => {
    try {
        const { filename } = req.params;

        // Validate filename (prevent directory traversal)
        if (filename.includes('..') || filename.includes('/')) {
            return res.status(400).json({
                success: false,
                error: 'Invalid filename'
            });
        }

        // Construct file path (temporary files are stored in generated directory)
        const storageDir = process.env.FILE_STORAGE_DIR || '/opt/prompt-machine/user-files';

        // Try to find the file in any user's generated directory
        const glob = require('glob');
        const pattern = path.join(storageDir, 'generated', '**', filename);
        const files = glob.sync(pattern);

        if (files.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'File not found'
            });
        }

        const filePath = files[0];

        // Determine mime type from filename
        const ext = path.extname(filename).toLowerCase();
        const mimeTypes = {
            '.pdf': 'application/pdf',
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.gif': 'image/gif'
        };
        const mimeType = mimeTypes[ext] || 'application/octet-stream';

        // Set headers for file download
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

        // Stream file
        const fs = require('fs');
        const fileStream = fs.createReadStream(filePath);
        fileStream.pipe(res);

        logger.info('PE2 temp file downloaded', { filename });

    } catch (error) {
        logger.error('PE2 temp file download error:', error);
        res.status(500).json({
            success: false,
            error: 'Download failed',
            message: error.message
        });
    }
});

/**
 * GET /api/pe2-runtime/user-files
 * Get user's PE2-generated files
 */
router.get('/user-files', async (req, res) => {
    try {
        // Get user ID - authentication required
        const userId = req.user?.id || req.session?.userId;
        if (!userId) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'You must be logged in to view your files'
            });
        }

        const { file_type, project_id, limit, offset } = req.query;

        const files = await pe2FileStorageService.getUserPE2Files(userId, {
            fileType: file_type,
            projectId: project_id ? parseInt(project_id) : undefined,
            limit: limit ? parseInt(limit) : 50,
            offset: offset ? parseInt(offset) : 0
        });

        // Get storage summary
        const storageSummary = await pe2FileStorageService.getUserStorageSummary(userId);

        res.json({
            success: true,
            files,
            storage: storageSummary,
            total: files.length
        });

    } catch (error) {
        logger.error('Get user files error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to retrieve files',
            message: error.message
        });
    }
});

/**
 * DELETE /api/pe2-runtime/user-files/:fileId
 * Delete a user's PE2-generated file
 */
router.delete('/user-files/:fileId', async (req, res) => {
    try {
        const { fileId } = req.params;

        // Get user ID - authentication required
        const userId = req.user?.id || req.session?.userId;
        if (!userId) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'You must be logged in to delete files'
            });
        }

        await pe2FileStorageService.deleteUserFile(userId, fileId);

        logger.info('PE2 file deleted', { userId, fileId });

        res.json({
            success: true,
            message: 'File deleted successfully'
        });

    } catch (error) {
        logger.error('Delete file error:', error);
        res.status(500).json({
            success: false,
            error: 'Delete failed',
            message: error.message
        });
    }
});

module.exports = router;