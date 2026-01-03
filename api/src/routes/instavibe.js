// InstaVibe API Routes
// Endpoints for conversational web application builder

const express = require('express');
const router = express.Router();
const { body, param, query: validateQuery, validationResult } = require('express-validator');
const { authenticate } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permissions');
const { query, transaction } = require('../config/database');
const { logger } = require('../utils/logger');
const conversationService = require('../services/instavibeConversation');
const codeGeneratorService = require('../services/instavibeCodeGenerator');
const deploymentService = require('../services/deploymentService');
const gamificationService = require('../services/gamificationService');
const referralService = require('../services/referralService');
const emailCaptureService = require('../services/emailCaptureService');
const tierService = require('../services/tierService');
const DeploymentInjector = require('../services/deploymentInjector');
const directoryService = require('../services/directoryService');
const fs = require('fs').promises;
const path = require('path');

/**
 * GET /api/instavibe/projects
 * List user's InstaVibe projects
 */
router.get('/projects',
    authenticate,
    checkPermission('instavibe', 'view'),
    async (req, res) => {
        try {
            const { status, limit = 50, offset = 0, admin_mode } = req.query;

            // Check if user is super_admin and admin_mode is requested
            const isAdminMode = admin_mode === 'true' && req.user.role === 'super_admin';

            let queryStr = `
                SELECT
                    ip.*,
                    COALESCE(u.first_name || ' ' || u.last_name, u.email) as owner_name,
                    u.email as owner_email,
                    d.subdomain,
                    d.status as deployment_status,
                    (SELECT COUNT(*) FROM instavibe_analytics WHERE project_id = ip.id) as total_interactions
                FROM instavibe_projects ip
                LEFT JOIN deployments d ON ip.deployment_id = d.id
                LEFT JOIN users u ON ip.user_id = u.id
                ${isAdminMode ? '' : 'WHERE ip.user_id = $1'}
            `;

            const params = [];
            let paramIndex = 1;

            if (!isAdminMode) {
                params.push(req.user.id);
                paramIndex++;
            }

            if (status) {
                queryStr += ` ${isAdminMode ? 'WHERE' : 'AND'} ip.status = $${paramIndex}`;
                params.push(status);
                paramIndex++;
            }

            queryStr += ` ORDER BY ip.updated_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
            params.push(limit, offset);

            const result = await query(queryStr, params);

            // Get total count
            let countQuery = `SELECT COUNT(*) FROM instavibe_projects`;
            const countParams = [];

            if (!isAdminMode) {
                countQuery += ' WHERE user_id = $1';
                countParams.push(req.user.id);

                if (status) {
                    countQuery += ' AND status = $2';
                    countParams.push(status);
                }
            } else if (status) {
                countQuery += ' WHERE status = $1';
                countParams.push(status);
            }

            const countResult = await query(countQuery, countParams);

            res.json({
                success: true,
                projects: result.rows,
                total: parseInt(countResult.rows[0].count),
                limit: parseInt(limit),
                offset: parseInt(offset),
                admin_mode: isAdminMode
            });

        } catch (error) {
            logger.error('Error fetching InstaVibe projects:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch projects'
            });
        }
    }
);

/**
 * POST /api/instavibe/projects
 * Create new InstaVibe project
 */
router.post('/projects',
    authenticate,
    checkPermission('instavibe', 'create'),
    [
        body('name').trim().notEmpty().withMessage('Project name is required'),
        body('initial_message').trim().notEmpty().withMessage('Initial message is required')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            const { name, initial_message } = req.body;

            // Check project limit using granular permission system
            const projectCount = await query(
                'SELECT COUNT(*) FROM instavibe_projects WHERE user_id = $1 AND status != $2',
                [req.user.id, 'archived']
            );

            const currentCount = parseInt(projectCount.rows[0].count);
            const limit = await tierService.getInstaVibeProjectLimit(req.user.id);
            const tierInfo = await tierService.getUserTierInfo(req.user.id, 'instavibe');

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

            // Generate unique slug
            const baseSlug = name.toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-+|-+$/g, '');

            let slug = baseSlug;
            let slugCounter = 1;
            let slugExists = true;

            while (slugExists) {
                const checkResult = await query(
                    'SELECT id FROM instavibe_projects WHERE slug = $1',
                    [slug]
                );

                if (checkResult.rows.length === 0) {
                    slugExists = false;
                } else {
                    slug = `${baseSlug}-${slugCounter}`;
                    slugCounter++;
                }
            }

            // Create project
            const result = await query(`
                INSERT INTO instavibe_projects (
                    user_id, name, slug, status,
                    conversation_history, conversation_metadata
                ) VALUES ($1, $2, $3, 'draft', '[]'::jsonb, '{}'::jsonb)
                RETURNING *
            `, [req.user.id, name, slug]);

            const project = result.rows[0];

            // Start conversation with initial message
            const conversationResult = await conversationService.handleConversation({
                projectId: project.id,
                userId: req.user.id,
                userMessage: initial_message,
                conversationHistory: [],
                metadata: {}
            });

            // Check and award achievements (non-blocking)
            gamificationService.checkAndAwardAchievements(req.user.id, 'app_created')
                .catch(err => logger.error('Achievement check failed:', err));

            res.status(201).json({
                success: true,
                project: project,
                conversation: conversationResult
            });

        } catch (error) {
            logger.error('Error creating InstaVibe project:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to create project'
            });
        }
    }
);

/**
 * GET /api/instavibe/projects/:id
 * Get project details
 */
router.get('/projects/:id',
    authenticate,
    checkPermission('instavibe', 'view'),
    [param('id').isUUID().withMessage('Invalid project ID')],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            const result = await query(`
                SELECT
                    ip.*,
                    d.subdomain,
                    d.custom_domain,
                    d.status as deployment_status,
                    d.deployed_at
                FROM instavibe_projects ip
                LEFT JOIN deployments d ON ip.deployment_id = d.id
                WHERE ip.id = $1 AND ip.user_id = $2
            `, [req.params.id, req.user.id]);

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: 'Not found',
                    message: 'Project not found'
                });
            }

            res.json({
                success: true,
                project: result.rows[0]
            });

        } catch (error) {
            logger.error('Error fetching project:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch project'
            });
        }
    }
);

/**
 * GET /api/instavibe/projects/:id/app
 * Get generated app code and metadata
 */
router.get('/projects/:id/app',
    authenticate,
    checkPermission('instavibe', 'view'),
    [param('id').isUUID().withMessage('Invalid project ID')],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            const result = await query(`
                SELECT *
                FROM instavibe_projects
                WHERE id = $1 AND user_id = $2
            `, [req.params.id, req.user.id]);

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: 'Not found',
                    message: 'Project not found'
                });
            }

            const project = result.rows[0];

            // Check if app has been generated
            if (project.status !== 'generated' && project.status !== 'active') {
                return res.status(400).json({
                    error: 'Not ready',
                    message: 'App has not been generated yet',
                    status: project.status
                });
            }

            // Return app data in format expected by frontend
            res.json({
                success: true,
                app: {
                    appId: project.id,
                    code: (project.generated_code?.final || project.generated_code?.html || ''),
                    metadata: {
                        name: project.name,
                        subdomain: project.subdomain,
                        type: project.app_type || 'web-app',
                        description: project.description || ''
                    }
                }
            });

        } catch (error) {
            logger.error('Error fetching generated app:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch generated app'
            });
        }
    }
);

/**
 * POST /api/instavibe/projects/:id/conversation
 * Continue conversation for a project
 */
router.post('/projects/:id/conversation',
    authenticate,
    checkPermission('instavibe', 'edit'),
    [
        param('id').isUUID().withMessage('Invalid project ID'),
        body('message').trim().notEmpty().withMessage('Message is required')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            // Verify project ownership
            const projectResult = await query(
                'SELECT * FROM instavibe_projects WHERE id = $1 AND user_id = $2',
                [req.params.id, req.user.id]
            );

            if (projectResult.rows.length === 0) {
                return res.status(404).json({
                    error: 'Not found',
                    message: 'Project not found'
                });
            }

            const project = projectResult.rows[0];
            const conversationHistory = project.conversation_history || [];
            const metadata = project.conversation_metadata || {};

            // Handle conversation
            const conversationResult = await conversationService.handleConversation({
                projectId: project.id,
                userId: req.user.id,
                userMessage: req.body.message,
                conversationHistory: conversationHistory,
                metadata: metadata
            });

            res.json({
                success: true,
                ...conversationResult
            });

        } catch (error) {
            logger.error('Error in conversation:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to process conversation'
            });
        }
    }
);

/**
 * POST /api/instavibe/projects/:id/generate
 * Generate application code from conversation
 */
router.post('/projects/:id/generate',
    authenticate,
    checkPermission('instavibe', 'create'),
    [
        param('id').isUUID().withMessage('Invalid project ID'),
        body('advertising_enabled').optional().isBoolean()
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            // Verify project ownership
            const projectResult = await query(
                'SELECT * FROM instavibe_projects WHERE id = $1 AND user_id = $2',
                [req.params.id, req.user.id]
            );

            if (projectResult.rows.length === 0) {
                return res.status(404).json({
                    error: 'Not found',
                    message: 'Project not found'
                });
            }

            const project = projectResult.rows[0];
            const conversationHistory = project.conversation_history || [];

            if (conversationHistory.length === 0) {
                return res.status(400).json({
                    error: 'Validation error',
                    message: 'No conversation history found. Please start a conversation first.'
                });
            }

            // Update status to generating
            await query(
                'UPDATE instavibe_projects SET status = $1 WHERE id = $2',
                ['generating', project.id]
            );

            // Generate application code
            const generationResult = await codeGeneratorService.generateApplication({
                projectId: project.id,
                userId: req.user.id,
                conversationHistory: conversationHistory,
                advertisingEnabled: req.body.advertising_enabled || false
            });

            if (!generationResult.success) {
                // Revert status
                await query(
                    'UPDATE instavibe_projects SET status = $1 WHERE id = $2',
                    ['draft', project.id]
                );

                return res.status(500).json({
                    error: 'Generation failed',
                    message: generationResult.error
                });
            }

            res.json({
                success: true,
                ...generationResult
            });

        } catch (error) {
            logger.error('Error generating application:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to generate application'
            });
        }
    }
);

/**
 * POST /api/instavibe/projects/:id/regenerate
 * Regenerate application code with updated prompts/templates
 * Useful for applying new features to existing apps without re-conversing
 */
router.post('/projects/:id/regenerate',
    authenticate,
    checkPermission('instavibe', 'create'),
    [
        param('id').isUUID().withMessage('Invalid project ID'),
        body('advertising_enabled').optional().isBoolean(),
        body('auto_redeploy').optional().isBoolean()
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            // Verify project ownership
            const projectResult = await query(
                'SELECT * FROM instavibe_projects WHERE id = $1 AND user_id = $2',
                [req.params.id, req.user.id]
            );

            if (projectResult.rows.length === 0) {
                return res.status(404).json({
                    error: 'Not found',
                    message: 'Project not found'
                });
            }

            const project = projectResult.rows[0];
            const conversationHistory = project.conversation_history || [];

            // Check if project has conversation history
            if (conversationHistory.length === 0) {
                return res.status(400).json({
                    error: 'Validation error',
                    message: 'No conversation history found. Cannot regenerate without conversation data.'
                });
            }

            // Check if project has existing generated code
            if (!project.generated_code || Object.keys(project.generated_code).length === 0) {
                return res.status(400).json({
                    error: 'Validation error',
                    message: 'No existing generated code found. Please use the /generate endpoint first.'
                });
            }

            logger.info(`Regenerating code for project ${project.id} (${project.name})`);

            // Update status to regenerating
            await query(
                'UPDATE instavibe_projects SET status = $1 WHERE id = $2',
                ['generating', project.id]
            );

            // Regenerate application code with existing conversation
            const generationResult = await codeGeneratorService.generateApplication({
                projectId: project.id,
                userId: req.user.id,
                conversationHistory: conversationHistory,
                advertisingEnabled: req.body.advertising_enabled !== undefined
                    ? req.body.advertising_enabled
                    : (project.advertising_config?.enabled || false)
            });

            if (!generationResult.success) {
                // Revert status to previous
                const previousStatus = project.is_deployed ? 'deployed' : 'ready';
                await query(
                    'UPDATE instavibe_projects SET status = $1 WHERE id = $2',
                    [previousStatus, project.id]
                );

                return res.status(500).json({
                    error: 'Regeneration failed',
                    message: generationResult.error
                });
            }

            logger.info(`Code regeneration successful for project ${project.id}`);

            // Auto-redeploy if requested and project is already deployed
            let redeploymentResult = null;
            if (req.body.auto_redeploy && project.is_deployed && project.deployment_url) {
                try {
                    // Extract subdomain from deployment URL
                    const urlMatch = project.deployment_url.match(/https?:\/\/([^.]+)\./);
                    if (urlMatch && urlMatch[1]) {
                        const subdomain = urlMatch[1];
                        logger.info(`Auto-redeploying ${subdomain} after regeneration`);

                        // Trigger redeployment (this will use the new generated code)
                        // Note: We don't await this to avoid timeout, just trigger it
                        const deploymentPath = path.join('/opt/prompt-machine/deployed-tools', subdomain);

                        // Get updated project with new generated code
                        const updatedProjectResult = await query(
                            'SELECT * FROM instavibe_projects WHERE id = $1',
                            [project.id]
                        );
                        const updatedProject = updatedProjectResult.rows[0];

                        // Get advertising configuration
                        const advertisingConfig = updatedProject.advertising_config || { enabled: false };

                        // Use deployment injector
                        let finalHTML = await DeploymentInjector.injectAll({
                            html: updatedProject.generated_code.final,
                            appName: updatedProject.name,
                            moduleName: 'InstaVibe',
                            moduleSlug: 'instavibe',
                            subdomain: subdomain,
                            userId: req.user.id,
                            toolId: updatedProject.id,
                            advertisingConfig: advertisingConfig,
                            customLinks: [],
                            additionalFooterLinks: [],
                            analytics: {},
                            options: {
                                injectHeader: false,  // Disabled - InstaVibe uses dynamic header loading
                                injectFooter: false,  // Disabled - InstaVibe uses dynamic footer loading
                                injectAds: advertisingConfig.enabled,
                                injectTierInfo: true,
                                injectFeatureGate: true,
                                injectCookieConsent: advertisingConfig.enabled,
                                showBreadcrumbs: false,
                                showAnalytics: false
                            }
                        });

                        // Inject app ID into DEPLOYED_APP_CONFIG for disable check
                        if (finalHTML.includes('window.DEPLOYED_APP_CONFIG')) {
                            finalHTML = finalHTML.replace(
                                'window.DEPLOYED_APP_CONFIG = {',
                                `window.DEPLOYED_APP_CONFIG = {\n            appId: '${updatedProject.id}',`
                            );
                        }

                        // Inject disable-check script before closing body tag
                        finalHTML = finalHTML.replace(
                            '</body>',
                            `    <script src="https://prompt-machine.com/components/deployed-app-disable-check.js" defer></script>\n</body>`
                        );

                        // Write updated index.html
                        await fs.writeFile(
                            path.join(deploymentPath, 'index.html'),
                            finalHTML,
                            'utf8'
                        );

                        // Write updated app.js if it exists
                        if (updatedProject.generated_code.js) {
                            await fs.writeFile(
                                path.join(deploymentPath, 'app.js'),
                                updatedProject.generated_code.js,
                                'utf8'
                            );
                        }

                        logger.info(`Auto-redeployment completed for ${subdomain}`);
                        redeploymentResult = {
                            success: true,
                            subdomain: subdomain,
                            url: project.deployment_url
                        };
                    }
                } catch (redeployError) {
                    logger.error('Auto-redeploy failed after regeneration:', redeployError);
                    redeploymentResult = {
                        success: false,
                        error: redeployError.message
                    };
                }
            }

            res.json({
                success: true,
                message: 'Code regenerated successfully with updated prompts',
                regeneration: generationResult,
                redeployment: redeploymentResult,
                project: {
                    id: project.id,
                    name: project.name,
                    is_deployed: project.is_deployed,
                    deployment_url: project.deployment_url
                }
            });

        } catch (error) {
            logger.error('Error regenerating application:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to regenerate application'
            });
        }
    }
);

/**
 * GET /api/instavibe/projects/:id/preview
 * Get preview HTML for project (public endpoint with token)
 */
router.get('/projects/:id/preview',
    [param('id').isUUID().withMessage('Invalid project ID')],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            // Check if authenticated via header or token query param
            let userId = null;
            const authHeader = req.headers.authorization;
            const tokenParam = req.query.token;

            if (authHeader && authHeader.startsWith('Bearer ')) {
                const token = authHeader.substring(7);
                try {
                    const jwt = require('jsonwebtoken');
                    const decoded = jwt.verify(token, process.env.JWT_SECRET);
                    userId = decoded.id;
                } catch (err) {
                    // Invalid token, continue to check tokenParam
                }
            }

            if (!userId && tokenParam) {
                try {
                    const jwt = require('jsonwebtoken');
                    const decoded = jwt.verify(tokenParam, process.env.JWT_SECRET);
                    userId = decoded.id;
                } catch (err) {
                    return res.status(401).json({
                        error: 'Authentication required',
                        message: 'Invalid or expired token'
                    });
                }
            }

            if (!userId) {
                return res.status(401).json({
                    error: 'Authentication required',
                    message: 'No authorization provided'
                });
            }

            const result = await query(
                'SELECT generated_code FROM instavibe_projects WHERE id = $1 AND user_id = $2',
                [req.params.id, userId]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: 'Not found',
                    message: 'Project not found or you do not have permission to view it'
                });
            }

            const generatedCode = result.rows[0].generated_code;

            if (!generatedCode || !generatedCode.final) {
                return res.status(404).json({
                    error: 'Not found',
                    message: 'No generated code available. Please generate the application first.'
                });
            }

            // Return HTML for preview
            res.setHeader('Content-Type', 'text/html');
            res.send(generatedCode.final);

        } catch (error) {
            logger.error('Error fetching preview:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch preview'
            });
        }
    }
);

/**
 * POST /api/instavibe/projects/:id/deploy
 * Deploy project to subdomain
 */
router.post('/projects/:id/deploy',
    authenticate,
    checkPermission('instavibe', 'deploy'),
    [
        param('id').isUUID().withMessage('Invalid project ID'),
        body('subdomain').trim().notEmpty().withMessage('Subdomain is required')
            .matches(/^[a-z0-9-]+$/).withMessage('Invalid subdomain format')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            // Verify project ownership
            const projectResult = await query(
                'SELECT * FROM instavibe_projects WHERE id = $1 AND user_id = $2',
                [req.params.id, req.user.id]
            );

            if (projectResult.rows.length === 0) {
                return res.status(404).json({
                    error: 'Not found',
                    message: 'Project not found'
                });
            }

            const project = projectResult.rows[0];

            if (!project.generated_code || !project.generated_code.final) {
                return res.status(400).json({
                    error: 'Validation error',
                    message: 'No generated code available. Please generate the application first.'
                });
            }

            // Check if subdomain is available
            const subdomainCheck = await query(
                'SELECT id, deployment_config FROM deployments WHERE subdomain = $1',
                [req.body.subdomain]
            );

            let deployment;
            const isUpdate = subdomainCheck.rows.length > 0;

            if (isUpdate) {
                // Check if this deployment belongs to the user's project
                const existingConfig = subdomainCheck.rows[0].deployment_config;
                const existingUserId = existingConfig?.user_id;
                const existingProjectId = existingConfig?.project_id;

                // Only allow overwrite if:
                // 1. User owns the existing deployment, OR
                // 2. User is updating the same project
                if (existingUserId !== req.user.id && existingProjectId !== project.id) {
                    return res.status(409).json({
                        error: 'Conflict',
                        message: 'Subdomain already in use by another user'
                    });
                }

                // Update existing deployment
                const updateResult = await query(`
                    UPDATE deployments
                    SET version = $1, status = 'pending',
                        deployment_config = $2,
                        updated_at = NOW()
                    WHERE subdomain = $3
                    RETURNING *
                `, [
                    '1.0.0',
                    JSON.stringify({ instavibe: true, user_id: req.user.id, project_id: project.id }),
                    req.body.subdomain
                ]);
                deployment = updateResult.rows[0];
                logger.info(`Updating existing deployment: ${req.body.subdomain}`);
            } else {
                // Create new deployment record
                const deploymentResult = await query(`
                    INSERT INTO deployments (
                        subdomain, version, status, deployment_config
                    ) VALUES ($1, $2, 'pending', $3)
                    RETURNING *
                `, [
                    req.body.subdomain,
                    '1.0.0',
                    JSON.stringify({ instavibe: true, user_id: req.user.id, project_id: project.id })
                ]);
                deployment = deploymentResult.rows[0];
                logger.info(`Creating new deployment: ${req.body.subdomain}`);
            }

            // Create deployment directory and files
            const deploymentPath = path.join('/opt/prompt-machine/deployed-tools', req.body.subdomain);
            const deploymentUrl = `https://${req.body.subdomain}.tool.prompt-machine.com`;

            try {
                // Create directory structure
                await fs.mkdir(deploymentPath, { recursive: true });
                await fs.mkdir(path.join(deploymentPath, 'images'), { recursive: true });

                // Get advertising configuration
                const advertisingConfig = project.advertising_config || { enabled: false };

                // Use standardized deployment injector service
                logger.info(`Injecting standardized components into ${req.body.subdomain}`);

                let finalHTML = await DeploymentInjector.injectAll({
                    html: project.generated_code.final,
                    appName: project.name,
                    moduleName: 'InstaVibe',
                    moduleSlug: 'instavibe',
                    subdomain: req.body.subdomain,
                    userId: req.user.id,
                    toolId: project.id,
                    advertisingConfig: advertisingConfig,
                    customLinks: [],
                    additionalFooterLinks: [],
                    analytics: {},
                    options: {
                        injectHeader: false,  // Disabled - InstaVibe uses dynamic header loading
                        injectFooter: false,  // Disabled - InstaVibe uses dynamic footer loading
                        injectAds: advertisingConfig.enabled,
                        injectTierInfo: true,
                        injectFeatureGate: true,
                        injectCookieConsent: advertisingConfig.enabled,
                        showBreadcrumbs: false,  // Not needed without header injection
                        showAnalytics: false
                    }
                });

                // Inject app ID into DEPLOYED_APP_CONFIG for disable check
                if (finalHTML.includes('window.DEPLOYED_APP_CONFIG')) {
                    finalHTML = finalHTML.replace(
                        'window.DEPLOYED_APP_CONFIG = {',
                        `window.DEPLOYED_APP_CONFIG = {\n            appId: '${project.id}',`
                    );
                }

                // Inject disable-check script before closing body tag
                finalHTML = finalHTML.replace(
                    '</body>',
                    `    <script src="https://prompt-machine.com/components/deployed-app-disable-check.js" defer></script>\n</body>`
                );

                // Write index.html
                await fs.writeFile(
                    path.join(deploymentPath, 'index.html'),
                    finalHTML,
                    'utf8'
                );

                // Generate and write PWA manifest
                const manifest = {
                    name: project.name,
                    short_name: project.name.length > 12 ? project.name.substring(0, 12) : project.name,
                    description: project.description || 'A web application built with InstaVibe',
                    start_url: '/',
                    display: 'standalone',
                    background_color: '#ffffff',
                    theme_color: '#6366f1',
                    orientation: 'any',
                    categories: [project.app_type || 'utilities', 'productivity'],
                    icons: [
                        {
                            src: '/images/icon-192.png',
                            sizes: '192x192',
                            type: 'image/png',
                            purpose: 'any maskable'
                        },
                        {
                            src: '/images/icon-512.png',
                            sizes: '512x512',
                            type: 'image/png',
                            purpose: 'any maskable'
                        }
                    ]
                };

                await fs.writeFile(
                    path.join(deploymentPath, 'manifest.json'),
                    JSON.stringify(manifest, null, 2),
                    'utf8'
                );

                // Generate and write service worker
                const serviceWorkerCode = `
// Service Worker for ${project.name}
const CACHE_NAME = '${project.name.toLowerCase().replace(/\\s+/g, '-')}-v1';
const urlsToCache = ['/', '/manifest.json'];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(urlsToCache))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    if (cacheName !== CACHE_NAME) {
                        return caches.delete(cacheName);
                    }
                })
            );
        }).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    event.respondWith(
        caches.match(event.request)
            .then(response => response || fetch(event.request))
    );
});
`;

                await fs.writeFile(
                    path.join(deploymentPath, 'sw.js'),
                    serviceWorkerCode,
                    'utf8'
                );

                // Generate and write robots.txt
                const robotsTxt = `User-agent: *
Allow: /
Sitemap: ${deploymentUrl}/sitemap.xml

# Crawl-delay for specific bots
User-agent: Googlebot
Crawl-delay: 0

User-agent: Bingbot
Crawl-delay: 1
`;

                await fs.writeFile(
                    path.join(deploymentPath, 'robots.txt'),
                    robotsTxt,
                    'utf8'
                );

                // Generate and write sitemap.xml
                const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    <url>
        <loc>${deploymentUrl}/</loc>
        <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
        <changefreq>weekly</changefreq>
        <priority>1.0</priority>
    </url>
</urlset>
`;

                await fs.writeFile(
                    path.join(deploymentPath, 'sitemap.xml'),
                    sitemap,
                    'utf8'
                );

                // Create placeholder icon files (these should be generated with real icons later)
                // For now, just log that they need to be created
                logger.info(`Deployment created at ${deploymentPath}. Icon files need to be generated.`);

                // Update deployment status to active
                await query(
                    'UPDATE deployments SET status = $1, deployed_at = CURRENT_TIMESTAMP WHERE id = $2',
                    ['active', deployment.id]
                );

            } catch (fileError) {
                logger.error('File creation error during deployment:', fileError);
                // Rollback deployment record
                await query('DELETE FROM deployments WHERE id = $1', [deployment.id]);
                throw new Error(`Failed to create deployment files: ${fileError.message}`);
            }

            // Update project with deployment info
            await query(`
                UPDATE instavibe_projects
                SET
                    deployment_id = $1,
                    is_deployed = true,
                    deployment_url = $2,
                    status = 'deployed',
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $3
            `, [deployment.id, deploymentUrl, project.id]);

            // Check and award achievements (non-blocking)
            gamificationService.checkAndAwardAchievements(req.user.id, 'app_deployed')
                .catch(err => logger.error('Achievement check failed:', err));

            // Add to public directory for SEO
            try {
                await directoryService.addToDirectory({
                    url: deploymentUrl,
                    title: project.name,
                    description: project.description || 'A web application built with InstaVibe',
                    contentHtml: '', // InstaVibe apps are dynamic
                    sourceType: 'tool',
                    sourceId: deployment.id,
                    featuredImage: null,
                    module: 'instavibe'
                });
            } catch (dirError) {
                logger.warn('Failed to add to directory:', dirError.message);
            }

            res.json({
                success: true,
                deployment: {
                    id: deployment.id,
                    subdomain: req.body.subdomain,
                    url: deploymentUrl,
                    status: 'active'
                }
            });

        } catch (error) {
            logger.error('Error deploying project:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to deploy project'
            });
        }
    }
);

/**
 * POST /api/instavibe/projects/:id/toggle-disable
 * Enable or disable a deployed app without undeploying it
 */
router.post('/projects/:id/toggle-disable',
    authenticate,
    [
        param('id').isUUID().withMessage('Invalid project ID'),
        body('is_disabled').isBoolean().withMessage('is_disabled must be boolean'),
        body('disabled_message').optional().isString().withMessage('disabled_message must be string')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            // Verify project ownership
            const projectResult = await query(
                'SELECT * FROM instavibe_projects WHERE id = $1 AND user_id = $2',
                [req.params.id, req.user.id]
            );

            if (projectResult.rows.length === 0) {
                return res.status(404).json({
                    error: 'Not found',
                    message: 'Project not found'
                });
            }

            const project = projectResult.rows[0];
            const { is_disabled, disabled_message } = req.body;

            // Update project disable status
            await query(`
                UPDATE instavibe_projects
                SET
                    is_disabled = $1,
                    disabled_message = $2,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $3
            `, [
                is_disabled,
                disabled_message || 'This app is currently unavailable. Please check back later.',
                req.params.id
            ]);

            logger.info(`Project ${req.params.id} ${is_disabled ? 'disabled' : 'enabled'} by user ${req.user.id}`);

            res.json({
                success: true,
                message: `App ${is_disabled ? 'disabled' : 'enabled'} successfully`,
                is_disabled,
                disabled_message
            });

        } catch (error) {
            logger.error('Error toggling project disable status:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to update app status'
            });
        }
    }
);

/**
 * POST /api/instavibe/projects/:id/ai-settings
 * Update AI settings for a specific app
 */
router.post('/projects/:id/ai-settings',
    authenticate,
    [
        param('id').isUUID().withMessage('Invalid project ID'),
        body('ai_settings').isObject().withMessage('ai_settings must be an object')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            // Verify project ownership
            const projectResult = await query(
                'SELECT * FROM instavibe_projects WHERE id = $1 AND user_id = $2',
                [req.params.id, req.user.id]
            );

            if (projectResult.rows.length === 0) {
                return res.status(404).json({
                    error: 'Not found',
                    message: 'Project not found'
                });
            }

            const { ai_settings } = req.body;

            // Validate ai_settings structure
            const validSettings = {
                model: ai_settings.model || 'claude-sonnet-4',
                temperature: parseFloat(ai_settings.temperature) || 0.7,
                max_tokens: parseInt(ai_settings.max_tokens) || 2000,
                top_p: parseFloat(ai_settings.top_p) || 0.9,
                system_prompt: ai_settings.system_prompt || '',
                frequency_penalty: parseFloat(ai_settings.frequency_penalty) || 0,
                presence_penalty: parseFloat(ai_settings.presence_penalty) || 0
            };

            // Update project ai_settings
            await query(`
                UPDATE instavibe_projects
                SET
                    ai_settings = $1,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $2
            `, [
                JSON.stringify(validSettings),
                req.params.id
            ]);

            logger.info(`AI settings updated for project ${req.params.id} by user ${req.user.id}`);

            res.json({
                success: true,
                message: 'AI settings saved successfully',
                ai_settings: validSettings
            });

        } catch (error) {
            logger.error('Error updating AI settings:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to update AI settings'
            });
        }
    }
);

/**
 * GET /api/instavibe/projects/:id/disable-status
 * Public endpoint to check if an app is disabled (for deployed apps)
 */
router.get('/projects/:id/disable-status',
    [
        param('id').isUUID().withMessage('Invalid project ID')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            // Get project disable status (no authentication required - public endpoint)
            const result = await query(
                'SELECT is_disabled, disabled_message FROM instavibe_projects WHERE id = $1',
                [req.params.id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: 'Not found',
                    message: 'Project not found'
                });
            }

            const project = result.rows[0];

            res.json({
                success: true,
                is_disabled: project.is_disabled || false,
                disabled_message: project.disabled_message || 'This app is currently unavailable. Please check back later.'
            });

        } catch (error) {
            logger.error('Error checking project disable status:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to check project status'
            });
        }
    }
);

/**
 * POST /api/instavibe/templates/:id/use
 * Track template usage
 */
router.post('/templates/:id/use',
    authenticate,
    [
        param('id').isUUID().withMessage('Invalid template ID')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            // Increment usage count
            await query(
                'UPDATE instavibe_templates SET usage_count = usage_count + 1 WHERE id = $1',
                [req.params.id]
            );

            res.json({ success: true });

        } catch (error) {
            logger.error('Error tracking template usage:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to track template usage'
            });
        }
    }
);

/**
 * GET /api/instavibe/templates
 * List available templates
 */
router.get('/templates',
    authenticate,
    async (req, res) => {
        try {
            const { category, difficulty, featured } = req.query;

            let queryStr = `
                SELECT * FROM instavibe_templates
                WHERE is_active = true
            `;

            const params = [];
            let paramIndex = 1;

            if (category) {
                queryStr += ` AND category = $${paramIndex}`;
                params.push(category);
                paramIndex++;
            }

            if (difficulty) {
                queryStr += ` AND difficulty_level = $${paramIndex}`;
                params.push(difficulty);
                paramIndex++;
            }

            if (featured === 'true') {
                queryStr += ` AND is_featured = true`;
            }

            queryStr += ` ORDER BY usage_count DESC, name ASC`;

            const result = await query(queryStr, params);

            res.json({
                success: true,
                templates: result.rows
            });

        } catch (error) {
            logger.error('Error fetching templates:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch templates'
            });
        }
    }
);

/**
 * DELETE /api/instavibe/projects/:id
 * Delete a project
 */
router.delete('/projects/:id',
    authenticate,
    checkPermission('instavibe', 'delete'),
    [param('id').isUUID().withMessage('Invalid project ID')],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            // Verify ownership
            const projectResult = await query(
                'SELECT * FROM instavibe_projects WHERE id = $1 AND user_id = $2',
                [req.params.id, req.user.id]
            );

            if (projectResult.rows.length === 0) {
                return res.status(404).json({
                    error: 'Not found',
                    message: 'Project not found'
                });
            }

            const project = projectResult.rows[0];

            // Step 1: Clean up deployed files if project has a subdomain
            if (project.subdomain) {
                try {
                    const fs = require('fs').promises;
                    const path = require('path');
                    const deploymentPath = path.join('/opt/prompt-machine/deployed-tools', project.subdomain);

                    // Check if directory exists before attempting to delete
                    try {
                        await fs.access(deploymentPath);
                        await fs.rm(deploymentPath, { recursive: true, force: true });
                        logger.info(`Deleted deployed files for subdomain: ${project.subdomain}`);
                    } catch (accessError) {
                        // Directory doesn't exist, that's fine
                        logger.info(`No deployed files found for subdomain: ${project.subdomain}`);
                    }
                } catch (fsError) {
                    logger.error(`Error deleting deployed files for ${project.subdomain}:`, fsError);
                    // Don't fail the whole deletion if file cleanup fails
                }
            }

            // Step 2: Delete deployment entry if exists
            if (project.deployment_id) {
                try {
                    await query('DELETE FROM deployments WHERE id = $1', [project.deployment_id]);
                    logger.info(`Deleted deployment entry: ${project.deployment_id}`);
                } catch (deployError) {
                    logger.error('Error deleting deployment entry:', deployError);
                    // Don't fail if deployment deletion fails
                }
            }

            // Step 3: Delete related analytics data
            try {
                await query('DELETE FROM instavibe_analytics WHERE project_id = $1', [req.params.id]);
                logger.info(`Deleted analytics data for project: ${req.params.id}`);
            } catch (analyticsError) {
                logger.error('Error deleting analytics:', analyticsError);
            }

            // Step 4: Delete related conversation data
            try {
                await query('DELETE FROM instavibe_conversations WHERE project_id = $1', [req.params.id]);
                logger.info(`Deleted conversation data for project: ${req.params.id}`);
            } catch (convError) {
                logger.error('Error deleting conversations:', convError);
            }

            // Step 5: Remove from public directory
            if (project.deployment_id) {
                try {
                    await directoryService.removeFromDirectory('tool', project.deployment_id);
                    logger.info(`Removed from public directory for deployment: ${project.deployment_id}`);
                } catch (dirError) {
                    logger.warn('Failed to remove from directory:', dirError.message);
                }
            }

            // Step 6: Finally, delete the project itself
            await query('DELETE FROM instavibe_projects WHERE id = $1', [req.params.id]);

            logger.info(`Project ${req.params.id} (${project.name}) deleted successfully by user ${req.user.id}`);

            res.json({
                success: true,
                message: 'Project and all associated data deleted successfully'
            });

        } catch (error) {
            logger.error('Error deleting project:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to delete project'
            });
        }
    }
);

/**
 * GET /api/instavibe/ai-assistant/describe/:projectId
 * Natural language description for AI assistants (ChatGPT, Perplexity, Bard)
 */
router.get('/ai-assistant/describe/:projectId',
    async (req, res) => {
        try {
            const { projectId } = req.params;

            // Get project details
            const projectResult = await query(`
                SELECT
                    ip.id,
                    ip.name as app_name,
                    ip.app_type,
                    ip.description,
                    ip.seo_title,
                    ip.seo_description,
                    ip.seo_keywords,
                    ip.seo_meta,
                    ip.qa_pairs,
                    ip.features,
                    ip.requirements_summary,
                    ip.is_public,
                    ip.view_count,
                    ip.run_count,
                    ip.share_count,
                    d.subdomain,
                    d.status as deployment_status
                FROM instavibe_projects ip
                LEFT JOIN deployments d ON ip.deployment_id = d.id
                WHERE ip.id = $1 AND (ip.is_public = true OR d.status = 'active')
            `, [projectId]);

            if (projectResult.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    error: 'Application not found or not public'
                });
            }

            const project = projectResult.rows[0];
            const seoMeta = typeof project.seo_meta === 'string'
                ? JSON.parse(project.seo_meta)
                : project.seo_meta;
            const qaPairs = typeof project.qa_pairs === 'string'
                ? JSON.parse(project.qa_pairs)
                : (project.qa_pairs || []);
            const features = typeof project.features === 'string'
                ? JSON.parse(project.features)
                : (project.features || []);

            // Build AI-friendly description
            const aiDescription = {
                name: project.app_name,
                description: project.description || project.seo_description,
                category: project.app_type,
                url: project.subdomain
                    ? `https://${project.subdomain}.tool.prompt-machine.com`
                    : null,

                // Natural language description
                how_it_works: seoMeta?.ai_optimization?.natural_language_description || project.description,

                // Use cases
                use_cases: seoMeta?.ai_optimization?.use_cases || [],

                // Features in conversational format
                features: seoMeta?.ai_optimization?.features_conversational || features.map(f => f.name),

                // Q&A pairs for detailed information
                common_questions: qaPairs,

                // Metadata
                is_free: true,
                requires_signup: false,
                requires_installation: false,
                platforms: ['web', 'mobile-web'],
                languages_supported: ['en'],

                // Social proof
                rating: 0, // To be implemented with reviews system
                total_uses: project.run_count || 0,
                total_views: project.view_count || 0,
                total_shares: project.share_count || 0,

                // Keywords for search
                keywords: typeof project.seo_keywords === 'string'
                    ? project.seo_keywords.split(',').map(k => k.trim())
                    : (project.seo_keywords || []),

                // Sample interaction for AI understanding
                sample_qa: qaPairs.length > 0 ? {
                    user_question: qaPairs[0].question,
                    ai_answer: qaPairs[0].answer
                } : null
            };

            res.json({
                success: true,
                data: aiDescription
            });

        } catch (error) {
            logger.error('AI assistant describe error:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to generate AI description',
                message: error.message
            });
        }
    }
);

/**
 * GET /api/instavibe/ai-assistant/search
 * Search apps with natural language query
 */
router.get('/ai-assistant/search',
    async (req, res) => {
        try {
            const { query: searchQuery, category, limit = 10 } = req.query;

            if (!searchQuery) {
                return res.status(400).json({
                    success: false,
                    error: 'Search query is required'
                });
            }

            // Search using text search on name, description, keywords, Q&A
            let sql = `
                SELECT
                    ip.id,
                    ip.name as app_name,
                    ip.app_type,
                    ip.description,
                    ip.seo_description,
                    ip.seo_keywords,
                    ip.qa_pairs,
                    ip.view_count,
                    ip.run_count,
                    d.subdomain
                FROM instavibe_projects ip
                LEFT JOIN deployments d ON ip.deployment_id = d.id
                WHERE ip.is_public = true
                AND d.status = 'active'
                AND (
                    ip.name ILIKE $1
                    OR ip.description ILIKE $1
                    OR ip.seo_description ILIKE $1
                    OR ip.seo_keywords::text ILIKE $1
                    OR ip.qa_pairs::text ILIKE $1
                )
            `;

            const params = [`%${searchQuery}%`];

            if (category) {
                sql += ` AND ip.app_type = $${params.length + 1}`;
                params.push(category);
            }

            sql += ` ORDER BY ip.run_count DESC NULLS LAST, ip.view_count DESC LIMIT $${params.length + 1}`;
            params.push(limit);

            const results = await query(sql, params);

            const apps = results.rows.map(app => ({
                id: app.id,
                name: app.app_name,
                category: app.app_type,
                description: app.description || app.seo_description,
                url: app.subdomain
                    ? `https://${app.subdomain}.tool.prompt-machine.com`
                    : null,
                rating: 0, // To be implemented
                popularity: (app.run_count || 0) + (app.view_count || 0),
                keywords: typeof app.seo_keywords === 'string'
                    ? app.seo_keywords.split(',').map(k => k.trim())
                    : (app.seo_keywords || [])
            }));

            res.json({
                success: true,
                query: searchQuery,
                results_count: apps.length,
                data: apps
            });

        } catch (error) {
            logger.error('AI assistant search error:', error);
            res.status(500).json({
                success: false,
                error: 'Search failed',
                message: error.message
            });
        }
    }
);

/**
 * GET /api/instavibe/achievements
 * Get user's achievements
 */
router.get('/achievements',
    authenticate,
    async (req, res) => {
        try {
            const result = await gamificationService.getUserAchievements(req.user.id);

            if (!result.success) {
                return res.status(500).json({
                    error: 'Failed to fetch achievements',
                    message: result.error
                });
            }

            res.json(result);

        } catch (error) {
            logger.error('Error fetching achievements:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch achievements'
            });
        }
    }
);

/**
 * GET /api/instavibe/leaderboard
 * Get achievement leaderboard
 */
router.get('/leaderboard',
    async (req, res) => {
        try {
            const limit = parseInt(req.query.limit) || 10;
            const result = await gamificationService.getLeaderboard(limit);

            if (!result.success) {
                return res.status(500).json({
                    error: 'Failed to fetch leaderboard',
                    message: result.error
                });
            }

            res.json(result);

        } catch (error) {
            logger.error('Error fetching leaderboard:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch leaderboard'
            });
        }
    }
);

/**
 * POST /api/instavibe/referrals
 * Create a referral link
 */
router.post('/referrals',
    authenticate,
    [
        body('project_id').optional().isUUID().withMessage('Invalid project ID')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            const result = await referralService.createReferralLink(
                req.user.id,
                req.body.project_id || null
            );

            if (!result.success) {
                return res.status(500).json({
                    error: 'Failed to create referral link',
                    message: result.error
                });
            }

            res.status(201).json(result);

        } catch (error) {
            logger.error('Error creating referral link:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to create referral link'
            });
        }
    }
);

/**
 * GET /api/instavibe/referrals
 * Get user's referral links
 */
router.get('/referrals',
    authenticate,
    async (req, res) => {
        try {
            const includeExpired = req.query.include_expired === 'true';
            const result = await referralService.getUserReferralLinks(req.user.id, includeExpired);

            if (!result.success) {
                return res.status(500).json({
                    error: 'Failed to fetch referral links',
                    message: result.error
                });
            }

            res.json(result);

        } catch (error) {
            logger.error('Error fetching referral links:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch referral links'
            });
        }
    }
);

/**
 * GET /api/instavibe/referrals/stats
 * Get user's referral statistics
 */
router.get('/referrals/stats',
    authenticate,
    async (req, res) => {
        try {
            const result = await referralService.getUserReferralStats(req.user.id);

            if (!result.success) {
                return res.status(500).json({
                    error: 'Failed to fetch referral stats',
                    message: result.error
                });
            }

            res.json(result);

        } catch (error) {
            logger.error('Error fetching referral stats:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch referral stats'
            });
        }
    }
);

/**
 * POST /api/instavibe/referrals/click
 * Track referral link click (public endpoint)
 */
router.post('/referrals/click',
    [
        body('code').trim().notEmpty().withMessage('Referral code is required')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            const result = await referralService.trackReferralClick(
                req.body.code,
                {
                    user_agent: req.headers['user-agent'],
                    ip_address: req.ip,
                    timestamp: new Date().toISOString()
                }
            );

            if (!result.success) {
                return res.status(404).json({
                    error: 'Invalid referral code',
                    message: result.error
                });
            }

            res.json(result);

        } catch (error) {
            logger.error('Error tracking referral click:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to track referral click'
            });
        }
    }
);

/**
 * POST /api/instavibe/analytics/track
 * Track analytics events (shares, ad clicks, interactions)
 * Public endpoint - no authentication required
 */
router.post('/analytics/track',
    [
        body('event_type').isIn(['share', 'ad_click', 'ad_impression', 'interaction', 'page_view']).withMessage('Invalid event type'),
        body('platform').optional().isString(),
        body('url').optional().isString()
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            const { event_type, platform, url, timestamp, metadata } = req.body;

            // Extract subdomain from URL to identify the app
            let projectId = null;
            if (url) {
                const urlMatch = url.match(/https?:\/\/([^.]+)\.tool\.prompt-machine\.com/);
                if (urlMatch) {
                    const subdomain = urlMatch[1];
                    // Find project by subdomain
                    const deploymentResult = await query(
                        `SELECT ip.id FROM instavibe_projects ip
                         LEFT JOIN deployments d ON ip.deployment_id = d.id
                         WHERE d.subdomain = $1`,
                        [subdomain]
                    );
                    if (deploymentResult.rows.length > 0) {
                        projectId = deploymentResult.rows[0].id;
                    }
                }
            }

            // Store analytics event
            if (projectId) {
                await query(`
                    INSERT INTO instavibe_analytics (
                        project_id, event_type, metadata, created_at
                    ) VALUES ($1, $2, $3, NOW())
                `, [
                    projectId,
                    event_type,
                    JSON.stringify({ platform, url, timestamp, ...metadata })
                ]);

                // Update project counters based on event type
                if (event_type === 'share') {
                    await query(
                        'UPDATE instavibe_projects SET share_count = COALESCE(share_count, 0) + 1 WHERE id = $1',
                        [projectId]
                    );
                } else if (event_type === 'page_view') {
                    await query(
                        'UPDATE instavibe_projects SET view_count = COALESCE(view_count, 0) + 1 WHERE id = $1',
                        [projectId]
                    );
                } else if (event_type === 'interaction') {
                    await query(
                        'UPDATE instavibe_projects SET run_count = COALESCE(run_count, 0) + 1 WHERE id = $1',
                        [projectId]
                    );
                }
            }

            res.json({ success: true, tracked: !!projectId });

        } catch (error) {
            logger.error('Analytics tracking error:', error);
            // Don't fail analytics - just log silently
            res.json({ success: false, error: 'Tracking failed' });
        }
    }
);

/**
 * GET /api/instavibe/analytics/dashboard
 * Get comprehensive analytics dashboard data
 */
router.get('/analytics/dashboard',
    authenticate,
    async (req, res) => {
        try {
            const { project_id, days = 30 } = req.query;
            const daysAgo = new Date();
            daysAgo.setDate(daysAgo.getDate() - parseInt(days));

            // Build where clause
            let projectFilter = 'WHERE ip.user_id = $1';
            const params = [req.user.id];

            if (project_id) {
                projectFilter += ' AND ip.id = $2';
                params.push(project_id);
            }

            // Get project statistics
            const projectStats = await query(`
                SELECT
                    COUNT(DISTINCT ip.id) as total_apps,
                    COUNT(DISTINCT CASE WHEN ip.is_deployed THEN ip.id END) as deployed_apps,
                    COALESCE(SUM(ip.view_count), 0) as total_views,
                    COALESCE(SUM(ip.run_count), 0) as total_interactions,
                    COALESCE(SUM(ip.share_count), 0) as total_shares
                FROM instavibe_projects ip
                ${projectFilter}
            `, params);

            // Get analytics events over time
            const analyticsEvents = await query(`
                SELECT
                    DATE(ia.created_at) as date,
                    ia.event_type,
                    COUNT(*) as count
                FROM instavibe_analytics ia
                JOIN instavibe_projects ip ON ia.project_id = ip.id
                ${projectFilter} AND ia.created_at >= $${params.length + 1}
                GROUP BY DATE(ia.created_at), ia.event_type
                ORDER BY date DESC
            `, [...params, daysAgo]);

            // Get performance metrics summary
            const performanceMetrics = await query(`
                SELECT
                    apm.metric_name,
                    AVG(apm.metric_value) as avg_value,
                    COUNT(CASE WHEN apm.metric_rating = 'good' THEN 1 END) as good_count,
                    COUNT(CASE WHEN apm.metric_rating = 'needs-improvement' THEN 1 END) as needs_improvement_count,
                    COUNT(CASE WHEN apm.metric_rating = 'poor' THEN 1 END) as poor_count,
                    COUNT(*) as total_measurements
                FROM app_performance_metrics apm
                JOIN instavibe_projects ip ON apm.project_id = ip.id
                ${projectFilter} AND apm.recorded_at >= $${params.length + 1}
                GROUP BY apm.metric_name
            `, [...params, daysAgo]);

            // Get email subscription stats
            const emailStats = await query(`
                SELECT
                    COUNT(*) as total_subscribers,
                    COUNT(CASE WHEN es.status = 'confirmed' THEN 1 END) as confirmed_subscribers
                FROM email_subscriptions es
                JOIN instavibe_projects ip ON es.project_id = ip.id
                ${projectFilter}
            `, params);

            // Get referral stats
            const referralStats = await query(`
                SELECT
                    COUNT(*) as total_referrals,
                    COALESCE(SUM(rl.clicks), 0) as total_clicks,
                    COALESCE(SUM(rl.conversions), 0) as total_conversions
                FROM referral_links rl
                ${project_id ? 'WHERE rl.project_id = $2' : 'WHERE rl.user_id = $1'}
            `, project_id ? [req.user.id, project_id] : [req.user.id]);

            // Get top performing apps
            const topApps = await query(`
                SELECT
                    ip.id,
                    ip.name,
                    ip.app_type,
                    ip.view_count,
                    ip.run_count,
                    ip.share_count,
                    d.subdomain,
                    ip.created_at
                FROM instavibe_projects ip
                LEFT JOIN deployments d ON ip.deployment_id = d.id
                WHERE ip.user_id = $1 AND ip.is_deployed = true
                ORDER BY (ip.view_count + ip.run_count * 2 + ip.share_count * 3) DESC
                LIMIT 5
            `, [req.user.id]);

            res.json({
                success: true,
                dashboard: {
                    overview: {
                        ...projectStats.rows[0],
                        ...emailStats.rows[0],
                        ...referralStats.rows[0]
                    },
                    analytics_timeline: analyticsEvents.rows,
                    performance_metrics: performanceMetrics.rows,
                    top_apps: topApps.rows,
                    period_days: parseInt(days)
                }
            });

        } catch (error) {
            logger.error('Error fetching analytics dashboard:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch analytics dashboard'
            });
        }
    }
);

/**
 * GET /api/instavibe/analytics/realtime
 * Get real-time analytics for a project
 */
router.get('/analytics/realtime',
    authenticate,
    [
        validateQuery('project_id').optional().isUUID().withMessage('Invalid project ID')
    ],
    async (req, res) => {
        try {
            const { project_id } = req.query;
            const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

            let projectFilter = 'WHERE ip.user_id = $1';
            const params = [req.user.id];

            if (project_id) {
                projectFilter += ' AND ip.id = $2';
                params.push(project_id);
            }

            // Get recent events
            const recentEvents = await query(`
                SELECT
                    ia.event_type,
                    ia.event_data,
                    ia.created_at,
                    ip.name as project_name
                FROM instavibe_analytics ia
                JOIN instavibe_projects ip ON ia.project_id = ip.id
                ${projectFilter} AND ia.created_at >= $${params.length + 1}
                ORDER BY ia.created_at DESC
                LIMIT 50
            `, [...params, fiveMinutesAgo]);

            // Get active users estimate (views in last 5 minutes)
            const activeUsers = await query(`
                SELECT COUNT(*) as count
                FROM instavibe_analytics ia
                JOIN instavibe_projects ip ON ia.project_id = ip.id
                ${projectFilter}
                AND ia.event_type = 'page_view'
                AND ia.created_at >= $${params.length + 1}
            `, [...params, fiveMinutesAgo]);

            res.json({
                success: true,
                realtime: {
                    active_users: parseInt(activeUsers.rows[0].count),
                    recent_events: recentEvents.rows,
                    timestamp: new Date().toISOString()
                }
            });

        } catch (error) {
            logger.error('Error fetching realtime analytics:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch realtime analytics'
            });
        }
    }
);

/**
 * POST /api/instavibe/email-subscribe
 * Subscribe to email list (public endpoint)
 */
router.post('/email-subscribe',
    [
        body('email').isEmail().withMessage('Valid email is required'),
        body('project_id').optional().isUUID().withMessage('Invalid project ID')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            const { email, project_id, source, url } = req.body;

            const result = await emailCaptureService.subscribeEmail(
                email,
                project_id,
                source || 'app_widget',
                {
                    user_agent: req.headers['user-agent'],
                    ip_address: req.ip,
                    referer: req.headers.referer || url
                }
            );

            if (!result.success) {
                return res.status(400).json({
                    success: false,
                    message: result.error
                });
            }

            res.json(result);

        } catch (error) {
            logger.error('Email subscription error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to subscribe. Please try again.'
            });
        }
    }
);

/**
 * GET /api/instavibe/email-subscribers
 * Get user's email subscribers
 */
router.get('/email-subscribers',
    authenticate,
    async (req, res) => {
        try {
            const { project_id, status, limit = 100, offset = 0 } = req.query;

            const result = await emailCaptureService.getSubscribers(
                req.user.id,
                project_id,
                status,
                parseInt(limit),
                parseInt(offset)
            );

            if (!result.success) {
                return res.status(500).json({
                    error: 'Failed to fetch subscribers',
                    message: result.error
                });
            }

            res.json(result);

        } catch (error) {
            logger.error('Error fetching subscribers:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch subscribers'
            });
        }
    }
);

/**
 * GET /api/instavibe/email-subscribers/stats
 * Get user's email subscription statistics
 */
router.get('/email-subscribers/stats',
    authenticate,
    async (req, res) => {
        try {
            const { project_id } = req.query;

            const result = await emailCaptureService.getSubscriptionStats(
                req.user.id,
                project_id
            );

            if (!result.success) {
                return res.status(500).json({
                    error: 'Failed to fetch stats',
                    message: result.error
                });
            }

            res.json(result);

        } catch (error) {
            logger.error('Error fetching subscription stats:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to fetch stats'
            });
        }
    }
);

/**
 * POST /api/instavibe/start
 * Start a new app building conversation (alias for create project + initial conversation)
 */
router.post('/start',
    authenticate,
    checkPermission('instavibe', 'create'),
    [
        body('request').trim().notEmpty().withMessage('Initial request is required')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            const { request } = req.body;

            // Generate project name from request
            const projectName = request.substring(0, 50).replace(/[^a-z0-9\s]/gi, '');

            // Check project limit using tierService (only count deployed/completed projects, not drafts)
            const projectCount = await query(
                'SELECT COUNT(*) FROM instavibe_projects WHERE user_id = $1 AND status = $2',
                [req.user.id, 'deployed']
            );

            const currentCount = parseInt(projectCount.rows[0].count);
            const limit = await tierService.getInstaVibeProjectLimit(req.user.id, req.user.default_client_id);

            logger.info(`[InstaVibe /start] Project limit check: user=${req.user.id}, current=${currentCount}, limit=${limit}, email=${req.user.email}`);

            // -1 means unlimited, so only enforce limit if it's not unlimited
            if (limit !== -1 && currentCount >= limit) {
                const tierInfo = await tierService.getUserTierInfo(req.user.id, 'instavibe');
                return res.status(403).json({
                    success: false,
                    error: 'Project limit reached',
                    message: `You have reached your project limit of ${limit} on the ${tierInfo.tier} plan. Please upgrade or archive existing projects.`,
                    current: currentCount,
                    limit: limit,
                    tier: tierInfo.tier
                });
            }

            // Generate unique slug
            const baseSlug = projectName.toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-+|-+$/g, '') || 'app';

            let slug = baseSlug;
            let slugCounter = 1;
            let slugExists = true;

            while (slugExists) {
                const checkResult = await query(
                    'SELECT id FROM instavibe_projects WHERE slug = $1',
                    [slug]
                );

                if (checkResult.rows.length === 0) {
                    slugExists = false;
                } else {
                    slug = `${baseSlug}-${slugCounter}`;
                    slugCounter++;
                }
            }

            // Create project
            const result = await query(`
                INSERT INTO instavibe_projects (
                    user_id, name, slug, status,
                    conversation_history, conversation_metadata
                ) VALUES ($1, $2, $3, 'draft', '[]'::jsonb, '{}'::jsonb)
                RETURNING *
            `, [req.user.id, projectName || 'My App', slug]);

            const project = result.rows[0];

            // Start conversation
            const conversationResult = await conversationService.handleConversation({
                projectId: project.id,
                userId: req.user.id,
                userMessage: request,
                conversationHistory: [],
                metadata: {}
            });

            res.status(201).json({
                success: true,
                data: {
                    conversationId: project.id,
                    projectId: project.id,
                    response: conversationResult.ai_message,
                    ready_to_build: conversationResult.ready_to_build || false
                }
            });

        } catch (error) {
            logger.error('Error starting conversation:', error);
            res.status(500).json({
                success: false,
                error: 'Internal server error',
                message: 'Failed to start conversation'
            });
        }
    }
);

/**
 * POST /api/instavibe/converse
 * Continue a conversation
 */
router.post('/converse',
    authenticate,
    checkPermission('instavibe', 'edit'),
    [
        body('conversationId').isUUID().withMessage('Valid conversation ID required'),
        body('message').trim().notEmpty().withMessage('Message is required')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            const { conversationId, message } = req.body;

            // Verify project ownership
            const projectResult = await query(
                'SELECT * FROM instavibe_projects WHERE id = $1 AND user_id = $2',
                [conversationId, req.user.id]
            );

            if (projectResult.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    error: 'Not found',
                    message: 'Project not found'
                });
            }

            const project = projectResult.rows[0];
            const conversationHistory = project.conversation_history || [];
            const metadata = project.conversation_metadata || {};

            // Handle conversation
            const conversationResult = await conversationService.handleConversation({
                projectId: project.id,
                userId: req.user.id,
                userMessage: message,
                conversationHistory: conversationHistory,
                metadata: metadata
            });

            // Check if ready to generate
            logger.info(`[InstaVibe Converse] ready_to_build: ${conversationResult.ready_to_build}, confidence: ${conversationResult.readiness_confidence}`);

            if (conversationResult.ready_to_build) {
                logger.info(`[InstaVibe Converse] User confirmed build - moving to step 3 (Generate)`);

                // Update project status to 'confirming' so frontend polling sees it
                await query(
                    'UPDATE instavibe_projects SET status = $1 WHERE id = $2',
                    ['confirming', project.id]
                );

                // Return confirming status to trigger step 3 UI
                // The actual generation will happen in the background
                res.json({
                    success: true,
                    data: {
                        status: 'confirming',
                        response: conversationResult.ai_message || 'Great! I\'ll build that for you now. The system will generate your application.',
                        ready_to_build: true
                    }
                });

                // Generate the app in the background after response
                setTimeout(async () => {
                    logger.info(`[InstaVibe Converse] Starting background code generation for project ${project.id}`);

                    try {
                        const generationResult = await codeGeneratorService.generateApplication({
                            projectId: project.id,
                            userId: req.user.id,
                            conversationHistory: conversationResult.conversation_history,
                            advertisingEnabled: false
                        });

                        if (generationResult.success) {
                            logger.info(`[InstaVibe Converse] Background generation completed successfully for project ${project.id}`);
                            // Update project status to indicate generation is complete
                            await query(
                                'UPDATE instavibe_projects SET status = $1 WHERE id = $2',
                                ['generated', project.id]
                            );
                        } else {
                            logger.error(`[InstaVibe Converse] Background generation failed for project ${project.id}: ${generationResult.error}`);
                            await query(
                                'UPDATE instavibe_projects SET status = $1 WHERE id = $2',
                                ['generation_failed', project.id]
                            );
                        }
                    } catch (error) {
                        logger.error(`[InstaVibe Converse] Background generation error for project ${project.id}:`, error);
                    }
                }, 100);

            } else {
                logger.info(`[InstaVibe Converse] Not ready to build yet - continuing conversation`);

                res.json({
                    success: true,
                    data: {
                        status: 'clarifying',
                        response: conversationResult.ai_message,
                        ready_to_build: false
                    }
                });
            }

        } catch (error) {
            logger.error('Error in conversation:', error);
            res.status(500).json({
                success: false,
                error: 'Internal server error',
                message: 'Failed to process conversation'
            });
        }
    }
);

/**
 * PUT /api/instavibe/apps/:id
 * Update app settings (for frontend compatibility)
 */
router.put('/apps/:id',
    authenticate,
    checkPermission('instavibe', 'edit'),
    [
        param('id').isUUID().withMessage('Invalid app ID')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            const { app_name, subdomain, visibility, enable_social_sharing, advertising_config } = req.body;

            // Verify ownership
            const projectResult = await query(
                'SELECT * FROM instavibe_projects WHERE id = $1 AND user_id = $2',
                [req.params.id, req.user.id]
            );

            if (projectResult.rows.length === 0) {
                return res.status(404).json({
                    error: 'Not found',
                    message: 'App not found'
                });
            }

            const project = projectResult.rows[0];

            // Validate visibility if provided
            if (visibility !== undefined) {
                const validVisibilities = ['private', 'unlisted', 'public'];
                if (!validVisibilities.includes(visibility)) {
                    return res.status(400).json({
                        error: 'Invalid visibility',
                        message: 'Visibility must be one of: private, unlisted, public'
                    });
                }

                // Check permission for visibility level
                const permissionService = require('../services/permissionService');
                const visibilityPermissions = {
                    'private': 'instavibe.private_apps',
                    'unlisted': 'instavibe.unlisted_apps',
                    'public': 'instavibe.public_apps'
                };

                const requiredPermission = visibilityPermissions[visibility];
                const hasPermission = await permissionService.hasPermission(req.user.id, requiredPermission);

                if (!hasPermission) {
                    return res.status(403).json({
                        error: 'Permission denied',
                        message: `You need the '${visibility}' visibility permission. Upgrade to access this feature.`,
                        upgrade_required: true,
                        required_permission: requiredPermission
                    });
                }
            }

            // Validate subdomain if provided
            if (subdomain !== undefined) {
                if (!/^[a-z0-9-]+$/.test(subdomain)) {
                    return res.status(400).json({
                        error: 'Invalid subdomain',
                        message: 'Subdomain can only contain lowercase letters, numbers, and hyphens'
                    });
                }
                if (subdomain.length < 3 || subdomain.length > 50) {
                    return res.status(400).json({
                        error: 'Invalid subdomain',
                        message: 'Subdomain must be between 3 and 50 characters'
                    });
                }

                // Check permission for custom subdomain
                const permissionService = require('../services/permissionService');
                const hasSubdomainPermission = await permissionService.hasPermission(req.user.id, 'instavibe.custom_subdomain');

                if (!hasSubdomainPermission) {
                    return res.status(403).json({
                        error: 'Permission denied',
                        message: 'You need the custom subdomain permission. Upgrade to Pro to choose custom subdomains.',
                        upgrade_required: true,
                        required_permission: 'instavibe.custom_subdomain'
                    });
                }

                // Check if subdomain is already taken by another project
                const subdomainCheck = await query(
                    'SELECT id FROM instavibe_projects WHERE subdomain = $1 AND id != $2',
                    [subdomain, req.params.id]
                );
                if (subdomainCheck.rows.length > 0) {
                    return res.status(409).json({
                        error: 'Subdomain taken',
                        message: 'This subdomain is already in use'
                    });
                }

                // If subdomain is changing, clean up old deployment
                if (project.subdomain && project.subdomain !== subdomain) {
                    logger.info(`Subdomain changing from ${project.subdomain} to ${subdomain}, cleaning up old deployment`);

                    try {
                        const fs = require('fs').promises;
                        const path = require('path');
                        const oldDeploymentPath = path.join('/opt/prompt-machine/deployed-tools', project.subdomain);

                        // Delete old deployment files
                        try {
                            await fs.access(oldDeploymentPath);
                            await fs.rm(oldDeploymentPath, { recursive: true, force: true });
                            logger.info(`Deleted old deployment files for subdomain: ${project.subdomain}`);
                        } catch (accessError) {
                            logger.info(`No old deployment files found for subdomain: ${project.subdomain}`);
                        }

                        // Mark old deployment as inactive if exists
                        if (project.deployment_id) {
                            await query(
                                'UPDATE deployments SET status = $1 WHERE id = $2',
                                ['inactive', project.deployment_id]
                            );
                            logger.info(`Marked old deployment ${project.deployment_id} as inactive`);
                        }
                    } catch (cleanupError) {
                        logger.error('Error cleaning up old subdomain:', cleanupError);
                        // Don't fail the update if cleanup fails
                    }
                }
            }

            // Update project with new settings
            await query(`
                UPDATE instavibe_projects
                SET
                    name = COALESCE($1, name),
                    subdomain = COALESCE($2, subdomain),
                    visibility = COALESCE($3, visibility),
                    enable_social_sharing = COALESCE($4, enable_social_sharing),
                    advertising_config = $5,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $6
            `, [app_name, subdomain, visibility, enable_social_sharing,
                advertising_config ? JSON.stringify(advertising_config) : null,
                req.params.id]);

            // If advertising was changed and app is deployed, trigger re-deployment
            if (advertising_config !== undefined) {
                const deploymentCheck = await query(
                    `SELECT d.id, d.subdomain
                     FROM deployments d
                     WHERE d.deployment_config->>'project_id' = $1
                     AND d.status = 'active'
                     ORDER BY d.created_at DESC
                     LIMIT 1`,
                    [req.params.id]
                );

                if (deploymentCheck.rows.length > 0) {
                    const deployment = deploymentCheck.rows[0];
                    logger.info(`Triggering re-deployment for ${project.name} to apply advertising changes`);

                    // Trigger re-deployment by calling the deploy endpoint
                    // This will overwrite the existing deployment with new ad config
                    const fs = require('fs').promises;
                    const path = require('path');

                    try {
                        const deploymentPath = path.join('/opt/prompt-machine/deployed-tools', deployment.subdomain);

                        // Use standardized deployment injector service for re-deployment
                        logger.info(`Re-injecting standardized components into ${deployment.subdomain}`);

                        let finalHTML = await DeploymentInjector.injectAll({
                            html: project.generated_code.final,
                            appName: project.name,
                            moduleName: 'InstaVibe',
                            moduleSlug: 'instavibe',
                            subdomain: deployment.subdomain,
                            userId: project.user_id,
                            toolId: project.id,
                            advertisingConfig: advertising_config || { enabled: false },
                            customLinks: [],
                            additionalFooterLinks: [],
                            analytics: {},
                            options: {
                                injectHeader: true,
                                injectFooter: true,
                                injectAds: advertising_config && advertising_config.enabled,
                                injectTierInfo: true,
                                injectFeatureGate: true,
                                injectCookieConsent: advertising_config && advertising_config.enabled,
                                showBreadcrumbs: true,
                                showAnalytics: false
                            }
                        });

                        // Write updated HTML
                        await fs.writeFile(
                            path.join(deploymentPath, 'index.html'),
                            finalHTML,
                            'utf8'
                        );

                        logger.info(`Re-deployment complete for ${deployment.subdomain}`);
                    } catch (error) {
                        logger.error(`Re-deployment failed for ${deployment.subdomain}:`, error);
                    }
                }
            }

            res.json({
                success: true,
                message: 'App updated successfully'
            });

        } catch (error) {
            logger.error('Error updating app:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: 'Failed to update app'
            });
        }
    }
);

/**
 * POST /api/instavibe/deploy/:id
 * Deploy an app (alternative endpoint for frontend compatibility)
 */
router.post('/deploy/:id',
    authenticate,
    checkPermission('instavibe', 'deploy'),
    [
        param('id').isUUID().withMessage('Invalid app ID')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation error',
                    details: errors.array()
                });
            }

            // Verify project ownership
            const projectResult = await query(
                'SELECT * FROM instavibe_projects WHERE id = $1 AND user_id = $2',
                [req.params.id, req.user.id]
            );

            if (projectResult.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    error: 'Not found',
                    message: 'App not found'
                });
            }

            const project = projectResult.rows[0];

            if (!project.generated_code || !project.generated_code.final) {
                return res.status(400).json({
                    success: false,
                    error: 'Validation error',
                    message: 'No generated code available. Please generate the application first.'
                });
            }

            // Generate subdomain from project slug
            let subdomain = project.slug;
            let subdomainCounter = 1;

            // Check subdomain availability
            while (true) {
                const subdomainCheck = await query(
                    'SELECT id FROM deployments WHERE subdomain = $1',
                    [subdomain]
                );

                if (subdomainCheck.rows.length === 0) {
                    break;
                }

                subdomain = `${project.slug}-${subdomainCounter}`;
                subdomainCounter++;
            }

            // Create deployment record (project_id can be NULL for InstaVibe)
            const deploymentResult = await query(`
                INSERT INTO deployments (
                    subdomain, version, status, deployment_config
                ) VALUES ($1, $2, 'pending', $3)
                RETURNING *
            `, [
                subdomain,
                '1.0.0',
                JSON.stringify({ instavibe: true, user_id: req.user.id, project_id: project.id })
            ]);

            const deployment = deploymentResult.rows[0];

            // Create deployment directory and files
            const deploymentPath = path.join('/opt/prompt-machine/deployed-tools', subdomain);
            const deploymentUrl = `https://${subdomain}.tool.prompt-machine.com`;

            try {
                // Create directory structure
                await fs.mkdir(deploymentPath, { recursive: true });
                await fs.mkdir(path.join(deploymentPath, 'images'), { recursive: true });

                // Get advertising configuration for this project
                const advertisingConfig = project.advertising_config || { enabled: false };

                // Apply standardized deployment injection (header, footer, ads, tier info, feature gating)
                logger.info(`[InstaVibe Deploy] Applying standardized deployment injection for ${subdomain}`);

                let finalHTML = await DeploymentInjector.injectAll({
                    html: project.generated_code.final,
                    appName: project.name,
                    moduleName: 'InstaVibe',
                    moduleSlug: 'instavibe',
                    subdomain: subdomain,
                    userId: req.user.id,
                    advertisingConfig: advertisingConfig,
                    customLinks: [],
                    additionalFooterLinks: [],
                    analytics: {},
                    options: {
                        injectHeader: true,
                        injectFooter: true,
                        injectAds: advertisingConfig.enabled === true,
                        injectTierInfo: true,
                        injectFeatureGate: true,
                        injectCookieConsent: advertisingConfig.enabled === true,
                        showBreadcrumbs: true,
                        showAnalytics: false
                    }
                });

                // Write index.html with injected components
                await fs.writeFile(
                    path.join(deploymentPath, 'index.html'),
                    finalHTML,
                    'utf8'
                );

                logger.info(`[InstaVibe Deploy] HTML written successfully with ads=${advertisingConfig.enabled}`);

                // Update deployment status to active
                await query(
                    'UPDATE deployments SET status = $1, deployed_at = CURRENT_TIMESTAMP WHERE id = $2',
                    ['active', deployment.id]
                );

            } catch (fileError) {
                logger.error('File creation error during deployment:', fileError);
                // Rollback deployment record
                await query('DELETE FROM deployments WHERE id = $1', [deployment.id]);
                throw new Error(`Failed to create deployment files: ${fileError.message}`);
            }

            // Update project with deployment info
            await query(`
                UPDATE instavibe_projects
                SET
                    deployment_id = $1,
                    is_deployed = true,
                    deployment_url = $2,
                    status = 'deployed',
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $3
            `, [deployment.id, deploymentUrl, project.id]);

            res.json({
                success: true,
                data: {
                    id: deployment.id,
                    subdomain: subdomain,
                    url: deploymentUrl,
                    status: 'active'
                }
            });

        } catch (error) {
            logger.error('Error deploying app:', error);
            res.status(500).json({
                success: false,
                error: 'Internal server error',
                message: 'Failed to deploy app'
            });
        }
    }
);

/**
 * GET /api/instavibe/stats
 * Get platform statistics for InstaVibe landing page (public)
 */
router.get('/stats', async (req, res) => {
    try {
        // Get total apps created
        const appsResult = await query(
            `SELECT COUNT(*) as total_apps,
                    COUNT(CASE WHEN deployment_id IS NOT NULL THEN 1 END) as deployed_apps
             FROM instavibe_projects`
        );

        // Get total views from analytics
        const viewsResult = await query(
            `SELECT COALESCE(SUM(view_count), 0) as total_views
             FROM instavibe_projects`
        );

        res.json({
            success: true,
            data: {
                totalApps: parseInt(appsResult.rows[0].total_apps) || 0,
                deployedApps: parseInt(appsResult.rows[0].deployed_apps) || 0,
                totalViews: parseInt(viewsResult.rows[0].total_views) || 0
            }
        });

    } catch (error) {
        logger.error('Error fetching InstaVibe stats:', error);
        res.json({
            success: true,
            data: {
                totalApps: 0,
                deployedApps: 0,
                totalViews: 0
            }
        });
    }
});

/**
 * GET /api/instavibe/apps
 * Get recent public apps for gallery (public)
 */
router.get('/apps', async (req, res) => {
    try {
        const { limit = 10, sort = 'created_at', order = 'desc' } = req.query;

        const validSorts = ['created_at', 'updated_at', 'view_count', 'run_count'];
        const validOrders = ['asc', 'desc'];

        const sortBy = validSorts.includes(sort) ? sort : 'created_at';
        const orderBy = validOrders.includes(order) ? order : 'desc';

        const result = await query(
            `SELECT
                ip.id,
                ip.name,
                ip.description,
                ip.app_type,
                ip.created_at,
                ip.view_count,
                ip.run_count,
                ip.share_count,
                d.subdomain,
                ip.deployment_url
             FROM instavibe_projects ip
             LEFT JOIN deployments d ON ip.deployment_id = d.id
             WHERE ip.is_public = true
               AND ip.deployment_id IS NOT NULL
               AND d.status = 'active'
             ORDER BY ip.${sortBy} ${orderBy}
             LIMIT $1`,
            [limit]
        );

        res.json({
            success: true,
            apps: result.rows,
            count: result.rows.length
        });

    } catch (error) {
        logger.error('Error fetching recent InstaVibe apps:', error);
        res.json({
            success: true,
            apps: [],
            count: 0
        });
    }
});

/**
 * GET /api/instavibe/gallery
 * Get paginated gallery of public apps (alias for /apps with enhanced features)
 */
router.get('/gallery', async (req, res) => {
    try {
        const { sortBy = 'popular', limit = 20, offset = 0 } = req.query;

        // Map sortBy values to database columns
        const sortMapping = {
            'popular': 'view_count',
            'recent': 'created_at',
            'rated': 'rating'
        };

        const dbSort = sortMapping[sortBy] || 'view_count';
        const orderBy = sortBy === 'recent' ? 'DESC' : 'DESC'; // Most popular/highest rated first

        const result = await query(
            `SELECT
                ip.id,
                ip.name as app_name,
                ip.description,
                ip.app_type,
                ip.created_at,
                ip.view_count,
                ip.subdomain,
                u.first_name,
                u.avatar_url,
                0 as rating
             FROM instavibe_projects ip
             LEFT JOIN users u ON ip.user_id = u.id
             WHERE ip.visibility = 'public'
               AND ip.deployment_id IS NOT NULL
             ORDER BY ip.${dbSort} ${orderBy}
             LIMIT $1 OFFSET $2`,
            [parseInt(limit), parseInt(offset)]
        );

        // Get total count for pagination
        const countResult = await query(
            `SELECT COUNT(*) as total
             FROM instavibe_projects
             WHERE visibility = 'public'
               AND deployment_id IS NOT NULL`
        );

        res.json({
            success: true,
            data: result.rows,
            total: parseInt(countResult.rows[0].total),
            limit: parseInt(limit),
            offset: parseInt(offset)
        });

    } catch (error) {
        logger.error('Error fetching InstaVibe gallery:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to load gallery',
            message: error.message
        });
    }
});

/**
 * GET /api/instavibe/preview/:id
 * Get public preview of an app (no auth required for public apps)
 */
router.get('/preview/:id', async (req, res) => {
    try {
        const { id } = req.params;

        // Get project details
        const projectResult = await query(
            `SELECT ip.*, d.subdomain, d.deployment_url
             FROM instavibe_projects ip
             LEFT JOIN deployments d ON ip.deployment_id = d.id
             WHERE ip.id = $1
               AND (ip.visibility = 'public' OR ip.visibility = 'unlisted')
               AND ip.deployment_id IS NOT NULL`,
            [id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'App not found or not public'
            });
        }

        const project = projectResult.rows[0];

        // Increment view count
        await query(
            'UPDATE instavibe_projects SET view_count = view_count + 1 WHERE id = $1',
            [id]
        );

        // Return preview data
        res.json({
            success: true,
            data: {
                id: project.id,
                app_name: project.name,
                description: project.description,
                app_type: project.app_type,
                subdomain: project.subdomain,
                deployment_url: project.deployment_url,
                preview_url: project.subdomain ? `https://${project.subdomain}.prompt-machine.com` : null,
                created_at: project.created_at
            }
        });

    } catch (error) {
        logger.error('Error loading app preview:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to load preview',
            message: error.message
        });
    }
});

module.exports = router;
