/**
 * Model Router Routes
 *
 * Manages intelligent AI model selection and execution for cost optimization.
 *
 * @module routes/modelRouter
 */

const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const modelRouter = require('../services/modelRouter');
const logger = require('../utils/logger');

/**
 * Get available AI models
 * GET /api/models
 */
router.get('/', authenticate, async (req, res) => {
    try {
        const models = await modelRouter.getAvailableModels();

        res.json({
            success: true,
            data: models
        });
    } catch (error) {
        logger.error('Error getting models:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Select optimal model based on requirements
 * POST /api/models/select
 */
router.post('/select', authenticate, async (req, res) => {
    try {
        const { promptLength, expectedComplexity, speedTier, capabilities, costCap } = req.body;

        const options = {
            promptLength,
            expectedComplexity,
            speedTier,
            capabilities,
            costCap
        };

        const model = await modelRouter.selectModel(options);

        res.json({
            success: true,
            data: model
        });
    } catch (error) {
        logger.error('Error selecting model:', error);
        res.status(400).json({
            success: false,
            error: 'Bad request',
            message: error.message
        });
    }
});

/**
 * Execute prompt with optimal model
 * POST /api/models/execute
 */
router.post('/execute', authenticate, async (req, res) => {
    try {
        const { prompt, speedTier, capabilities, costCap, maxTokens } = req.body;

        if (!prompt) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'prompt is required'
            });
        }

        const options = {
            speedTier: speedTier || 'balanced',
            capabilities,
            costCap,
            maxTokens: maxTokens || 4096,
            userId: req.user.id
        };

        const result = await modelRouter.execute(prompt, options);

        res.json({
            success: true,
            data: result
        });
    } catch (error) {
        logger.error('Error executing with model router:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Get model usage statistics
 * GET /api/models/usage
 */
router.get('/usage', authenticate, async (req, res) => {
    try {
        const { startDate, endDate, modelName } = req.query;

        const dateRange = {};
        if (startDate) dateRange.startDate = new Date(startDate);
        if (endDate) dateRange.endDate = new Date(endDate);

        const stats = await modelRouter.getUsageStats(
            req.user.id,
            dateRange,
            modelName
        );

        res.json({
            success: true,
            data: stats
        });
    } catch (error) {
        logger.error('Error getting model usage stats:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Set tool-specific model preferences
 * POST /api/models/preferences/:projectId
 */
router.post('/preferences/:projectId', authenticate, async (req, res) => {
    try {
        const { projectId } = req.params;
        const { preferredModel, speedTier, capabilities, costCap } = req.body;

        // Verify user owns the project
        const { query } = require('../config/database');
        const projectResult = await query(
            'SELECT id FROM projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Not found',
                message: 'Project not found'
            });
        }

        const preferences = {
            preferredModel,
            speedTier,
            capabilities,
            costCap
        };

        await modelRouter.setToolPreferences(projectId, preferences);

        res.json({
            success: true,
            message: 'Model preferences updated successfully'
        });
    } catch (error) {
        logger.error('Error setting model preferences:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Get tool-specific model preferences
 * GET /api/models/preferences/:projectId
 */
router.get('/preferences/:projectId', authenticate, async (req, res) => {
    try {
        const { projectId } = req.params;

        // Verify user owns the project
        const { query } = require('../config/database');
        const projectResult = await query(
            'SELECT id FROM projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Not found',
                message: 'Project not found'
            });
        }

        const prefsResult = await query(
            'SELECT * FROM tool_model_preferences WHERE project_id = $1',
            [projectId]
        );

        const preferences = prefsResult.rows[0] || null;

        res.json({
            success: true,
            data: preferences
        });
    } catch (error) {
        logger.error('Error getting model preferences:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Estimate cost for a prompt
 * POST /api/models/estimate-cost
 */
router.post('/estimate-cost', authenticate, async (req, res) => {
    try {
        const { prompt, expectedOutputLength, modelName } = req.body;

        if (!prompt) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'prompt is required'
            });
        }

        const promptLength = prompt.length;
        const outputLength = expectedOutputLength || promptLength * 2;

        const estimate = await modelRouter.estimateCost(
            promptLength,
            outputLength,
            modelName
        );

        res.json({
            success: true,
            data: estimate
        });
    } catch (error) {
        logger.error('Error estimating cost:', error);
        res.status(400).json({
            success: false,
            error: 'Bad request',
            message: error.message
        });
    }
});

/**
 * Get cost savings report
 * GET /api/models/savings
 */
router.get('/savings', authenticate, async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        const dateRange = {};
        if (startDate) dateRange.startDate = new Date(startDate);
        if (endDate) dateRange.endDate = new Date(endDate);

        const savings = await modelRouter.getSavingsReport(req.user.id, dateRange);

        res.json({
            success: true,
            data: savings
        });
    } catch (error) {
        logger.error('Error getting savings report:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: error.message
        });
    }
});

module.exports = router;
