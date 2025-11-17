// Speed Optimizer Service
// Intelligently selects optimal AI model based on task complexity
// to balance speed, cost, and quality

const { logger } = require('../utils/logger');

class SpeedOptimizer {
    constructor() {
        // Fallback model (guaranteed to work)
        this.fallbackModel = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5-20250929';

        // Track which models have failed (to avoid retrying)
        this.failedModels = new Set();

        // Check if optimizer is enabled
        this.optimizerEnabled = process.env.AI_OPTIMIZER_ENABLED !== 'false';

        // Model tier definitions with characteristics
        this.modelTiers = {
            fast: {
                model: 'claude-3-5-haiku-20241022',
                name: 'Haiku 3.5',
                speed: 'fastest',
                costMultiplier: 0.15,
                maxComplexity: 500,
                description: 'Fastest model for simple, straightforward tasks',
                provider: 'anthropic'
            },
            balanced: {
                model: 'claude-3-5-sonnet-20240620',
                name: 'Sonnet 3.5',
                speed: 'fast',
                costMultiplier: 0.20,
                maxComplexity: 2000,
                description: 'Balanced speed and capability for most tasks',
                provider: 'anthropic'
            },
            premium: {
                model: this.fallbackModel,
                name: 'Sonnet 4.5',
                speed: 'standard',
                costMultiplier: 1.0,
                maxComplexity: Infinity,
                description: 'Most capable model for complex reasoning tasks',
                provider: 'anthropic'
            }
        };

        // OpenAI models (for when ACTIVE_AI_PROVIDER=openai)
        this.openAIModels = {
            fast: {
                model: 'gpt-4o-mini-2024-07-18',
                name: 'GPT-4o Mini',
                speed: 'fastest',
                costMultiplier: 0.05,  // 95% cheaper
                maxComplexity: 500,
                description: 'Fastest, most cost-effective model',
                provider: 'openai'
            },
            balanced: {
                model: 'gpt-4o',
                name: 'GPT-4o',
                speed: 'fast',
                costMultiplier: 0.30,
                maxComplexity: 2000,
                description: 'Balanced performance and capability',
                provider: 'openai'
            },
            premium: {
                model: 'gpt-4o',
                name: 'GPT-4o',
                speed: 'standard',
                costMultiplier: 0.30,
                maxComplexity: Infinity,
                description: 'Most capable GPT model',
                provider: 'openai'
            }
        };
    }

    /**
     * Get fallback model (guaranteed to work)
     * @returns {string} Fallback model identifier
     */
    getFallbackModel() {
        return this.fallbackModel;
    }

    /**
     * Mark a model as failed to avoid retrying
     * @param {string} model - Model identifier that failed
     */
    markModelFailed(model) {
        this.failedModels.add(model);
        logger.warn(`Model marked as unavailable: ${model}`);
    }

    /**
     * Check if a model has previously failed
     * @param {string} model - Model identifier to check
     * @returns {boolean} True if model has failed before
     */
    hasModelFailed(model) {
        return this.failedModels.has(model);
    }

    /**
     * Select optimal model based on tool and input complexity
     * @param {Object} tool - Tool configuration
     * @param {Object} inputs - User inputs
     * @param {Object} options - Additional options
     * @returns {string} Selected model identifier
     */
    selectModel(tool, inputs, options = {}) {
        // Check if optimizer is disabled globally
        if (!this.optimizerEnabled && !options.forceModel) {
            logger.info('AI Optimizer disabled, using fallback model');
            return this.fallbackModel;
        }

        // Check for tool-specific override
        if (tool.settings?.ai_optimization?.override_global) {
            if (tool.settings.ai_optimization.force_model) {
                logger.info(`Using tool-specific model: ${tool.settings.ai_optimization.force_model}`);
                return tool.settings.ai_optimization.force_model;
            }
            if (tool.settings.ai_optimization.enabled === false) {
                logger.info('Tool has optimization disabled, using fallback');
                return this.fallbackModel;
            }
        }

        // Allow manual override
        if (options.forceModel) {
            logger.debug(`Model override: ${options.forceModel}`);
            return options.forceModel;
        }

        // Calculate complexity score
        const complexity = this.calculateComplexity(tool, inputs);

        // Check tool-specific requirements
        const requiresReasoning = tool.settings?.requiresReasoning || false;
        const requiresPremium = tool.settings?.premiumModel || false;

        // Select appropriate model tier based on provider
        const provider = process.env.ACTIVE_AI_PROVIDER || 'anthropic';
        const tiers = provider === 'openai' ? this.openAIModels : this.modelTiers;

        // Select model tier based on complexity
        let selectedTier;

        if (requiresPremium) {
            selectedTier = tiers.premium;
        } else if (requiresReasoning || complexity > tiers.balanced.maxComplexity) {
            selectedTier = tiers.premium;
        } else if (complexity <= tiers.fast.maxComplexity) {
            selectedTier = tiers.fast;
        } else {
            selectedTier = tiers.balanced;
        }

        // Check if selected model has previously failed
        if (this.hasModelFailed(selectedTier.model)) {
            logger.warn(`Selected model ${selectedTier.model} has failed before, using fallback`);
            return this.fallbackModel;
        }

        logger.info(`Model selection: ${selectedTier.name} (provider: ${provider}, complexity: ${complexity}, reasoning: ${requiresReasoning})`);

        return selectedTier.model;
    }

    /**
     * Calculate task complexity score
     * @param {Object} tool - Tool configuration
     * @param {Object} inputs - User inputs
     * @returns {number} Complexity score
     */
    calculateComplexity(tool, inputs) {
        let complexity = 0;

        // Prompt template length
        const promptLength = (tool.prompt_template || '').length +
                            (tool.prompt_system || '').length;
        complexity += promptLength;

        // Input complexity
        const inputLength = JSON.stringify(inputs).length;
        complexity += inputLength * 2; // Weight inputs more heavily

        // Number of fields (more fields = more complex)
        const fieldCount = tool.fields ? tool.fields.length : 0;
        complexity += fieldCount * 50;

        // Check for complex field types
        if (tool.fields) {
            for (const field of tool.fields) {
                if (field.field_type === 'textarea') {
                    complexity += 100; // Long-form text requires more processing
                }
                if (field.is_premium) {
                    complexity += 150; // Premium fields often indicate complexity
                }
            }
        }

        // Category-based complexity
        const complexCategories = ['analysis', 'research', 'strategy', 'evaluation'];
        if (complexCategories.includes(tool.category?.toLowerCase())) {
            complexity += 300;
        }

        return complexity;
    }

    /**
     * Optimize execution strategy for a tool
     * @param {Object} tool - Tool configuration
     * @param {Object} inputs - User inputs
     * @param {Object} userPreferences - User preferences
     * @returns {Object} Optimization strategy
     */
    optimizeExecution(tool, inputs, userPreferences = {}) {
        const model = this.selectModel(tool, inputs, userPreferences);
        const complexity = this.calculateComplexity(tool, inputs);

        // Determine if caching should be used
        const shouldCache = this.shouldCache(tool, inputs);

        // Determine if streaming should be enabled
        const enableStreaming = userPreferences.streaming !== false;

        // Optimize token limits
        const maxTokens = this.optimizeTokenLimit(tool, inputs);

        // Optimize temperature
        const temperature = this.optimizeTemperature(tool);

        const strategy = {
            model,
            complexity,
            caching: shouldCache,
            streaming: enableStreaming,
            maxTokens,
            temperature,
            tier: this.getTierForModel(model),
            estimatedCost: this.estimateCost(complexity, model),
            estimatedSpeed: this.estimateSpeed(model, complexity)
        };

        logger.debug('Execution strategy:', strategy);

        return strategy;
    }

    /**
     * Determine if response should be cached
     * @param {Object} tool - Tool configuration
     * @param {Object} inputs - User inputs
     * @returns {boolean} Whether to cache
     */
    shouldCache(tool, inputs) {
        // Don't cache if tool explicitly disables it
        if (tool.settings?.disableCache === true) {
            return false;
        }

        // Don't cache if inputs contain real-time data indicators
        const inputStr = JSON.stringify(inputs).toLowerCase();
        const realtimeIndicators = ['current', 'now', 'today', 'latest', 'real-time'];
        if (realtimeIndicators.some(indicator => inputStr.includes(indicator))) {
            return false;
        }

        // Cache everything else
        return true;
    }

    /**
     * Optimize token limit based on task
     * @param {Object} tool - Tool configuration
     * @param {Object} inputs - User inputs
     * @returns {number} Optimal token limit
     */
    optimizeTokenLimit(tool, inputs) {
        // Use tool setting if provided
        if (tool.settings?.max_tokens) {
            return tool.settings.max_tokens;
        }

        // Estimate based on input length
        const inputLength = JSON.stringify(inputs).length;

        if (inputLength < 500) {
            return 1000; // Short response for short input
        } else if (inputLength < 2000) {
            return 2000; // Medium response
        } else {
            return 4000; // Long response for complex input
        }
    }

    /**
     * Optimize temperature for task type
     * @param {Object} tool - Tool configuration
     * @returns {number} Optimal temperature
     */
    optimizeTemperature(tool) {
        // Use tool setting if provided
        if (tool.settings?.temperature !== undefined) {
            return tool.settings.temperature;
        }

        // Lower temperature for analytical/factual tasks
        const analyticalCategories = ['analysis', 'data', 'calculation', 'research'];
        if (analyticalCategories.includes(tool.category?.toLowerCase())) {
            return 0.3;
        }

        // Higher temperature for creative tasks
        const creativeCategories = ['creative', 'writing', 'brainstorming', 'ideation'];
        if (creativeCategories.includes(tool.category?.toLowerCase())) {
            return 0.9;
        }

        // Default balanced temperature
        return 0.7;
    }

    /**
     * Get tier name for a model
     * @param {string} model - Model identifier
     * @returns {string} Tier name
     */
    getTierForModel(model) {
        for (const [tier, config] of Object.entries(this.modelTiers)) {
            if (config.model === model) {
                return tier;
            }
        }
        return 'unknown';
    }

    /**
     * Estimate cost for execution
     * @param {number} complexity - Complexity score
     * @param {string} model - Model identifier
     * @returns {number} Estimated cost in USD
     */
    estimateCost(complexity, model) {
        // Rough token estimation (complexity / 4 = approximate tokens)
        const estimatedTokens = complexity / 4;

        // Get model cost multiplier
        const tier = this.getTierForModel(model);
        const multiplier = this.modelTiers[tier]?.costMultiplier || 1.0;

        // Base cost for Sonnet 4.5 (per 1k tokens)
        const baseCostPer1k = 0.003; // $3 per 1M tokens

        // Calculate cost
        const cost = (estimatedTokens / 1000) * baseCostPer1k * multiplier;

        return cost;
    }

    /**
     * Estimate response speed
     * @param {string} model - Model identifier
     * @param {number} complexity - Complexity score
     * @returns {string} Speed estimate
     */
    estimateSpeed(model, complexity) {
        const tier = this.getTierForModel(model);
        const tierConfig = this.modelTiers[tier];

        if (!tierConfig) return 'unknown';

        // Base speed on tier
        let speed = tierConfig.speed;

        // Adjust for complexity
        if (complexity > 2000) {
            // High complexity tasks take longer
            if (speed === 'fastest') speed = 'fast';
            else if (speed === 'fast') speed = 'standard';
            else if (speed === 'standard') speed = 'slow';
        }

        return speed;
    }
}

// Export singleton instance
module.exports = new SpeedOptimizer();
