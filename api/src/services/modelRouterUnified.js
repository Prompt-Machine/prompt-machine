/**
 * Unified AI Model Router Service
 * Integrates with the new unified AI settings database
 * Prompt Machine v5.0.0
 */

const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const crypto = require('crypto');
const Anthropic = require('@anthropic-ai/sdk');
const OpenAI = require('openai');

class UnifiedModelRouter {
    constructor() {
        this.providers = {};
        this.models = {};
        this.globalSettings = {};
        this.moduleSettings = {};
        this.initialized = false;
        this.lastInitTime = 0;
        this.CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

        // Encryption key for API keys
        this.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || crypto.scryptSync(
            process.env.JWT_SECRET || 'default-secret',
            'salt',
            32
        );
    }

    /**
     * Initialize or refresh providers and settings from database
     */
    async initialize(force = false) {
        const now = Date.now();

        // Skip if recently initialized unless forced
        if (!force && this.initialized && (now - this.lastInitTime) < this.CACHE_DURATION) {
            return true;
        }

        try {
            // Load providers with decrypted API keys
            await this.loadProviders();

            // Load available models
            await this.loadModels();

            // Load global settings
            await this.loadGlobalSettings();

            // Load module-specific settings
            await this.loadModuleSettings();

            // Initialize provider clients
            await this.initializeClients();

            this.initialized = true;
            this.lastInitTime = now;

            logger.info('UnifiedModelRouter initialized successfully');
            return true;

        } catch (error) {
            logger.error('Failed to initialize UnifiedModelRouter:', error);

            // Fall back to .env if database fails
            await this.fallbackToEnv();
            return false;
        }
    }

    /**
     * Load providers from database
     */
    async loadProviders() {
        const result = await query(`
            SELECT
                id, provider_name, display_name, api_key_encrypted,
                api_key_iv, api_key_tag, base_url, is_enabled,
                is_primary, priority_order, rate_limit_requests,
                rate_limit_tokens, settings, verification_status
            FROM ai_providers
            WHERE is_enabled = true
            ORDER BY priority_order, provider_name
        `);

        this.providers = {};
        for (const provider of result.rows) {
            // Decrypt API key
            const apiKey = this.decryptApiKey(
                provider.api_key_encrypted,
                provider.api_key_iv,
                provider.api_key_tag
            );

            this.providers[provider.provider_name] = {
                ...provider,
                apiKey // Store decrypted key in memory only
            };
        }
    }

    /**
     * Load available models from database
     */
    async loadModels() {
        const result = await query(`
            SELECT
                m.*,
                p.provider_name,
                p.is_enabled as provider_enabled
            FROM ai_models m
            JOIN ai_providers p ON m.provider_id = p.id
            WHERE m.is_available = true
                AND m.is_deprecated = false
                AND p.is_enabled = true
            ORDER BY p.priority_order, m.model_tier, m.quality_score DESC
        `);

        this.models = {};
        for (const model of result.rows) {
            if (!this.models[model.provider_name]) {
                this.models[model.provider_name] = [];
            }
            this.models[model.provider_name].push(model);
        }
    }

    /**
     * Load global settings from database
     */
    async loadGlobalSettings() {
        const result = await query(`
            SELECT setting_key, setting_value, setting_type
            FROM ai_global_settings
        `);

        this.globalSettings = {};
        for (const setting of result.rows) {
            // Parse value based on type
            let value = setting.setting_value;
            if (setting.setting_type === 'boolean') {
                value = value === 'true';
            } else if (setting.setting_type === 'number') {
                value = parseFloat(value);
            } else if (setting.setting_type === 'json') {
                try {
                    value = JSON.parse(value);
                } catch (e) {
                    // Keep as string if parse fails
                }
            }
            this.globalSettings[setting.setting_key] = value;
        }
    }

    /**
     * Load module-specific settings from database
     */
    async loadModuleSettings() {
        const result = await query(`
            SELECT
                ms.*,
                p.provider_name
            FROM ai_module_settings ms
            LEFT JOIN ai_providers p ON ms.preferred_provider_id = p.id
            WHERE ms.is_enabled = true
        `);

        this.moduleSettings = {};
        for (const setting of result.rows) {
            this.moduleSettings[setting.module_name] = setting;
        }
    }

    /**
     * Initialize AI provider clients
     */
    async initializeClients() {
        this.clients = {};

        // Initialize Anthropic client
        if (this.providers.anthropic && this.providers.anthropic.apiKey) {
            this.clients.anthropic = new Anthropic({
                apiKey: this.providers.anthropic.apiKey
            });
        }

        // Initialize OpenAI client
        if (this.providers.openai && this.providers.openai.apiKey) {
            this.clients.openai = new OpenAI({
                apiKey: this.providers.openai.apiKey
            });
        }

        // Future: Add Google, Azure, etc.
    }

    /**
     * Fallback to .env configuration if database unavailable
     */
    async fallbackToEnv() {
        logger.warn('Falling back to .env configuration');

        // Set up Anthropic from .env
        if (process.env.ANTHROPIC_API_KEY) {
            this.providers.anthropic = {
                provider_name: 'anthropic',
                apiKey: process.env.ANTHROPIC_API_KEY,
                is_enabled: true,
                is_primary: true,
                priority_order: 1
            };

            this.clients.anthropic = new Anthropic({
                apiKey: process.env.ANTHROPIC_API_KEY
            });
        }

        // Set up OpenAI from .env
        if (process.env.OPENAI_API_KEY) {
            this.providers.openai = {
                provider_name: 'openai',
                apiKey: process.env.OPENAI_API_KEY,
                is_enabled: true,
                is_primary: false,
                priority_order: 2
            };

            this.clients.openai = new OpenAI({
                apiKey: process.env.OPENAI_API_KEY
            });
        }

        this.initialized = true;
    }

    /**
     * Decrypt API key
     */
    decryptApiKey(encrypted, iv, tag) {
        if (!encrypted || !iv || !tag) return null;

        try {
            const decipher = crypto.createDecipheriv(
                'aes-256-gcm',
                this.ENCRYPTION_KEY,
                Buffer.from(iv, 'hex')
            );

            decipher.setAuthTag(Buffer.from(tag, 'hex'));

            let decrypted = decipher.update(encrypted, 'hex', 'utf8');
            decrypted += decipher.final('utf8');

            return decrypted;
        } catch (error) {
            logger.error('Failed to decrypt API key:', error);
            return null;
        }
    }

    /**
     * Select optimal model based on module and requirements
     */
    async selectModel(moduleName = null, options = {}) {
        await this.initialize();

        const {
            speedTier,
            optimizeFor,
            capabilities = [],
            maxCost = null,
            userId = null
        } = options;

        // Check module-specific settings first
        if (moduleName && this.moduleSettings[moduleName]) {
            const moduleConfig = this.moduleSettings[moduleName];

            if (!moduleConfig.use_global_settings) {
                // Module has custom settings
                if (moduleConfig.preferred_model) {
                    // Direct model specified
                    const model = await this.getModelByName(moduleConfig.preferred_model);
                    if (model) {
                        return {
                            provider: moduleConfig.provider_name || model.provider_name,
                            model: moduleConfig.preferred_model,
                            tier: moduleConfig.preferred_tier,
                            reason: `Module-specific configuration for ${moduleName}`
                        };
                    }
                }

                // Use module's optimization preferences
                return await this.selectByOptimization(
                    moduleConfig.optimize_for || 'balanced',
                    moduleConfig.preferred_tier || 'balanced',
                    capabilities,
                    maxCost
                );
            }
        }

        // Use global settings or provided options
        const targetOptimization = optimizeFor || this.globalSettings.default_model_tier || 'balanced';
        const targetTier = speedTier || this.globalSettings.default_model_tier || 'balanced';

        return await this.selectByOptimization(
            targetOptimization,
            targetTier,
            capabilities,
            maxCost
        );
    }

    /**
     * Select model by optimization strategy
     */
    async selectByOptimization(optimizeFor, tier, capabilities = [], maxCost = null) {
        let candidates = [];

        // Collect all available models
        for (const provider of Object.values(this.providers)) {
            if (!provider.is_enabled) continue;

            const providerModels = this.models[provider.provider_name] || [];
            candidates.push(...providerModels);
        }

        // Filter by tier
        if (tier) {
            candidates = candidates.filter(m => m.model_tier === tier);
        }

        // Filter by capabilities
        if (capabilities.length > 0) {
            candidates = candidates.filter(m => {
                if (capabilities.includes('vision') && !m.supports_vision) return false;
                if (capabilities.includes('function_calling') && !m.supports_function_calling) return false;
                if (capabilities.includes('streaming') && !m.supports_streaming) return false;
                return true;
            });
        }

        // Filter by cost if specified
        if (maxCost) {
            candidates = candidates.filter(m => {
                const avgCost = (m.cost_per_1k_input + m.cost_per_1k_output) / 2;
                return avgCost <= maxCost;
            });
        }

        if (candidates.length === 0) {
            // No candidates match, return default
            return await this.getDefaultModel();
        }

        // Sort based on optimization strategy
        switch (optimizeFor) {
            case 'speed':
                candidates.sort((a, b) => (a.avg_latency_ms || 999999) - (b.avg_latency_ms || 999999));
                break;

            case 'cost':
                candidates.sort((a, b) => {
                    const costA = (a.cost_per_1k_input + a.cost_per_1k_output) / 2;
                    const costB = (b.cost_per_1k_input + b.cost_per_1k_output) / 2;
                    return costA - costB;
                });
                break;

            case 'quality':
                candidates.sort((a, b) => (b.quality_score || 0) - (a.quality_score || 0));
                break;

            case 'balanced':
            default:
                // Score based on balanced metrics
                candidates.sort((a, b) => {
                    const scoreA = this.calculateBalancedScore(a);
                    const scoreB = this.calculateBalancedScore(b);
                    return scoreB - scoreA;
                });
                break;
        }

        const selected = candidates[0];
        return {
            provider: selected.provider_name,
            model: selected.model_name,
            tier: selected.model_tier,
            reason: `Optimized for ${optimizeFor}`
        };
    }

    /**
     * Calculate balanced score for a model
     */
    calculateBalancedScore(model) {
        const qualityWeight = 0.4;
        const costWeight = 0.3;
        const speedWeight = 0.3;

        const qualityScore = (model.quality_score || 5) / 10;
        const costScore = 1 - Math.min((model.cost_per_1k_input + model.cost_per_1k_output) / 0.1, 1);
        const speedScore = 1 - Math.min((model.avg_latency_ms || 1000) / 5000, 1);

        return (qualityScore * qualityWeight) +
               (costScore * costWeight) +
               (speedScore * speedWeight);
    }

    /**
     * Get model by name
     */
    async getModelByName(modelName) {
        for (const providerModels of Object.values(this.models)) {
            const model = providerModels.find(m => m.model_name === modelName);
            if (model) return model;
        }
        return null;
    }

    /**
     * Get default model
     */
    async getDefaultModel() {
        // Try primary provider first
        const primaryProvider = Object.values(this.providers).find(p => p.is_primary);
        if (primaryProvider) {
            const models = this.models[primaryProvider.provider_name];
            if (models && models.length > 0) {
                return {
                    provider: primaryProvider.provider_name,
                    model: models[0].model_name,
                    tier: models[0].model_tier,
                    reason: 'Primary provider default'
                };
            }
        }

        // Fallback to any available model
        for (const [provider, models] of Object.entries(this.models)) {
            if (models.length > 0) {
                return {
                    provider,
                    model: models[0].model_name,
                    tier: models[0].model_tier,
                    reason: 'Fallback default'
                };
            }
        }

        // Ultimate fallback
        return {
            provider: 'anthropic',
            model: 'claude-3-haiku-20240307',
            tier: 'fast',
            reason: 'System default'
        };
    }

    /**
     * Execute AI request with selected model
     */
    async execute(prompt, moduleName = null, options = {}) {
        await this.initialize();

        const { userId, maxTokens = 4000, temperature = 0.7 } = options;

        // Select optimal model
        const selection = await this.selectModel(moduleName, options);

        // Track request start
        const startTime = Date.now();

        try {
            let response;
            let tokensUsed = { input: 0, output: 0 };

            // Execute based on provider
            if (selection.provider === 'anthropic' && this.clients.anthropic) {
                response = await this.executeAnthropic(
                    prompt,
                    selection.model,
                    maxTokens,
                    temperature
                );
                tokensUsed = response.usage || {};

            } else if (selection.provider === 'openai' && this.clients.openai) {
                response = await this.executeOpenAI(
                    prompt,
                    selection.model,
                    maxTokens,
                    temperature
                );
                tokensUsed = response.usage || {};

            } else {
                throw new Error(`Provider ${selection.provider} not available`);
            }

            // Track usage
            const latency = Date.now() - startTime;
            await this.trackUsage({
                userId,
                moduleName,
                provider: selection.provider,
                model: selection.model,
                tokensInput: tokensUsed.input || tokensUsed.input_tokens || 0,
                tokensOutput: tokensUsed.output || tokensUsed.output_tokens || 0,
                latency,
                success: true
            });

            return {
                success: true,
                response: response.content || response.choices?.[0]?.message?.content,
                model: selection.model,
                provider: selection.provider,
                usage: tokensUsed,
                latency
            };

        } catch (error) {
            logger.error('Model execution failed:', error);

            // Track failure
            await this.trackUsage({
                userId,
                moduleName,
                provider: selection.provider,
                model: selection.model,
                tokensInput: 0,
                tokensOutput: 0,
                latency: Date.now() - startTime,
                success: false,
                error: error.message
            });

            // Try fallback if enabled
            if (this.globalSettings.fallback_enabled) {
                return await this.executeFallback(prompt, selection, options);
            }

            throw error;
        }
    }

    /**
     * Execute with Anthropic
     */
    async executeAnthropic(prompt, model, maxTokens, temperature) {
        const response = await this.clients.anthropic.messages.create({
            model,
            messages: [{ role: 'user', content: prompt }],
            max_tokens: maxTokens,
            temperature
        });

        return {
            content: response.content[0].text,
            usage: {
                input_tokens: response.usage.input_tokens,
                output_tokens: response.usage.output_tokens
            }
        };
    }

    /**
     * Execute with OpenAI
     */
    async executeOpenAI(prompt, model, maxTokens, temperature) {
        const response = await this.clients.openai.chat.completions.create({
            model,
            messages: [{ role: 'user', content: prompt }],
            max_tokens: maxTokens,
            temperature
        });

        return {
            content: response.choices[0].message.content,
            usage: response.usage
        };
    }

    /**
     * Execute with fallback provider
     */
    async executeFallback(prompt, failedSelection, options) {
        // TODO: Implement intelligent fallback
        logger.warn(`Fallback from ${failedSelection.provider} not yet implemented`);
        throw new Error('All providers failed');
    }

    /**
     * Track usage for analytics
     */
    async trackUsage(data) {
        try {
            const {
                userId,
                moduleName,
                provider,
                model,
                tokensInput,
                tokensOutput,
                latency,
                success,
                error
            } = data;

            // Get provider and model details for cost calculation
            const providerData = this.providers[provider];
            const modelData = await this.getModelByName(model);

            let costInput = 0;
            let costOutput = 0;

            if (modelData) {
                costInput = (tokensInput / 1000) * (modelData.cost_per_1k_input || 0);
                costOutput = (tokensOutput / 1000) * (modelData.cost_per_1k_output || 0);
            }

            // Insert usage record
            await query(`
                INSERT INTO ai_usage_tracking (
                    user_id, module_name, provider_id, model_name,
                    request_id, request_type, tokens_input, tokens_output,
                    tokens_total, cost_input, cost_output, cost_total,
                    latency_ms, was_cached, was_successful, error_message,
                    created_at
                ) VALUES (
                    $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
                    $13, $14, $15, $16, NOW()
                )
            `, [
                userId,
                moduleName,
                providerData?.id || null,
                model,
                crypto.randomUUID(),
                'completion',
                tokensInput,
                tokensOutput,
                tokensInput + tokensOutput,
                costInput,
                costOutput,
                costInput + costOutput,
                latency,
                false, // TODO: Implement caching
                success,
                error
            ]);

            // Update module usage stats
            if (moduleName) {
                await query(`
                    UPDATE ai_module_settings
                    SET
                        last_used = NOW(),
                        usage_count = usage_count + 1,
                        total_tokens_used = total_tokens_used + $1,
                        total_cost = total_cost + $2
                    WHERE module_name = $3
                `, [tokensInput + tokensOutput, costInput + costOutput, moduleName]);
            }

        } catch (error) {
            logger.error('Failed to track usage:', error);
            // Don't throw - tracking failure shouldn't break execution
        }
    }
}

// Export singleton instance
module.exports = new UnifiedModelRouter();