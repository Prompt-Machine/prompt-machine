// Deployment Routes
// Handles tool deployment to subdomains and custom domains

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db, query, transaction } = require('../config/database');
const { authenticate, checkOwnership } = require('../middleware/auth');
const { validateUUID } = require('../middleware/validation');
const { deployTool, undeployTool, updateDeployment } = require('../services/deploymentService');
const { logger, logDeployment } = require('../utils/logger');
const { invalidateCache } = require('../config/redis');
const domainSettings = require('../services/domainSettings');

const router = express.Router();

// GET /api/deployments
router.get('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role;
        const isAdmin = ['admin', 'superadmin'].includes(userRole);
        const { status, limit = 20, offset = 0 } = req.query;
        
        let deploymentsQuery = `
            SELECT d.*, 
                   p.name as project_name,
                   p.slug as project_slug,
                   u.email as owner_email
            FROM deployments d
            JOIN projects p ON p.id = d.project_id
            JOIN users u ON u.id = p.user_id
        `;
        
        const conditions = [];
        const queryParams = [];
        let paramCount = 1;
        
        if (!isAdmin) {
            conditions.push(`p.user_id = $${paramCount}`);
            queryParams.push(userId);
            paramCount++;
        }
        
        if (status) {
            conditions.push(`d.status = $${paramCount}`);
            queryParams.push(status);
            paramCount++;
        }
        
        if (conditions.length > 0) {
            deploymentsQuery += ' WHERE ' + conditions.join(' AND ');
        }
        
        deploymentsQuery += ` ORDER BY d.created_at DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
        queryParams.push(limit, offset);
        
        const result = await query(deploymentsQuery, queryParams);
        
        res.json({
            success: true,
            deployments: result.rows,
            pagination: {
                limit: parseInt(limit),
                offset: parseInt(offset)
            }
        });
        
    } catch (error) {
        logger.error('Get deployments error:', error);
        res.status(500).json({
            error: 'Failed to retrieve deployments',
            message: 'Could not load deployments'
        });
    }
});

// GET /api/deployments/:id
router.get('/:id', validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const userRole = req.user.role;
        const isAdmin = ['admin', 'superadmin'].includes(userRole);
        
        let deploymentQuery = `
            SELECT d.*, 
                   p.name as project_name,
                   p.slug as project_slug,
                   p.prompt_system,
                   p.prompt_template,
                   p.settings as project_settings,
                   u.email as owner_email
            FROM deployments d
            JOIN projects p ON p.id = d.project_id
            JOIN users u ON u.id = p.user_id
            WHERE d.id = $1
        `;
        
        const queryParams = [id];
        
        if (!isAdmin) {
            deploymentQuery += ' AND p.user_id = $2';
            queryParams.push(userId);
        }
        
        const result = await query(deploymentQuery, queryParams);
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Deployment not found',
                message: 'The requested deployment does not exist'
            });
        }
        
        res.json({
            success: true,
            deployment: result.rows[0]
        });
        
    } catch (error) {
        logger.error('Get deployment error:', error);
        res.status(500).json({
            error: 'Failed to retrieve deployment',
            message: 'Could not load deployment details'
        });
    }
});

// POST /api/deployments
router.post('/', invalidateCache(['deployments:*', 'tools:*']), async (req, res) => {
    try {
        const userId = req.user.id;
        const { project_id, subdomain, custom_domain, deployment_config = {} } = req.body;

        // Get tool URL for this deployment
        const toolUrl = await domainSettings.buildToolUrl(subdomain);
        
        // Verify project ownership
        const project = await db.findProjectById(project_id, userId);
        
        if (!project) {
            return res.status(404).json({
                error: 'Project not found',
                message: 'The specified project does not exist or you do not have access'
            });
        }
        
        // Check if subdomain is available (but allow redeployment to same subdomain for same project)
        const subdomainCheck = await query(
            'SELECT id, project_id FROM deployments WHERE subdomain = $1 AND status = $2',
            [subdomain, 'active']
        );

        if (subdomainCheck.rows.length > 0) {
            const existingDeployment = subdomainCheck.rows[0];
            // If the subdomain is used by a DIFFERENT project, it's taken
            if (existingDeployment.project_id !== project_id) {
                return res.status(409).json({
                    error: 'Subdomain taken',
                    message: 'This subdomain is already in use by another tool'
                });
            }
            // If it's the same project, we'll deactivate the old one below, so no error
            logger.info(`Redeploying project ${project_id} to existing subdomain ${subdomain}`);
        }
        
        // Check deployment limit (superadmin bypass)
        if (req.user.role !== 'superadmin') {
            const subscription = await db.findActiveSubscription(userId);
            const deploymentLimit = subscription?.limits?.deployments || 1;

            if (deploymentLimit !== -1) {
                // Count active deployments excluding the current project (to allow redeployment)
                const deploymentCount = await query(`
                    SELECT COUNT(*) FROM deployments d
                    JOIN projects p ON p.id = d.project_id
                    WHERE p.user_id = $1 AND d.status = $2 AND d.project_id != $3
                `, [userId, 'active', project_id]);

                if (parseInt(deploymentCount.rows[0].count) >= deploymentLimit) {
                    return res.status(403).json({
                        error: 'Deployment limit reached',
                        message: `Your plan allows only ${deploymentLimit} active deployments. Please upgrade or deactivate an existing deployment.`
                    });
                }
            }
        }
        
        // Create deployment record
        const deployment = await transaction(async (client) => {
            // Delete any existing deployments for this project to allow redeployment
            // This handles the case where the user wants to redeploy to the same subdomain
            await client.query(
                'DELETE FROM deployments WHERE project_id = $1',
                [project_id]
            );

            // Create new deployment
            const result = await client.query(`
                INSERT INTO deployments (
                    project_id, version, subdomain, custom_domain,
                    ssl_enabled, status, deployment_config
                ) VALUES ($1, $2, $3, $4, $5, $6, $7)
                RETURNING *
            `, [project_id, project.version, subdomain, custom_domain,
                true, 'pending', deployment_config]);

            return result.rows[0];
        });
        
        // Deploy the tool asynchronously
        deployTool(deployment.id, project, subdomain)
            .then(() => {
                // Update deployment status
                query(
                    'UPDATE deployments SET status = $1, deployed_at = NOW() WHERE id = $2',
                    ['active', deployment.id]
                );
                
                // Log deployment
                logDeployment(project_id, subdomain, 'success', {
                    deployment_id: deployment.id,
                    user_id: userId
                });
                
                // Send notification
                const { sendToolDeployed } = require('../services/emailService');
                sendToolDeployed(
                    { email: req.user.email, first_name: req.user.first_name },
                    project,
                    toolUrl
                );
            })
            .catch(error => {
                // Update deployment status
                query(
                    'UPDATE deployments SET status = $1, error_log = $2 WHERE id = $3',
                    ['failed', error.message, deployment.id]
                );
                
                // Log deployment error
                logDeployment(project_id, subdomain, 'failed', {
                    deployment_id: deployment.id,
                    error: error.message
                });
            });
        
        // Track event
        await db.trackEvent({
            user_id: userId,
            project_id: project_id,
            event_type: 'deployment_created',
            event_category: 'deployments',
            event_action: 'create',
            metadata: { deployment_id: deployment.id, subdomain }
        });
        
        logger.info(`Deployment created for project ${project_id} by user ${req.user.email}`);
        
        res.status(201).json({
            success: true,
            message: 'Deployment initiated',
            deployment: {
                ...deployment,
                url: toolUrl
            }
        });
        
    } catch (error) {
        logger.error('Create deployment error:', error);
        res.status(500).json({
            error: 'Failed to create deployment',
            message: 'Could not deploy the tool'
        });
    }
});

// PUT /api/deployments/:id
router.put('/:id', validateUUID('id'), invalidateCache(['deployments:*']), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const updates = req.body;
        
        // Verify ownership
        const deploymentCheck = await query(`
            SELECT d.*, p.user_id 
            FROM deployments d
            JOIN projects p ON p.id = d.project_id
            WHERE d.id = $1
        `, [id]);
        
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
                message: 'You do not have permission to modify this deployment'
            });
        }
        
        // Update deployment
        const allowedUpdates = ['custom_domain', 'deployment_config', 'ssl_enabled'];
        const filteredUpdates = {};
        
        Object.keys(updates).forEach(key => {
            if (allowedUpdates.includes(key)) {
                filteredUpdates[key] = updates[key];
            }
        });
        
        if (Object.keys(filteredUpdates).length === 0) {
            return res.status(400).json({
                error: 'No valid updates',
                message: 'No valid fields to update'
            });
        }
        
        const updateQuery = `
            UPDATE deployments
            SET ${Object.keys(filteredUpdates).map((key, i) => `${key} = $${i + 2}`).join(', ')},
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $1
            RETURNING *
        `;
        
        const result = await query(updateQuery, [id, ...Object.values(filteredUpdates)]);
        
        // Apply changes if deployment is active
        if (deployment.status === 'active') {
            await updateDeployment(id, filteredUpdates);
        }
        
        logger.info(`Deployment ${id} updated by user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Deployment updated successfully',
            deployment: result.rows[0]
        });
        
    } catch (error) {
        logger.error('Update deployment error:', error);
        res.status(500).json({
            error: 'Failed to update deployment',
            message: 'Could not update the deployment'
        });
    }
});

// DELETE /api/deployments/:id
router.delete('/:id', validateUUID('id'), invalidateCache(['deployments:*', 'tools:*']), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        
        // Verify ownership
        const deploymentCheck = await query(`
            SELECT d.*, p.user_id, p.name as project_name
            FROM deployments d
            JOIN projects p ON p.id = d.project_id
            WHERE d.id = $1
        `, [id]);
        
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
        if (deployment.status === 'active') {
            await undeployTool(deployment);
        }
        
        // Delete deployment record
        await query('DELETE FROM deployments WHERE id = $1', [id]);
        
        // Track event
        await db.trackEvent({
            user_id: userId,
            project_id: deployment.project_id,
            event_type: 'deployment_deleted',
            event_category: 'deployments',
            event_action: 'delete',
            metadata: { deployment_id: id, subdomain: deployment.subdomain }
        });
        
        logger.info(`Deployment ${id} deleted by user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Deployment deleted successfully'
        });
        
    } catch (error) {
        logger.error('Delete deployment error:', error);
        res.status(500).json({
            error: 'Failed to delete deployment',
            message: 'Could not delete the deployment'
        });
    }
});

// POST /api/deployments/:id/activate
router.post('/:id/activate', validateUUID('id'), invalidateCache(['deployments:*']), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        
        // Get deployment details
        const deploymentResult = await query(`
            SELECT d.*, p.* 
            FROM deployments d
            JOIN projects p ON p.id = d.project_id
            WHERE d.id = $1 AND p.user_id = $2
        `, [id, userId]);
        
        if (deploymentResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Deployment not found',
                message: 'The requested deployment does not exist'
            });
        }
        
        const deployment = deploymentResult.rows[0];
        
        if (deployment.status === 'active') {
            return res.json({
                success: true,
                message: 'Deployment is already active',
                deployment
            });
        }
        
        // Activate deployment
        await deployTool(id, deployment, deployment.subdomain);
        
        // Update status
        await query(
            'UPDATE deployments SET status = $1, deployed_at = NOW() WHERE id = $2',
            ['active', id]
        );
        
        logger.info(`Deployment ${id} activated by user ${req.user.email}`);

        const activationUrl = await domainSettings.buildToolUrl(deployment.subdomain);

        res.json({
            success: true,
            message: 'Deployment activated successfully',
            url: activationUrl
        });
        
    } catch (error) {
        logger.error('Activate deployment error:', error);
        res.status(500).json({
            error: 'Failed to activate deployment',
            message: 'Could not activate the deployment'
        });
    }
});

// POST /api/deployments/:id/deactivate
router.post('/:id/deactivate', validateUUID('id'), invalidateCache(['deployments:*']), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        
        // Get deployment details
        const deploymentResult = await query(`
            SELECT d.*, p.user_id 
            FROM deployments d
            JOIN projects p ON p.id = d.project_id
            WHERE d.id = $1 AND p.user_id = $2
        `, [id, userId]);
        
        if (deploymentResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Deployment not found',
                message: 'The requested deployment does not exist'
            });
        }
        
        const deployment = deploymentResult.rows[0];
        
        if (deployment.status !== 'active') {
            return res.json({
                success: true,
                message: 'Deployment is already inactive',
                deployment
            });
        }
        
        // Deactivate deployment
        await undeployTool(deployment);
        
        // Update status
        await query(
            'UPDATE deployments SET status = $1, updated_at = NOW() WHERE id = $2',
            ['inactive', id]
        );
        
        logger.info(`Deployment ${id} deactivated by user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Deployment deactivated successfully'
        });
        
    } catch (error) {
        logger.error('Deactivate deployment error:', error);
        res.status(500).json({
            error: 'Failed to deactivate deployment',
            message: 'Could not deactivate the deployment'
        });
    }
});

// GET /api/deployments/check-subdomain/:subdomain
router.get('/check-subdomain/:subdomain', async (req, res) => {
    try {
        const { subdomain } = req.params;
        
        // Validate subdomain format
        const subdomainRegex = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
        
        if (!subdomainRegex.test(subdomain)) {
            return res.json({
                available: false,
                reason: 'Invalid subdomain format. Use only lowercase letters, numbers, and hyphens.'
            });
        }
        
        // Check if subdomain is reserved
        const reserved = ['www', 'api', 'app', 'admin', 'blog', 'shop', 'mail', 'ftp'];
        if (reserved.includes(subdomain)) {
            return res.json({
                available: false,
                reason: 'This subdomain is reserved'
            });
        }
        
        // Check if subdomain is taken
        const result = await query(
            'SELECT id FROM deployments WHERE subdomain = $1 AND status = $2',
            [subdomain, 'active']
        );
        
        res.json({
            available: result.rows.length === 0,
            reason: result.rows.length > 0 ? 'Subdomain is already taken' : null
        });
        
    } catch (error) {
        logger.error('Check subdomain error:', error);
        res.status(500).json({
            error: 'Failed to check subdomain',
            message: 'Could not verify subdomain availability'
        });
    }
});

module.exports = router;
