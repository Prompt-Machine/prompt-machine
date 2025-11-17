// Model Recommender Service
// Analyzes test results and provides intelligent model recommendations
// Uses weighted scoring to balance speed, cost, and quality

const { logger } = require('../utils/logger');

class ModelRecommender {
    constructor() {
        // Scoring weights (totals to 1.0)
        this.weights = {
            speed: 0.3,   // 30% - response time importance
            cost: 0.4,    // 40% - cost is most important for optimization
            quality: 0.3  // 30% - quality/capability
        };
    }

    /**
     * Normalize a value to 0-1 scale (lower is better)
     * @param {number} value - Value to normalize
     * @param {number} min - Minimum value in dataset
     * @param {number} max - Maximum value in dataset
     * @returns {number} Normalized score (0-1, lower is better)
     */
    normalize(value, min, max) {
        if (max === min) return 0.5;
        return (value - min) / (max - min);
    }

    /**
     * Calculate balance score for a model
     * @param {Object} model - Model test result
     * @param {Object} bounds - Min/max values for normalization
     * @returns {number} Balance score (0-10, higher is better)
     */
    calculateBalanceScore(model, bounds) {
        // Normalize metrics (lower values = better scores)
        const speedScore = 1 - this.normalize(model.speed_avg_ms, bounds.speed.min, bounds.speed.max);
        const costScore = 1 - this.normalize(model.cost_per_execution, bounds.cost.min, bounds.cost.max);
        const qualityScore = model.quality_score ? (model.quality_score / 10) : 0.7; // Default 7/10 if not tested

        // Weighted average
        const balance = (
            (this.weights.speed * speedScore) +
            (this.weights.cost * costScore) +
            (this.weights.quality * qualityScore)
        );

        // Scale to 0-10
        return Math.round(balance * 100) / 10;
    }

    /**
     * Generate recommendations from test results
     * @param {Array} testResults - Array of model test results
     * @returns {Object} Recommendations object
     */
    generateRecommendations(testResults) {
        try {
            // Filter to only available models
            const available = testResults.filter(r => r.isAvailable && r.tested);

            if (available.length === 0) {
                return {
                    error: 'No available models to recommend',
                    available: [],
                    unavailable: testResults.filter(r => !r.isAvailable)
                };
            }

            // Calculate bounds for normalization
            const bounds = {
                speed: {
                    min: Math.min(...available.map(m => m.speed_avg_ms)),
                    max: Math.max(...available.map(m => m.speed_avg_ms))
                },
                cost: {
                    min: Math.min(...available.map(m => m.cost_per_execution)),
                    max: Math.max(...available.map(m => m.cost_per_execution))
                }
            };

            // Calculate balance scores
            available.forEach(model => {
                model.balanceScore = this.calculateBalanceScore(model, bounds);
            });

            // Find best models
            const fastest = available.reduce((prev, curr) =>
                curr.speed_avg_ms < prev.speed_avg_ms ? curr : prev
            );

            const cheapest = available.reduce((prev, curr) =>
                curr.cost_per_execution < prev.cost_per_execution ? curr : prev
            );

            const bestBalance = available.reduce((prev, curr) =>
                curr.balanceScore > prev.balanceScore ? curr : prev
            );

            // Calculate savings if switching from current
            const currentModel = available.find(m =>
                m.model === process.env.ANTHROPIC_MODEL ||
                m.name === process.env.ANTHROPIC_MODEL
            ) || available[0];

            const recommendations = {
                fastest: {
                    model: fastest.name || fastest.model,
                    provider: fastest.provider,
                    speed_ms: fastest.speed_avg_ms,
                    cost: fastest.cost_per_execution,
                    speedImprovement: this.calculateImprovement(
                        fastest.speed_avg_ms,
                        currentModel.speed_avg_ms,
                        'speed'
                    ),
                    reason: `${fastest.speed_avg_ms}ms average response time`
                },

                cheapest: {
                    model: cheapest.name || cheapest.model,
                    provider: cheapest.provider,
                    speed_ms: cheapest.speed_avg_ms,
                    cost: cheapest.cost_per_execution,
                    costSavings: this.calculateImprovement(
                        cheapest.cost_per_execution,
                        currentModel.cost_per_execution,
                        'cost'
                    ),
                    reason: `$${cheapest.cost_per_execution.toFixed(4)} per execution`
                },

                bestBalance: {
                    model: bestBalance.name || bestBalance.model,
                    provider: bestBalance.provider,
                    speed_ms: bestBalance.speed_avg_ms,
                    cost: bestBalance.cost_per_execution,
                    balanceScore: bestBalance.balanceScore,
                    speedImprovement: this.calculateImprovement(
                        bestBalance.speed_avg_ms,
                        currentModel.speed_avg_ms,
                        'speed'
                    ),
                    costSavings: this.calculateImprovement(
                        bestBalance.cost_per_execution,
                        currentModel.cost_per_execution,
                        'cost'
                    ),
                    reason: `Optimal balance of speed, cost, and quality (score: ${bestBalance.balanceScore}/10)`
                },

                current: {
                    model: currentModel.name || currentModel.model,
                    provider: currentModel.provider,
                    speed_ms: currentModel.speed_avg_ms,
                    cost: currentModel.cost_per_execution,
                    balanceScore: currentModel.balanceScore
                },

                allModels: available.map(m => ({
                    model: m.name || m.model,
                    provider: m.provider,
                    tier: m.tier,
                    speed_ms: m.speed_avg_ms,
                    cost: m.cost_per_execution,
                    balanceScore: m.balanceScore,
                    tokens_per_second: m.tokens_per_second,
                    isAvailable: true
                })).sort((a, b) => b.balanceScore - a.balanceScore),

                unavailable: testResults.filter(r => !r.isAvailable).map(m => ({
                    model: m.name || m.model,
                    provider: m.provider,
                    tier: m.tier,
                    error: m.error,
                    howToEnable: this.getEnableGuide(m.name || m.model, m.provider)
                }))
            };

            logger.info('Recommendations generated:', {
                fastest: recommendations.fastest.model,
                cheapest: recommendations.cheapest.model,
                bestBalance: recommendations.bestBalance.model
            });

            return recommendations;

        } catch (error) {
            logger.error('Failed to generate recommendations:', error);
            throw error;
        }
    }

    /**
     * Calculate improvement percentage
     * @param {number} newValue - New value
     * @param {number} oldValue - Old value
     * @param {string} type - 'speed' or 'cost'
     * @returns {Object} Improvement data
     */
    calculateImprovement(newValue, oldValue, type) {
        const diff = oldValue - newValue;
        const percentChange = (diff / oldValue) * 100;

        return {
            value: Math.abs(percentChange).toFixed(1),
            direction: percentChange > 0 ? 'improvement' : 'degradation',
            description: type === 'speed'
                ? `${Math.abs(percentChange).toFixed(0)}% ${percentChange > 0 ? 'faster' : 'slower'}`
                : `${Math.abs(percentChange).toFixed(0)}% ${percentChange > 0 ? 'cheaper' : 'more expensive'}`
        };
    }

    /**
     * Get guide for enabling a model
     * @param {string} modelName - Model to enable
     * @param {string} provider - Provider name
     * @returns {Object} Enable guide
     */
    getEnableGuide(modelName, provider) {
        const guides = {
            anthropic: {
                url: 'https://console.anthropic.com/settings/plans',
                steps: [
                    'Log in to Anthropic Console',
                    'Navigate to Settings → Plans',
                    'Upgrade your plan to access more models',
                    'Enable the desired model in API settings'
                ]
            },
            openai: {
                url: 'https://platform.openai.com/account/api-keys',
                steps: [
                    'Log in to OpenAI Platform',
                    'Navigate to API Keys',
                    'Ensure you have an active API key',
                    'Check usage limits and upgrade if needed'
                ]
            }
        };

        return guides[provider] || {
            url: '#',
            steps: ['Contact your API provider to enable this model']
        };
    }

    /**
     * Generate monthly cost projection
     * @param {number} costPerExecution - Cost per single execution
     * @param {number} executionsPerMonth - Expected monthly executions
     * @returns {Object} Cost projection
     */
    projectMonthlyCost(costPerExecution, executionsPerMonth = 1000) {
        const monthly = costPerExecution * executionsPerMonth;
        const yearly = monthly * 12;

        return {
            perExecution: costPerExecution,
            monthly,
            yearly,
            executionsPerMonth
        };
    }
}

module.exports = new ModelRecommender();
