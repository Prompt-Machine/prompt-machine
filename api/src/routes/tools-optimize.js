// Tool-Specific AI Optimization Routes
// Endpoints for testing and optimizing individual tools

const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const modelTester = require('../services/modelTester');
const modelRecommender = require('../services/modelRecommender');
const { cache } = require('../config/redis');

// Middleware: Check tool ownership or admin access
async function checkToolAccess(req, res, next) {
    try {
        const toolId = req.params.id;
        const userId = req.user.id;
        const userRole = req.user.role;

        // Superadmins bypass ownership check
        if (userRole === 'superadmin') {
            return next();
        }

        // Check if user owns the tool
        const result = await query(
            'SELECT user_id FROM projects WHERE id = $1',
            [toolId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Not found',
                message: 'Tool not found'
            });
        }

        if (result.rows[0].user_id !== userId) {
            return res.status(403).json({
                error: 'Forbidden',
                message: 'You do not have access to this tool'
            });
        }

        next();
    } catch (error) {
        logger.error('Tool access check failed:', error);
        res.status(500).json({
            error: 'Internal server error',
            message: 'Failed to verify tool access'
        });
    }
}

/**
 * POST /api/tools/:id/optimize/test
 * Run comprehensive model testing (speed, cost, availability)
 * Body: { testInputs: {...}, testTypes: ['speed', 'cost', 'availability'] }
 */
router.post('/:id/optimize/test', checkToolAccess, async (req, res) => {
    try {
        const toolId = req.params.id;
        const { testInputs, testTypes = ['speed', 'cost', 'availability'] } = req.body;

        logger.info(`Starting optimization test for tool ${toolId}`, {
            testTypes,
            userId: req.user.id
        });

        // Validate test inputs
        if (!testInputs || typeof testInputs !== 'object') {
            return res.status(400).json({
                error: 'Validation error',
                message: 'Test inputs are required and must be an object'
            });
        }

        // Run comprehensive test
        const testResults = await modelTester.testAllModels(toolId, testInputs);

        // Generate recommendations
        const recommendations = modelRecommender.generateRecommendations(testResults);

        // Cache results for 1 hour
        const cacheKey = `optimize:results:${toolId}`;
        await cache.set(cacheKey, {
            testResults,
            recommendations,
            testInputs,
            testedAt: new Date(),
            testedBy: req.user.id
        }, 3600);

        res.json({
            success: true,
            data: {
                testResults,
                recommendations,
                summary: {
                    totalModels: testResults.length,
                    availableModels: testResults.filter(r => r.isAvailable).length,
                    unavailableModels: testResults.filter(r => !r.isAvailable).length,
                    fastestModel: recommendations.fastest?.model,
                    cheapestModel: recommendations.cheapest?.model,
                    recommendedModel: recommendations.bestBalance?.model
                }
            }
        });

    } catch (error) {
        logger.error('Model testing failed:', error);
        res.status(500).json({
            error: 'Test failed',
            message: error.message || 'Failed to test models'
        });
    }
});

/**
 * POST /api/tools/:id/optimize/test-speed
 * Run speed-only test for specific model
 * Body: { model: 'model-name', provider: 'anthropic', testInputs: {...}, iterations: 3 }
 */
router.post('/:id/optimize/test-speed', checkToolAccess, async (req, res) => {
    try {
        const toolId = req.params.id;
        const { model, provider = 'anthropic', testInputs, iterations = 3 } = req.body;

        if (!model) {
            return res.status(400).json({
                error: 'Validation error',
                message: 'Model name is required'
            });
        }

        if (!testInputs) {
            return res.status(400).json({
                error: 'Validation error',
                message: 'Test inputs are required'
            });
        }

        // Get tool
        const toolResult = await query('SELECT * FROM projects WHERE id = $1', [toolId]);
        if (toolResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Not found',
                message: 'Tool not found'
            });
        }

        const tool = toolResult.rows[0];

        // Check availability first
        const availability = await modelTester.checkModelAvailability(model, provider);

        if (!availability.isAvailable) {
            return res.status(400).json({
                error: 'Model unavailable',
                message: `Model ${model} is not available`,
                details: availability.error
            });
        }

        // Run speed test
        const speedResult = await modelTester.testSpeed(tool, model, provider, testInputs, iterations);

        res.json({
            success: true,
            data: speedResult
        });

    } catch (error) {
        logger.error('Speed test failed:', error);
        res.status(500).json({
            error: 'Test failed',
            message: error.message || 'Speed test failed'
        });
    }
});

/**
 * GET /api/tools/:id/optimize/results
 * Get cached test results
 */
router.get('/:id/optimize/results', checkToolAccess, async (req, res) => {
    try {
        const toolId = req.params.id;
        const cacheKey = `optimize:results:${toolId}`;

        const cached = await cache.get(cacheKey);

        if (!cached) {
            return res.status(404).json({
                error: 'Not found',
                message: 'No cached test results found. Run a test first.'
            });
        }

        res.json({
            success: true,
            data: cached
        });

    } catch (error) {
        logger.error('Failed to retrieve cached results:', error);
        res.status(500).json({
            error: 'Retrieval failed',
            message: 'Failed to retrieve test results'
        });
    }
});

/**
 * POST /api/tools/:id/optimize/apply
 * Apply optimization settings to a tool
 * Body: { model: 'model-name', provider: 'anthropic', overrideGlobal: true }
 */
router.post('/:id/optimize/apply', checkToolAccess, async (req, res) => {
    try {
        const toolId = req.params.id;
        const { model, provider, overrideGlobal = true } = req.body;

        if (!model) {
            return res.status(400).json({
                error: 'Validation error',
                message: 'Model name is required'
            });
        }

        // Get current tool settings
        const toolResult = await query('SELECT settings FROM projects WHERE id = $1', [toolId]);
        if (toolResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Not found',
                message: 'Tool not found'
            });
        }

        const currentSettings = toolResult.rows[0].settings || {};

        // Update AI optimization settings
        const newSettings = {
            ...currentSettings,
            ai_optimization: {
                override_global: overrideGlobal,
                force_model: model,
                force_provider: provider,
                updated_at: new Date().toISOString(),
                updated_by: req.user.id
            }
        };

        // Save to database
        await query(
            'UPDATE projects SET settings = $1, updated_at = NOW() WHERE id = $2',
            [JSON.stringify(newSettings), toolId]
        );

        logger.info(`Applied optimization settings to tool ${toolId}`, {
            model,
            provider,
            userId: req.user.id
        });

        res.json({
            success: true,
            message: 'Optimization settings applied successfully',
            data: {
                model,
                provider,
                overrideGlobal
            }
        });

    } catch (error) {
        logger.error('Failed to apply optimization:', error);
        res.status(500).json({
            error: 'Application failed',
            message: 'Failed to apply optimization settings'
        });
    }
});

/**
 * DELETE /api/tools/:id/optimize
 * Remove tool-specific optimization settings (revert to global)
 */
router.delete('/:id/optimize', checkToolAccess, async (req, res) => {
    try {
        const toolId = req.params.id;

        // Get current tool settings
        const toolResult = await query('SELECT settings FROM projects WHERE id = $1', [toolId]);
        if (toolResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Not found',
                message: 'Tool not found'
            });
        }

        const currentSettings = toolResult.rows[0].settings || {};

        // Remove AI optimization settings
        delete currentSettings.ai_optimization;

        // Save to database
        await query(
            'UPDATE projects SET settings = $1, updated_at = NOW() WHERE id = $2',
            [JSON.stringify(currentSettings), toolId]
        );

        logger.info(`Removed optimization settings from tool ${toolId}`, {
            userId: req.user.id
        });

        res.json({
            success: true,
            message: 'Tool-specific optimization settings removed. Using global settings.'
        });

    } catch (error) {
        logger.error('Failed to remove optimization:', error);
        res.status(500).json({
            error: 'Removal failed',
            message: 'Failed to remove optimization settings'
        });
    }
});

module.exports = router;
