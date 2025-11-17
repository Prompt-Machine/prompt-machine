/**
 * Workflow Engine Routes
 *
 * RESTful API for tool chaining and workflow automation
 */

const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { validateRequest, schemas } = require('../middleware/validation');
const workflowEngine = require('../services/workflowEngine');
const { logger } = require('../utils/logger');

/**
 * Create a new workflow
 * POST /api/workflows
 */
router.post('/',
    authenticate,
    async (req, res) => {
        try {
            const { name, description, steps, settings } = req.body;

            // Validate required fields
            if (!name || !steps) {
                return res.status(400).json({
                    success: false,
                    error: 'Validation error',
                    message: 'Name and steps are required'
                });
            }

            const workflow = await workflowEngine.createWorkflow({
                userId: req.user.id,
                name,
                description,
                steps,
                settings: settings || {}
            });

            res.status(201).json({
                success: true,
                data: workflow
            });
        } catch (error) {
            logger.error('Create workflow failed:', error);
            res.status(500).json({
                success: false,
                error: 'Internal server error',
                message: error.message
            });
        }
    }
);

/**
 * List workflows for authenticated user
 * GET /api/workflows
 */
router.get('/',
    authenticate,
    async (req, res) => {
        try {
            const { limit, offset, isActive } = req.query;

            const workflows = await workflowEngine.listWorkflows(req.user.id, {
                limit: parseInt(limit) || 50,
                offset: parseInt(offset) || 0,
                isActive: isActive === 'true' ? true : isActive === 'false' ? false : undefined
            });

            res.json({
                success: true,
                data: workflows
            });
        } catch (error) {
            logger.error('List workflows failed:', error);
            res.status(500).json({
                success: false,
                error: 'Internal server error',
                message: error.message
            });
        }
    }
);

/**
 * Get workflow by ID
 * GET /api/workflows/:id
 */
router.get('/:id',
    authenticate,
    async (req, res) => {
        try {
            const { id } = req.params;

            const workflow = await workflowEngine.getWorkflow(id, req.user.id);

            if (!workflow) {
                return res.status(404).json({
                    success: false,
                    error: 'Not found',
                    message: 'Workflow not found'
                });
            }

            res.json({
                success: true,
                data: workflow
            });
        } catch (error) {
            logger.error('Get workflow failed:', error);
            res.status(500).json({
                success: false,
                error: 'Internal server error',
                message: error.message
            });
        }
    }
);

/**
 * Update workflow
 * PUT /api/workflows/:id
 */
router.put('/:id',
    authenticate,
    async (req, res) => {
        try {
            const { id } = req.params;
            const { name, description, steps, settings, isActive } = req.body;

            const workflow = await workflowEngine.updateWorkflow({
                workflowId: id,
                userId: req.user.id,
                name,
                description,
                steps,
                settings,
                isActive
            });

            res.json({
                success: true,
                data: workflow
            });
        } catch (error) {
            logger.error('Update workflow failed:', error);
            res.status(500).json({
                success: false,
                error: 'Internal server error',
                message: error.message
            });
        }
    }
);

/**
 * Delete workflow
 * DELETE /api/workflows/:id
 */
router.delete('/:id',
    authenticate,
    async (req, res) => {
        try {
            const { id } = req.params;

            await workflowEngine.deleteWorkflow(id, req.user.id);

            res.json({
                success: true,
                message: 'Workflow deleted successfully'
            });
        } catch (error) {
            logger.error('Delete workflow failed:', error);
            res.status(500).json({
                success: false,
                error: 'Internal server error',
                message: error.message
            });
        }
    }
);

/**
 * Execute a workflow
 * POST /api/workflows/:id/execute
 */
router.post('/:id/execute',
    authenticate,
    async (req, res) => {
        try {
            const { id } = req.params;
            const { inputs, settings } = req.body;

            if (!inputs) {
                return res.status(400).json({
                    success: false,
                    error: 'Validation error',
                    message: 'Inputs are required'
                });
            }

            const result = await workflowEngine.executeWorkflow({
                workflowId: id,
                userId: req.user.id,
                inputs,
                settings: settings || {}
            });

            res.json({
                success: true,
                data: result
            });
        } catch (error) {
            logger.error('Execute workflow failed:', error);
            res.status(500).json({
                success: false,
                error: 'Workflow execution failed',
                message: error.message
            });
        }
    }
);

/**
 * Get workflow execution history
 * GET /api/workflows/:id/executions
 */
router.get('/:id/executions',
    authenticate,
    async (req, res) => {
        try {
            const { id } = req.params;
            const { limit, offset, status } = req.query;

            const executions = await workflowEngine.getExecutionHistory(id, req.user.id, {
                limit: parseInt(limit) || 50,
                offset: parseInt(offset) || 0,
                status
            });

            res.json({
                success: true,
                data: executions
            });
        } catch (error) {
            logger.error('Get execution history failed:', error);
            res.status(500).json({
                success: false,
                error: 'Internal server error',
                message: error.message
            });
        }
    }
);

/**
 * Get workflow analytics
 * GET /api/workflows/:id/analytics
 */
router.get('/:id/analytics',
    authenticate,
    async (req, res) => {
        try {
            const { id } = req.params;

            const analytics = await workflowEngine.getWorkflowAnalytics(id, req.user.id);

            res.json({
                success: true,
                data: analytics
            });
        } catch (error) {
            logger.error('Get workflow analytics failed:', error);
            res.status(500).json({
                success: false,
                error: 'Internal server error',
                message: error.message
            });
        }
    }
);

/**
 * Get execution details
 * GET /api/workflows/executions/:executionId
 */
router.get('/executions/:executionId',
    authenticate,
    async (req, res) => {
        try {
            const { executionId } = req.params;

            const execution = await workflowEngine.getExecution(executionId, req.user.id);

            if (!execution) {
                return res.status(404).json({
                    success: false,
                    error: 'Not found',
                    message: 'Execution not found'
                });
            }

            res.json({
                success: true,
                data: execution
            });
        } catch (error) {
            logger.error('Get execution failed:', error);
            res.status(500).json({
                success: false,
                error: 'Internal server error',
                message: error.message
            });
        }
    }
);

module.exports = router;
