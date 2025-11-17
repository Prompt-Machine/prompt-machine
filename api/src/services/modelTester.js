// Model Tester Service
// Tests AI models for speed, cost, quality, and availability
// Provides data-driven recommendations for model selection

const Anthropic = require('@anthropic-ai/sdk');
const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const speedOptimizer = require('./speedOptimizer');

// Initialize AI clients
const anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || ''
});

class ModelTester {
    constructor() {
        // Known models by provider
        this.knownModels = {
            anthropic: [
                { name: 'claude-sonnet-4-5-20250929', tier: 'premium', cost: { input: 0.003, output: 0.015 } },
                { name: 'claude-3-5-sonnet-20240620', tier: 'balanced', cost: { input: 0.003, output: 0.015 } },
                { name: 'claude-3-5-haiku-20241022', tier: 'fast', cost: { input: 0.0008, output: 0.004 } },
                { name: 'claude-3-opus-20240229', tier: 'premium', cost: { input: 0.015, output: 0.075 } },
                { name: 'claude-3-sonnet-20240229', tier: 'balanced', cost: { input: 0.003, output: 0.015 } },
                { name: 'claude-3-haiku-20240307', tier: 'fast', cost: { input: 0.00025, output: 0.00125 } }
            ],
            openai: [
                { name: 'gpt-4o', tier: 'premium', cost: { input: 0.0025, output: 0.01 } },
                { name: 'gpt-4o-mini-2024-07-18', tier: 'fast', cost: { input: 0.00015, output: 0.0006 } },
                { name: 'gpt-4o-mini', tier: 'fast', cost: { input: 0.00015, output: 0.0006 } },
                { name: 'gpt-4-turbo', tier: 'balanced', cost: { input: 0.01, output: 0.03 } }
            ]
        };
    }

    /**
     * Check if a specific model is available
     * @param {string} modelName - Model identifier
     * @param {string} provider - Provider name (anthropic/openai)
     * @returns {Promise<Object>} Availability result
     */
    async checkModelAvailability(modelName, provider = 'anthropic') {
        try {
            logger.info(`Testing availability of ${modelName} (${provider})`);

            const testPrompt = "Say 'test' only.";
            let isAvailable = false;
            let error = null;

            if (provider === 'anthropic') {
                try {
                    const response = await anthropic.messages.create({
                        model: modelName,
                        max_tokens: 10,
                        messages: [{ role: 'user', content: testPrompt }]
                    });
                    isAvailable = true;
                } catch (err) {
                    error = {
                        type: err.error?.type || 'unknown',
                        message: err.message,
                        status: err.status
                    };
                }
            } else if (provider === 'openai') {
                // OpenAI testing would go here
                // For now, mark as unavailable if not configured
                isAvailable = !!process.env.OPENAI_API_KEY;
                if (!isAvailable) {
                    error = { type: 'not_configured', message: 'OpenAI API key not set' };
                }
            }

            // Try to save to database (will fail gracefully if table doesn't exist)
            try {
                await query(`
                    INSERT INTO model_availability (
                        model_name, provider, is_available, error_message, error_type,
                        last_checked, last_success, last_failure,
                        fail_count, success_count
                    ) VALUES ($1, $2, $3, $4, $5, NOW(),
                        CASE WHEN $3 THEN NOW() ELSE NULL END,
                        CASE WHEN NOT $3 THEN NOW() ELSE NULL END,
                        CASE WHEN NOT $3 THEN 1 ELSE 0 END,
                        CASE WHEN $3 THEN 1 ELSE 0 END
                    )
                    ON CONFLICT (model_name) DO UPDATE SET
                        is_available = $3,
                        error_message = $4,
                        error_type = $5,
                        last_checked = NOW(),
                        last_success = CASE WHEN $3 THEN NOW() ELSE model_availability.last_success END,
                        last_failure = CASE WHEN NOT $3 THEN NOW() ELSE model_availability.last_failure END,
                        fail_count = CASE WHEN NOT $3 THEN model_availability.fail_count + 1 ELSE model_availability.fail_count END,
                        success_count = CASE WHEN $3 THEN model_availability.success_count + 1 ELSE model_availability.success_count END,
                        updated_at = NOW()
                `, [modelName, provider, isAvailable, error?.message, error?.type]);
            } catch (dbErr) {
                logger.debug('Could not save to model_availability table (may not exist yet)');
            }

            return {
                model: modelName,
                provider,
                isAvailable,
                error,
                testedAt: new Date()
            };

        } catch (error) {
            logger.error(`Model availability check failed for ${modelName}:`, error);
            return {
                model: modelName,
                provider,
                isAvailable: false,
                error: { type: 'test_failed', message: error.message }
            };
        }
    }

    /**
     * Test model speed (response time)
     * @param {Object} tool - Tool configuration
     * @param {string} modelName - Model to test
     * @param {string} provider - Provider name
     * @param {Object} inputs - Test inputs
     * @param {number} iterations - Number of test runs
     * @returns {Promise<Object>} Speed test results
     */
    async testSpeed(tool, modelName, provider, inputs, iterations = 3) {
        try {
            logger.info(`Running speed test for ${modelName} (${iterations} iterations)`);

            const times = [];
            let tokenStats = { input: [], output: [], total: [] };

            for (let i = 0; i < iterations; i++) {
                const startTime = Date.now();

                try {
                    // Build prompt
                    let prompt = tool.prompt_template;
                    Object.keys(inputs).forEach(key => {
                        const regex = new RegExp(`{{${key}}}`, 'g');
                        prompt = prompt.replace(regex, inputs[key] || '');
                    });

                    // Execute
                    const response = await anthropic.messages.create({
                        model: modelName,
                        max_tokens: tool.settings?.max_tokens || 2000,
                        temperature: tool.settings?.temperature || 0.7,
                        system: tool.prompt_system,
                        messages: [{ role: 'user', content: prompt }]
                    });

                    const endTime = Date.now();
                    const duration = endTime - startTime;

                    times.push(duration);
                    tokenStats.input.push(response.usage.input_tokens);
                    tokenStats.output.push(response.usage.output_tokens);
                    tokenStats.total.push(response.usage.input_tokens + response.usage.output_tokens);

                } catch (err) {
                    logger.warn(`Speed test iteration ${i+1} failed: ${err.message}`);
                }
            }

            if (times.length === 0) {
                throw new Error('All speed test iterations failed');
            }

            const avg = arr => arr.reduce((a, b) => a + b, 0) / arr.length;

            const result = {
                model: modelName,
                provider,
                speed_avg_ms: Math.round(avg(times)),
                speed_min_ms: Math.min(...times),
                speed_max_ms: Math.max(...times),
                tokens_input_avg: Math.round(avg(tokenStats.input)),
                tokens_output_avg: Math.round(avg(tokenStats.output)),
                tokens_total_avg: Math.round(avg(tokenStats.total)),
                tokens_per_second: Math.round(avg(tokenStats.total) / (avg(times) / 1000)),
                test_count: times.length
            };

            logger.info(`Speed test complete: ${result.speed_avg_ms}ms avg, ${result.tokens_per_second} tokens/sec`);

            return result;

        } catch (error) {
            logger.error(`Speed test failed for ${modelName}:`, error);
            throw error;
        }
    }

    /**
     * Calculate cost for model execution
     * @param {Object} speedResult - Result from speed test
     * @param {string} modelName - Model name
     * @param {string} provider - Provider name
     * @returns {number} Estimated cost per execution
     */
    calculateCost(speedResult, modelName, provider) {
        const modelInfo = this.knownModels[provider]?.find(m => m.name === modelName);
        if (!modelInfo) {
            logger.warn(`No pricing info for ${modelName}, using estimate`);
            return 0.01; // Default estimate
        }

        const inputCost = (speedResult.tokens_input_avg / 1000000) * (modelInfo.cost.input * 1000000);
        const outputCost = (speedResult.tokens_output_avg / 1000000) * (modelInfo.cost.output * 1000000);

        return inputCost + outputCost;
    }

    /**
     * Test all available models for a tool
     * @param {string} toolId - Tool ID
     * @param {Object} testInputs - Inputs to use for testing
     * @returns {Promise<Array>} Test results for all models
     */
    async testAllModels(toolId, testInputs) {
        try {
            // Get tool
            const toolResult = await query('SELECT * FROM projects WHERE id = $1', [toolId]);
            if (toolResult.rows.length === 0) {
                throw new Error('Tool not found');
            }
            const tool = toolResult.rows[0];

            logger.info(`Testing all models for tool: ${tool.name}`);

            const results = [];
            const provider = process.env.ACTIVE_AI_PROVIDER || 'anthropic';
            const modelsToTest = this.knownModels[provider] || [];

            for (const modelInfo of modelsToTest) {
                try {
                    // Check availability
                    const availability = await this.checkModelAvailability(modelInfo.name, provider);

                    if (!availability.isAvailable) {
                        results.push({
                            ...modelInfo,
                            ...availability,
                            tested: false
                        });
                        continue;
                    }

                    // Run speed test
                    const speedResult = await this.testSpeed(tool, modelInfo.name, provider, testInputs, 2);

                    // Calculate cost
                    const cost = this.calculateCost(speedResult, modelInfo.name, provider);

                    results.push({
                        ...modelInfo,
                        ...availability,
                        ...speedResult,
                        cost_per_execution: cost,
                        tested: true
                    });

                    // Save to database if possible
                    try {
                        await query(`
                            INSERT INTO model_test_results (
                                tool_id, model_name, provider,
                                speed_avg_ms, speed_min_ms, speed_max_ms,
                                tokens_per_second, cost_per_execution,
                                tokens_input_avg, tokens_output_avg, tokens_total_avg,
                                is_available, test_inputs, test_count
                            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
                        `, [
                            toolId, modelInfo.name, provider,
                            speedResult.speed_avg_ms, speedResult.speed_min_ms, speedResult.speed_max_ms,
                            speedResult.tokens_per_second, cost,
                            speedResult.tokens_input_avg, speedResult.tokens_output_avg, speedResult.tokens_total_avg,
                            true, testInputs, speedResult.test_count
                        ]);
                    } catch (dbErr) {
                        logger.debug('Could not save test results to database');
                    }

                } catch (testErr) {
                    logger.error(`Test failed for ${modelInfo.name}:`, testErr);
                    results.push({
                        ...modelInfo,
                        isAvailable: false,
                        error: { message: testErr.message },
                        tested: false
                    });
                }
            }

            return results;

        } catch (error) {
            logger.error('Test all models failed:', error);
            throw error;
        }
    }
}

module.exports = new ModelTester();
