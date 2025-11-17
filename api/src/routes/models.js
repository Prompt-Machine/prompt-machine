// AI Model Management Routes
// Global endpoints for model availability, pricing, and information

const express = require('express');
const router = express.Router();
const { logger } = require('../utils/logger');
const modelTester = require('../services/modelTester');
const modelRecommender = require('../services/modelRecommender');
const { cache } = require('../config/redis');

/**
 * GET /api/models/available
 * List all available models across providers
 * Query params: provider (optional, defaults to ACTIVE_AI_PROVIDER)
 */
router.get('/available', async (req, res) => {
    try {
        const provider = req.query.provider || process.env.ACTIVE_AI_PROVIDER || 'anthropic';

        // Get known models for provider
        const knownModels = modelTester.knownModels[provider] || [];

        if (knownModels.length === 0) {
            return res.status(404).json({
                error: 'Not found',
                message: `No known models for provider: ${provider}`
            });
        }

        // Check availability for each model (with caching)
        const availabilityChecks = await Promise.all(
            knownModels.map(async (modelInfo) => {
                const cacheKey = `model:availability:${modelInfo.name}`;

                // Check cache first (5 minute TTL)
                let availability = await cache.get(cacheKey);

                if (!availability) {
                    // Check availability
                    availability = await modelTester.checkModelAvailability(modelInfo.name, provider);

                    // Cache for 5 minutes
                    await cache.set(cacheKey, availability, 300);
                }

                return {
                    ...modelInfo,
                    ...availability
                };
            })
        );

        const available = availabilityChecks.filter(m => m.isAvailable);
        const unavailable = availabilityChecks.filter(m => !m.isAvailable);

        res.json({
            success: true,
            data: {
                provider,
                total: availabilityChecks.length,
                available: available.length,
                unavailable: unavailable.length,
                models: {
                    available,
                    unavailable: unavailable.map(m => ({
                        ...m,
                        howToEnable: modelRecommender.getEnableGuide(m.name, provider)
                    }))
                }
            }
        });

    } catch (error) {
        logger.error('Failed to list available models:', error);
        res.status(500).json({
            error: 'Listing failed',
            message: 'Failed to retrieve available models'
        });
    }
});

/**
 * POST /api/models/check-availability
 * Check if specific model is available
 * Body: { model: 'model-name', provider: 'anthropic' }
 */
router.post('/check-availability', async (req, res) => {
    try {
        const { model, provider = 'anthropic' } = req.body;

        if (!model) {
            return res.status(400).json({
                error: 'Validation error',
                message: 'Model name is required'
            });
        }

        const availability = await modelTester.checkModelAvailability(model, provider);

        res.json({
            success: true,
            data: {
                ...availability,
                howToEnable: !availability.isAvailable
                    ? modelRecommender.getEnableGuide(model, provider)
                    : null
            }
        });

    } catch (error) {
        logger.error('Availability check failed:', error);
        res.status(500).json({
            error: 'Check failed',
            message: 'Failed to check model availability'
        });
    }
});

/**
 * GET /api/models/pricing
 * Get current pricing information for all models
 * Query params: provider (optional)
 */
router.get('/pricing', async (req, res) => {
    try {
        const provider = req.query.provider || process.env.ACTIVE_AI_PROVIDER || 'anthropic';

        const knownModels = modelTester.knownModels[provider] || [];

        if (knownModels.length === 0) {
            return res.status(404).json({
                error: 'Not found',
                message: `No known models for provider: ${provider}`
            });
        }

        const pricing = knownModels.map(model => ({
            model: model.name,
            provider,
            tier: model.tier,
            pricing: model.cost,
            costPer1kInput: model.cost.input,
            costPer1kOutput: model.cost.output,
            estimates: {
                small: modelRecommender.projectMonthlyCost(
                    (500 * model.cost.input / 1000) + (200 * model.cost.output / 1000),
                    100
                ),
                medium: modelRecommender.projectMonthlyCost(
                    (2000 * model.cost.input / 1000) + (800 * model.cost.output / 1000),
                    1000
                ),
                large: modelRecommender.projectMonthlyCost(
                    (5000 * model.cost.input / 1000) + (2000 * model.cost.output / 1000),
                    10000
                )
            }
        }));

        res.json({
            success: true,
            data: {
                provider,
                currency: 'USD',
                models: pricing,
                note: 'Costs are estimates based on average token usage. Actual costs may vary.'
            }
        });

    } catch (error) {
        logger.error('Failed to retrieve pricing:', error);
        res.status(500).json({
            error: 'Retrieval failed',
            message: 'Failed to retrieve pricing information'
        });
    }
});

/**
 * GET /api/models/list
 * Get list of all known models for a provider (with metadata)
 * Query params: provider (optional)
 */
router.get('/list', async (req, res) => {
    try {
        const provider = req.query.provider || process.env.ACTIVE_AI_PROVIDER || 'anthropic';

        const knownModels = modelTester.knownModels[provider] || [];

        if (knownModels.length === 0) {
            return res.status(404).json({
                error: 'Not found',
                message: `No known models for provider: ${provider}`
            });
        }

        res.json({
            success: true,
            data: {
                provider,
                count: knownModels.length,
                models: knownModels
            }
        });

    } catch (error) {
        logger.error('Failed to list models:', error);
        res.status(500).json({
            error: 'Listing failed',
            message: 'Failed to list models'
        });
    }
});

/**
 * GET /api/models/providers
 * Get list of supported AI providers
 */
router.get('/providers', async (req, res) => {
    try {
        const providers = Object.keys(modelTester.knownModels);

        const providerInfo = providers.map(provider => ({
            name: provider,
            displayName: provider.charAt(0).toUpperCase() + provider.slice(1),
            modelCount: modelTester.knownModels[provider].length,
            isActive: provider === (process.env.ACTIVE_AI_PROVIDER || 'anthropic'),
            requiresApiKey: true,
            envVarName: provider === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'OPENAI_API_KEY'
        }));

        res.json({
            success: true,
            data: {
                active: process.env.ACTIVE_AI_PROVIDER || 'anthropic',
                providers: providerInfo
            }
        });

    } catch (error) {
        logger.error('Failed to list providers:', error);
        res.status(500).json({
            error: 'Listing failed',
            message: 'Failed to list providers'
        });
    }
});

module.exports = router;
