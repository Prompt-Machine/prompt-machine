/**
 * Model Sync Service
 * Fetches and syncs available AI models from provider APIs
 * Ensures system always has current model information
 */

const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const Anthropic = require('@anthropic-ai/sdk');
const OpenAI = require('openai');

class ModelSyncService {
    constructor() {
        this.providers = {
            anthropic: {
                name: 'Anthropic',
                client: null,
                modelsEndpoint: null
            },
            openai: {
                name: 'OpenAI',
                client: null,
                modelsEndpoint: 'models'
            }
        };

        // Model metadata that we maintain
        this.modelMetadata = {
            // Anthropic models - Updated December 2025
            'claude-sonnet-4-20250514': {
                displayName: 'Claude Sonnet 4',
                speedTier: 'balanced',
                qualityScore: 9.5,
                contextWindow: 200000,
                supportsVision: true,
                supportsTools: true,
                costPer1kInputTokens: 0.003,
                costPer1kOutputTokens: 0.015,
                recommendedFor: ['quality', 'balanced'],
                description: 'Latest Claude Sonnet with excellent reasoning and creativity'
            },
            'claude-3-5-haiku-20241022': {
                displayName: 'Claude 3.5 Haiku',
                speedTier: 'fast',
                qualityScore: 8.0,
                contextWindow: 200000,
                supportsVision: true,
                supportsTools: true,
                costPer1kInputTokens: 0.001,
                costPer1kOutputTokens: 0.005,
                recommendedFor: ['speed', 'cost'],
                description: 'Fast and cost-effective for simpler tasks'
            },
            'claude-3-opus-20240229': {
                displayName: 'Claude 3 Opus',
                speedTier: 'best',
                qualityScore: 9.8,
                contextWindow: 200000,
                supportsVision: true,
                supportsTools: true,
                costPer1kInputTokens: 0.015,
                costPer1kOutputTokens: 0.075,
                recommendedFor: ['quality'],
                description: 'Most capable model for complex analysis and tasks'
            },
            'claude-3-sonnet-20240229': {
                displayName: 'Claude 3 Sonnet (Legacy)',
                speedTier: 'balanced',
                qualityScore: 8.5,
                contextWindow: 200000,
                supportsVision: true,
                supportsTools: true,
                costPer1kInputTokens: 0.003,
                costPer1kOutputTokens: 0.015,
                recommendedFor: ['balanced'],
                description: 'Previous generation balanced model'
            },
            'claude-3-haiku-20240307': {
                displayName: 'Claude 3 Haiku (Legacy)',
                speedTier: 'fast',
                qualityScore: 7.5,
                contextWindow: 200000,
                supportsVision: true,
                supportsTools: true,
                costPer1kInputTokens: 0.00025,
                costPer1kOutputTokens: 0.00125,
                recommendedFor: ['speed', 'cost'],
                description: 'Previous generation fast model'
            },

            // OpenAI models
            'gpt-4o': {
                displayName: 'GPT-4 Optimized',
                speedTier: 'balanced',
                qualityScore: 9.2,
                contextWindow: 128000,
                supportsVision: true,
                supportsTools: true,
                costPer1kInputTokens: 0.005,
                costPer1kOutputTokens: 0.015,
                recommendedFor: ['quality', 'balanced'],
                description: 'OpenAI\'s flagship multimodal model'
            },
            'gpt-4o-mini': {
                displayName: 'GPT-4 Optimized Mini',
                speedTier: 'fast',
                qualityScore: 8.0,
                contextWindow: 128000,
                supportsVision: true,
                supportsTools: true,
                costPer1kInputTokens: 0.00015,
                costPer1kOutputTokens: 0.0006,
                recommendedFor: ['speed', 'cost'],
                description: 'Small, fast, and cost-effective'
            },
            'gpt-4-turbo': {
                displayName: 'GPT-4 Turbo',
                speedTier: 'balanced',
                qualityScore: 9.0,
                contextWindow: 128000,
                supportsVision: true,
                supportsTools: true,
                costPer1kInputTokens: 0.01,
                costPer1kOutputTokens: 0.03,
                recommendedFor: ['quality'],
                description: 'High-quality reasoning with vision support'
            }
        };
    }

    /**
     * Initialize clients with API keys
     */
    initializeClients() {
        // Initialize Anthropic client if API key exists
        if (process.env.ANTHROPIC_API_KEY) {
            this.providers.anthropic.client = new Anthropic({
                apiKey: process.env.ANTHROPIC_API_KEY
            });
        }

        // Initialize OpenAI client if API key exists
        if (process.env.OPENAI_API_KEY) {
            this.providers.openai.client = new OpenAI({
                apiKey: process.env.OPENAI_API_KEY
            });
        }
    }

    /**
     * Fetch available models from Anthropic
     */
    async fetchAnthropicModels() {
        try {
            // Anthropic doesn't have a models endpoint yet, so we use known models
            // In future, when they add an endpoint, we can fetch dynamically
            // Updated December 2025 - claude-3-5-sonnet-20241022 is DEPRECATED
            const knownModels = [
                'claude-sonnet-4-20250514',
                'claude-3-5-haiku-20241022',
                'claude-3-opus-20240229',
                'claude-3-sonnet-20240229',
                'claude-3-haiku-20240307'
            ];

            // Verify API key works by making a minimal request
            if (this.providers.anthropic.client) {
                try {
                    await this.providers.anthropic.client.messages.create({
                        model: 'claude-3-haiku-20240307',
                        max_tokens: 1,
                        messages: [{ role: 'user', content: 'test' }]
                    });
                } catch (error) {
                    if (!error.message.includes('max_tokens')) {
                        logger.warn('Anthropic API key validation failed');
                        return [];
                    }
                }
            }

            return knownModels.map(modelId => ({
                modelId,
                provider: 'anthropic',
                ...this.modelMetadata[modelId],
                lastVerified: new Date()
            }));

        } catch (error) {
            logger.error('Failed to fetch Anthropic models:', error);
            return [];
        }
    }

    /**
     * Fetch available models from OpenAI
     */
    async fetchOpenAIModels() {
        try {
            if (!this.providers.openai.client) {
                return [];
            }

            const response = await this.providers.openai.client.models.list();
            const models = response.data
                .filter(m =>
                    m.id.startsWith('gpt-4') ||
                    m.id.startsWith('gpt-3.5')
                )
                .map(m => ({
                    modelId: m.id,
                    provider: 'openai',
                    ...this.modelMetadata[m.id] || {
                        displayName: m.id,
                        speedTier: 'balanced',
                        qualityScore: 7.0,
                        contextWindow: 8192,
                        supportsVision: false,
                        supportsTools: true,
                        costPer1kInputTokens: 0.001,
                        costPer1kOutputTokens: 0.002,
                        recommendedFor: ['general'],
                        description: 'OpenAI model'
                    },
                    lastVerified: new Date()
                }));

            return models;

        } catch (error) {
            logger.error('Failed to fetch OpenAI models:', error);
            return [];
        }
    }

    /**
     * Sync models from all providers to database
     */
    async syncModels(options = {}) {
        const { forceRefresh = false } = options;
        const results = {
            synced: [],
            failed: [],
            timestamp: new Date()
        };

        try {
            // Initialize clients
            this.initializeClients();

            // Check if we need to sync (not synced in last 24 hours)
            if (!forceRefresh) {
                const lastSync = await query(
                    `SELECT MAX(updated_at) as last_sync
                     FROM ai_model_configs
                     WHERE updated_at > NOW() - INTERVAL '24 hours'
                     AND provider IN ('anthropic', 'openai')`
                );

                if (lastSync.rows[0]?.last_sync) {
                    logger.info('Models already synced within 24 hours');
                    return {
                        ...results,
                        message: 'Models already up to date',
                        skipped: true
                    };
                }
            }

            // Fetch models from all providers
            const [anthropicModels, openaiModels] = await Promise.all([
                this.fetchAnthropicModels(),
                this.fetchOpenAIModels()
            ]);

            const allModels = [...anthropicModels, ...openaiModels];

            // Update database
            for (const model of allModels) {
                try {
                    await query(
                        `INSERT INTO ai_model_configs (
                            model_name, provider, display_name, description,
                            max_tokens, cost_per_1k_input_tokens, cost_per_1k_output_tokens,
                            quality_score, speed_tier, capabilities, is_active
                        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true)
                        ON CONFLICT (model_name) DO UPDATE SET
                            display_name = EXCLUDED.display_name,
                            description = EXCLUDED.description,
                            cost_per_1k_input_tokens = EXCLUDED.cost_per_1k_input_tokens,
                            cost_per_1k_output_tokens = EXCLUDED.cost_per_1k_output_tokens,
                            quality_score = EXCLUDED.quality_score,
                            speed_tier = EXCLUDED.speed_tier,
                            capabilities = EXCLUDED.capabilities,
                            is_active = true,
                            updated_at = NOW()`,
                        [
                            model.modelId,
                            model.provider,
                            model.displayName,
                            model.description,
                            model.contextWindow || 4096,
                            model.costPer1kInputTokens,
                            model.costPer1kOutputTokens,
                            model.qualityScore,
                            model.speedTier,
                            JSON.stringify({
                                vision: model.supportsVision,
                                tools: model.supportsTools,
                                context_window: model.contextWindow,
                                last_verified: new Date().toISOString(),
                                recommended_for: model.recommendedFor,
                                deprecated: false
                            })
                        ]
                    );

                    results.synced.push(model.modelId);
                } catch (error) {
                    logger.error(`Failed to sync model ${model.modelId}:`, error);
                    results.failed.push(model.modelId);
                }
            }

            // Mark models not in sync as potentially deprecated (update capabilities JSONB)
            const syncedModelNames = allModels.map(m => m.modelId);
            if (syncedModelNames.length > 0) {
                await query(
                    `UPDATE ai_model_configs
                     SET capabilities = jsonb_set(
                         COALESCE(capabilities, '{}'::jsonb),
                         '{deprecated}',
                         'true'::jsonb
                     ),
                     is_active = false,
                     updated_at = NOW()
                     WHERE model_name NOT IN (${syncedModelNames.map((_, i) => `$${i + 1}`).join(',')})
                     AND provider IN ('anthropic', 'openai')`,
                    syncedModelNames
                );
            }

            // Set default model if none exists
            await this.ensureDefaultModel();

            logger.info('Model sync completed', results);
            return results;

        } catch (error) {
            logger.error('Model sync failed:', error);
            throw error;
        }
    }

    /**
     * Ensure at least one default model is set
     */
    async ensureDefaultModel() {
        try {
            const defaultCheck = await query(
                `SELECT COUNT(*) as count FROM ai_model_configs WHERE is_default = true`
            );

            if (defaultCheck.rows[0].count === 0) {
                // Set Claude 3.5 Haiku as default (fast and cheap)
                await query(
                    `UPDATE ai_model_configs
                     SET is_default = true
                     WHERE model_name = 'claude-3-5-haiku-20241022'
                     OR model_name = 'claude-3-haiku-20240307'
                     LIMIT 1`
                );
            }
        } catch (error) {
            logger.error('Failed to set default model:', error);
        }
    }

    /**
     * Get model recommendations based on use case
     */
    async getRecommendations(useCase) {
        const recommendations = {
            'simple-tool': {
                primary: 'claude-3-5-haiku-20241022',
                fallback: 'gpt-4o-mini',
                reason: 'Fast and cost-effective for simple operations'
            },
            'complex-analysis': {
                primary: 'claude-3-opus-20240229',
                fallback: 'gpt-4-turbo',
                reason: 'Highest quality for complex reasoning tasks'
            },
            'balanced': {
                primary: 'claude-sonnet-4-20250514',
                fallback: 'gpt-4o',
                reason: 'Best balance of speed, quality, and cost'
            },
            'vision': {
                primary: 'claude-sonnet-4-20250514',
                fallback: 'gpt-4o',
                reason: 'Excellent vision capabilities with good performance'
            },
            'high-volume': {
                primary: 'claude-3-5-haiku-20241022',
                fallback: 'gpt-4o-mini',
                reason: 'Lowest cost for high-volume operations'
            }
        };

        const recommendation = recommendations[useCase] || recommendations['balanced'];

        // Check if recommended models are available
        const result = await query(
            `SELECT model_name, display_name, cost_per_1k_input_tokens, cost_per_1k_output_tokens,
                    quality_score, speed_tier
             FROM ai_model_configs
             WHERE model_name IN ($1, $2) AND is_active = true`,
            [recommendation.primary, recommendation.fallback]
        );

        return {
            ...recommendation,
            models: result.rows
        };
    }

    /**
     * Check if models need updating
     */
    async checkModelFreshness() {
        try {
            const result = await query(
                `SELECT
                    COUNT(*) as total,
                    COUNT(CASE WHEN updated_at < NOW() - INTERVAL '7 days' THEN 1 END) as stale,
                    COUNT(CASE WHEN updated_at < NOW() - INTERVAL '30 days' THEN 1 END) as outdated,
                    MIN(updated_at) as oldest_sync,
                    MAX(updated_at) as newest_sync
                 FROM ai_model_configs
                 WHERE provider IN ('anthropic', 'openai')`
            );

            const stats = result.rows[0];
            const needsSync = stats.outdated > 0 || stats.total === 0;

            return {
                needsSync,
                totalModels: parseInt(stats.total),
                staleModels: parseInt(stats.stale),
                outdatedModels: parseInt(stats.outdated),
                oldestSync: stats.oldest_sync,
                newestSync: stats.newest_sync,
                message: needsSync
                    ? 'Model data is outdated and should be refreshed'
                    : 'Model data is up to date'
            };

        } catch (error) {
            logger.error('Failed to check model freshness:', error);
            return {
                needsSync: true,
                error: error.message
            };
        }
    }

    /**
     * Compare models side by side
     */
    async compareModels(modelIds) {
        try {
            const result = await query(
                `SELECT * FROM ai_model_configs
                 WHERE model_name = ANY($1) AND is_active = true`,
                [modelIds]
            );

            const models = result.rows;

            // Calculate relative metrics
            const comparison = {
                models: models.map(m => ({
                    name: m.model_name,
                    displayName: m.display_name,
                    provider: m.provider,
                    speedTier: m.speed_tier,
                    qualityScore: m.quality_score,
                    contextWindow: m.context_window,
                    inputCost: m.cost_per_1k_input_tokens,
                    outputCost: m.cost_per_1k_output_tokens,
                    totalCostPer1k: m.cost_per_1k_input_tokens + m.cost_per_1k_output_tokens,
                    capabilities: m.capabilities,
                    recommendedFor: m.recommended_for
                })),
                bestForQuality: models.reduce((best, m) =>
                    !best || m.quality_score > best.quality_score ? m : best, null
                )?.model_name,
                bestForCost: models.reduce((best, m) =>
                    !best || (m.cost_per_1k_input_tokens + m.cost_per_1k_output_tokens) <
                    (best.cost_per_1k_input_tokens + best.cost_per_1k_output_tokens) ? m : best, null
                )?.model_name,
                bestForSpeed: models.find(m => m.speed_tier === 'fast')?.model_name
            };

            return comparison;

        } catch (error) {
            logger.error('Failed to compare models:', error);
            throw error;
        }
    }
}

module.exports = new ModelSyncService();