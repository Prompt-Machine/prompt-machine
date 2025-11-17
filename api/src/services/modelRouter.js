/**
 * AI Model Router Service
 * Intelligently routes AI requests to optimal models based on cost, speed, and quality
 * Prompt Machine v1.6.0
 */

const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const Anthropic = require('@anthropic-ai/sdk');

class ModelRouter {
    constructor() {
        this.anthropic = new Anthropic({
            apiKey: process.env.ANTHROPIC_API_KEY
        });

        this.modelClients = {
            anthropic: this.anthropic
            // Future: Add OpenAI, Google, etc.
        };

        this.modelCache = null;
        this.cacheExpiry = null;
    }

    /**
     * Get all available AI models
     */
    async getAvailableModels(forceRefresh = false) {
        // Cache models for 5 minutes
        if (!forceRefresh && this.modelCache && this.cacheExpiry > Date.now()) {
            return this.modelCache;
        }

        try {
            const result = await query(
                `SELECT * FROM ai_model_configs
                 WHERE is_active = true
                 AND (capabilities->>'deprecated' IS NULL OR capabilities->>'deprecated' = 'false')
                 ORDER BY quality_score DESC`
            );

            // Check if we have models, if not try to sync
            if (result.rows.length === 0) {
                logger.warn('No models found in database, attempting sync...');
                const modelSyncService = require('./modelSyncService');
                await modelSyncService.syncModels({ forceRefresh: true });

                // Try again after sync
                const retryResult = await query(
                    `SELECT * FROM ai_model_configs
                     WHERE is_active = true
                     AND (capabilities->>'deprecated' IS NULL OR capabilities->>'deprecated' = 'false')
                     ORDER BY quality_score DESC`
                );

                if (retryResult.rows.length > 0) {
                    this.modelCache = retryResult.rows;
                    this.cacheExpiry = Date.now() + 5 * 60 * 1000;
                    return retryResult.rows;
                }
            }

            // Check if models are stale
            const freshness = await query(
                `SELECT
                    COUNT(*) as total,
                    COUNT(CASE WHEN updated_at < NOW() - INTERVAL '30 days' THEN 1 END) as outdated
                 FROM ai_model_configs WHERE is_active = true`
            );

            if (freshness.rows[0].outdated > 0) {
                // Create admin notification
                await query(
                    `INSERT INTO ai_model_notifications
                     (notification_type, message, severity)
                     VALUES ('sync_needed', 'AI models are outdated and should be synced', 'warning')
                     ON CONFLICT DO NOTHING`
                );
            }

            this.modelCache = result.rows;
            this.cacheExpiry = Date.now() + 5 * 60 * 1000; // 5 minutes

            return result.rows;
        } catch (error) {
            logger.error('Failed to get available models:', error);
            // Return dynamic fallback based on available API key
            if (process.env.ANTHROPIC_API_KEY) {
                return [
                    {
                        model_name: 'claude-3-5-haiku-20241022',
                        provider: 'anthropic',
                        display_name: 'Claude 3.5 Haiku (Fallback)',
                        speed_tier: 'fast',
                        cost_per_1k_input_tokens: 0.001,
                        cost_per_1k_output_tokens: 0.005,
                        quality_score: 8.0,
                        is_default: true
                    }
                ];
            } else if (process.env.OPENAI_API_KEY) {
                return [
                    {
                        model_name: 'gpt-4o-mini',
                        provider: 'openai',
                        display_name: 'GPT-4 Mini (Fallback)',
                        speed_tier: 'fast',
                        cost_per_1k_input_tokens: 0.00015,
                        cost_per_1k_output_tokens: 0.0006,
                        quality_score: 8.0,
                        is_default: true
                    }
                ];
            }
            // Last resort fallback
            return [
                {
                    model_name: 'claude-3-haiku-20240307',
                    provider: 'anthropic',
                    display_name: 'Claude Haiku (Fallback)',
                    speed_tier: 'fast',
                    cost_per_1k_input_tokens: 0.00025,
                    cost_per_1k_output_tokens: 0.00125,
                    quality_score: 7.5,
                    is_default: true
                }
            ];
        }
    }

    /**
     * Select optimal model based on requirements
     */
    async selectModel(options = {}) {
        const {
            speedTier = 'balanced', // 'fast', 'balanced', 'best'
            maxCostCents = null,
            requiredCapabilities = [],
            projectId = null,
            userId = null
        } = options;

        try {
            // Check if project has specific preferences
            if (projectId) {
                const prefResult = await query(
                    `SELECT preferred_model, fallback_model, auto_route, preferred_speed_tier
                    FROM tool_model_preferences WHERE project_id = $1`,
                    [projectId]
                );

                if (prefResult.rows.length > 0) {
                    const pref = prefResult.rows[0];

                    // If auto_route is false, use preferred model directly
                    if (!pref.auto_route && pref.preferred_model) {
                        const model = await this.getModelByName(pref.preferred_model);
                        if (model) return model;
                    }

                    // Use preferred speed tier if set
                    if (pref.preferred_speed_tier) {
                        return await this.selectBySpeedTier(pref.preferred_speed_tier, maxCostCents);
                    }
                }
            }

            // Default: select by speed tier
            return await this.selectBySpeedTier(speedTier, maxCostCents, requiredCapabilities);

        } catch (error) {
            logger.error('Model selection error:', error);
            // Fallback to default
            return await this.getDefaultModel();
        }
    }

    /**
     * Select model by speed tier
     */
    async selectBySpeedTier(speedTier, maxCostCents = null, requiredCapabilities = []) {
        const models = await this.getAvailableModels();

        let candidates = models.filter(m => m.speed_tier === speedTier);

        // Filter by capabilities if specified
        if (requiredCapabilities.length > 0) {
            candidates = candidates.filter(m => {
                const caps = m.capabilities || [];
                return requiredCapabilities.every(req => caps.includes(req));
            });
        }

        // Filter by cost if specified
        if (maxCostCents) {
            candidates = candidates.filter(m => {
                // Estimate cost for average request (1000 input, 500 output tokens)
                const estimatedCost = (m.cost_per_1k_input_tokens * 1) + (m.cost_per_1k_output_tokens * 0.5);
                return estimatedCost * 100 <= maxCostCents; // Convert to cents
            });
        }

        if (candidates.length === 0) {
            // No candidates match criteria, return best available in tier
            candidates = models.filter(m => m.speed_tier === speedTier);
        }

        if (candidates.length === 0) {
            // Still no match, return default
            return await this.getDefaultModel();
        }

        // Return highest quality model that matches criteria
        candidates.sort((a, b) => (b.quality_score || 0) - (a.quality_score || 0));
        return candidates[0];
    }

    /**
     * Get model by name
     */
    async getModelByName(modelName) {
        const models = await this.getAvailableModels();
        return models.find(m => m.model_name === modelName);
    }

    /**
     * Get default model
     */
    async getDefaultModel() {
        const models = await this.getAvailableModels();
        const defaultModel = models.find(m => m.is_default);
        return defaultModel || models[0]; // Return first if no default set
    }

    /**
     * Execute AI request with selected model
     */
    async execute(prompt, options = {}) {
        const startTime = Date.now();

        try {
            // Select optimal model
            const model = await this.selectModel(options);

            logger.info('Executing with model', {
                model: model.model_name,
                provider: model.provider,
                speedTier: model.speed_tier
            });

            // Execute based on provider
            let result;
            if (model.provider === 'anthropic') {
                result = await this.executeAnthropic(prompt, model, options);
            } else {
                throw new Error(`Unsupported provider: ${model.provider}`);
            }

            const executionTime = Date.now() - startTime;

            // Log usage
            await this.logModelUsage({
                userId: options.userId,
                projectId: options.projectId,
                modelName: model.model_name,
                inputTokens: result.inputTokens,
                outputTokens: result.outputTokens,
                costCents: result.costCents,
                latencyMs: executionTime,
                wasAutoRouted: !options.preferredModel
            });

            return {
                ...result,
                model: model.model_name,
                provider: model.provider,
                executionTime
            };

        } catch (error) {
            logger.error('Model execution error:', error);
            throw error;
        }
    }

    /**
     * Execute request using Anthropic
     */
    async executeAnthropic(prompt, model, options = {}) {
        try {
            const response = await this.anthropic.messages.create({
                model: model.model_name,
                max_tokens: options.maxTokens || 4096,
                temperature: options.temperature || 0.7,
                messages: [{ role: 'user', content: prompt }]
            });

            const inputTokens = response.usage.input_tokens;
            const outputTokens = response.usage.output_tokens;

            // Calculate cost
            const inputCost = (inputTokens / 1000) * model.cost_per_1k_input_tokens;
            const outputCost = (outputTokens / 1000) * model.cost_per_1k_output_tokens;
            const totalCost = inputCost + outputCost;
            const costCents = Math.round(totalCost * 100);

            return {
                content: response.content[0].text,
                inputTokens,
                outputTokens,
                totalTokens: inputTokens + outputTokens,
                costCents,
                costUSD: totalCost.toFixed(4),
                stopReason: response.stop_reason
            };

        } catch (error) {
            logger.error('Anthropic execution error:', error);
            throw error;
        }
    }

    /**
     * Log model usage for analytics
     */
    async logModelUsage(data) {
        try {
            const {
                userId,
                projectId,
                modelName,
                inputTokens,
                outputTokens,
                costCents,
                latencyMs,
                wasAutoRouted
            } = data;

            await query(
                `INSERT INTO ai_model_usage
                (user_id, project_id, model_name, input_tokens, output_tokens,
                 cost_cents, latency_ms, was_auto_routed, execution_date)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_DATE)`,
                [userId, projectId, modelName, inputTokens, outputTokens,
                 costCents, latencyMs, wasAutoRouted]
            );

        } catch (error) {
            logger.error('Failed to log model usage:', error);
            // Don't throw - logging shouldn't break the request
        }
    }

    /**
     * Get model usage statistics
     */
    async getUsageStats(userId, dateRange = 30) {
        try {
            const result = await query(
                `SELECT
                    model_name,
                    COUNT(*) as execution_count,
                    SUM(input_tokens) as total_input_tokens,
                    SUM(output_tokens) as total_output_tokens,
                    SUM(cost_cents) as total_cost_cents,
                    AVG(latency_ms)::INTEGER as avg_latency_ms,
                    SUM(CASE WHEN was_auto_routed THEN 1 ELSE 0 END) as auto_routed_count
                FROM ai_model_usage
                WHERE user_id = $1 AND execution_date >= CURRENT_DATE - $2
                GROUP BY model_name
                ORDER BY execution_count DESC`,
                [userId, dateRange]
            );

            // Calculate totals
            const totals = result.rows.reduce((acc, row) => ({
                totalExecutions: acc.totalExecutions + parseInt(row.execution_count),
                totalCostCents: acc.totalCostCents + parseInt(row.total_cost_cents),
                totalTokens: acc.totalTokens + parseInt(row.total_input_tokens) + parseInt(row.total_output_tokens)
            }), { totalExecutions: 0, totalCostCents: 0, totalTokens: 0 });

            return {
                byModel: result.rows,
                totals: {
                    ...totals,
                    totalCostUSD: (totals.totalCostCents / 100).toFixed(2),
                    avgCostPerExecution: totals.totalExecutions > 0
                        ? (totals.totalCostCents / totals.totalExecutions / 100).toFixed(4)
                        : '0.00'
                }
            };

        } catch (error) {
            logger.error('Failed to get usage stats:', error);
            throw error;
        }
    }

    /**
     * Set tool model preferences
     */
    async setToolPreferences(projectId, preferences) {
        try {
            const {
                preferredModel = null,
                fallbackModel = null,
                autoRoute = true,
                maxCostPerExecutionCents = null,
                preferredSpeedTier = 'balanced'
            } = preferences;

            await query(
                `INSERT INTO tool_model_preferences
                (project_id, preferred_model, fallback_model, auto_route,
                 max_cost_per_execution_cents, preferred_speed_tier)
                VALUES ($1, $2, $3, $4, $5, $6)
                ON CONFLICT (project_id)
                DO UPDATE SET
                    preferred_model = EXCLUDED.preferred_model,
                    fallback_model = EXCLUDED.fallback_model,
                    auto_route = EXCLUDED.auto_route,
                    max_cost_per_execution_cents = EXCLUDED.max_cost_per_execution_cents,
                    preferred_speed_tier = EXCLUDED.preferred_speed_tier,
                    updated_at = CURRENT_TIMESTAMP`,
                [projectId, preferredModel, fallbackModel, autoRoute,
                 maxCostPerExecutionCents, preferredSpeedTier]
            );

            logger.info('Tool model preferences updated', { projectId, preferences });
            return { success: true };

        } catch (error) {
            logger.error('Failed to set tool preferences:', error);
            throw error;
        }
    }

    /**
     * Estimate cost for a request
     */
    async estimateCost(promptLength, expectedOutputLength, modelName = null) {
        try {
            const model = modelName
                ? await this.getModelByName(modelName)
                : await this.getDefaultModel();

            // Rough token estimation (4 characters ≈ 1 token)
            const estimatedInputTokens = Math.ceil(promptLength / 4);
            const estimatedOutputTokens = Math.ceil(expectedOutputLength / 4);

            const inputCost = (estimatedInputTokens / 1000) * model.cost_per_1k_input_tokens;
            const outputCost = (estimatedOutputTokens / 1000) * model.cost_per_1k_output_tokens;
            const totalCost = inputCost + outputCost;

            return {
                model: model.model_name,
                estimatedInputTokens,
                estimatedOutputTokens,
                estimatedCostCents: Math.round(totalCost * 100),
                estimatedCostUSD: totalCost.toFixed(4)
            };

        } catch (error) {
            logger.error('Cost estimation error:', error);
            throw error;
        }
    }

    /**
     * Get cost savings report comparing actual vs. if all used most expensive model
     */
    async getSavingsReport(userId, dateRange = {}) {
        try {
            const { startDate, endDate } = dateRange;
            let dateFilter = '';
            const params = [userId];

            if (startDate) {
                dateFilter += ' AND created_at >= $2';
                params.push(startDate);
            }

            if (endDate) {
                const paramIndex = params.length + 1;
                dateFilter += ` AND created_at <= $${paramIndex}`;
                params.push(endDate);
            }

            // Get actual usage costs
            const usageResult = await query(
                `SELECT
                    model_name,
                    COUNT(*) as request_count,
                    SUM(input_tokens) as total_input_tokens,
                    SUM(output_tokens) as total_output_tokens,
                    SUM(cost_usd) as total_cost_usd
                 FROM ai_model_usage
                 WHERE user_id = $1 ${dateFilter}
                 GROUP BY model_name
                 ORDER BY total_cost_usd DESC`,
                params
            );

            const actualCost = usageResult.rows.reduce((sum, row) => sum + parseFloat(row.total_cost_usd || 0), 0);
            const totalRequests = usageResult.rows.reduce((sum, row) => sum + parseInt(row.request_count || 0), 0);

            // Calculate what it would have cost with most expensive model (Opus)
            const opusModel = await this.getModelByName('claude-opus-20240229');
            if (!opusModel) {
                return {
                    actualCost,
                    projectedCostWithOpus: actualCost,
                    savings: 0,
                    savingsPercent: 0
                };
            }

            const totalInputTokens = usageResult.rows.reduce((sum, row) => sum + parseInt(row.total_input_tokens || 0), 0);
            const totalOutputTokens = usageResult.rows.reduce((sum, row) => sum + parseInt(row.total_output_tokens || 0), 0);

            const projectedInputCost = (totalInputTokens / 1000) * opusModel.cost_per_1k_input_tokens;
            const projectedOutputCost = (totalOutputTokens / 1000) * opusModel.cost_per_1k_output_tokens;
            const projectedCostWithOpus = projectedInputCost + projectedOutputCost;

            const savings = projectedCostWithOpus - actualCost;
            const savingsPercent = projectedCostWithOpus > 0 ? (savings / projectedCostWithOpus) * 100 : 0;

            return {
                actualCostUSD: actualCost.toFixed(4),
                projectedCostWithOpusUSD: projectedCostWithOpus.toFixed(4),
                savingsUSD: savings.toFixed(4),
                savingsPercent: savingsPercent.toFixed(2),
                totalRequests,
                totalInputTokens,
                totalOutputTokens,
                breakdown: usageResult.rows.map(row => ({
                    model: row.model_name,
                    requests: parseInt(row.request_count),
                    inputTokens: parseInt(row.total_input_tokens),
                    outputTokens: parseInt(row.total_output_tokens),
                    costUSD: parseFloat(row.total_cost_usd).toFixed(4)
                }))
            };

        } catch (error) {
            logger.error('Error generating savings report:', error);
            throw error;
        }
    }
}

module.exports = new ModelRouter();
