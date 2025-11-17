/**
 * AI Cost Tracking Service
 * Centralized tracking of all LLM usage and costs across the platform
 *
 * Features:
 * - Real-time cost tracking
 * - Hierarchical aggregation (Super Admin → Client → User → Project)
 * - Model-specific cost calculation
 * - Token usage monitoring
 * - Cache hit tracking
 *
 * @version 1.0.0
 * @date 2025-11-11
 */

const { query } = require('../config/database');
const { logger } = require('../utils/logger');

class AICostTracker {
    /**
     * Model pricing configuration (cents per 1K tokens)
     * Based on Anthropic pricing as of 2025
     */
    static get MODEL_PRICING() {
        return {
            // Claude 3.5 Sonnet
            'claude-3-5-sonnet-20241022': {
                provider: 'anthropic',
                input_per_1k: 0.3,   // $3.00 per million = $0.003 per 1k = 0.3 cents
                output_per_1k: 1.5,  // $15.00 per million = $0.015 per 1k = 1.5 cents
                cache_write_per_1k: 0.375,  // $3.75 per million
                cache_read_per_1k: 0.03     // $0.30 per million
            },
            'claude-sonnet-4-5-20250929': {
                provider: 'anthropic',
                input_per_1k: 0.3,
                output_per_1k: 1.5,
                cache_write_per_1k: 0.375,
                cache_read_per_1k: 0.03
            },
            // Claude 3.5 Haiku
            'claude-3-5-haiku-20241022': {
                provider: 'anthropic',
                input_per_1k: 0.08,  // $0.80 per million
                output_per_1k: 0.4,  // $4.00 per million
                cache_write_per_1k: 0.1,
                cache_read_per_1k: 0.008
            },
            // Claude 3 Opus
            'claude-3-opus-20240229': {
                provider: 'anthropic',
                input_per_1k: 1.5,   // $15.00 per million
                output_per_1k: 7.5,  // $75.00 per million
                cache_write_per_1k: 1.875,
                cache_read_per_1k: 0.15
            },
            // Claude 3 Sonnet
            'claude-3-sonnet-20240229': {
                provider: 'anthropic',
                input_per_1k: 0.3,
                output_per_1k: 1.5,
                cache_write_per_1k: 0.375,
                cache_read_per_1k: 0.03
            },
            // Claude 3 Haiku
            'claude-3-haiku-20240307': {
                provider: 'anthropic',
                input_per_1k: 0.025, // $0.25 per million
                output_per_1k: 0.125, // $1.25 per million
                cache_write_per_1k: 0.03125,
                cache_read_per_1k: 0.0025
            }
        };
    }

    /**
     * Calculate cost for AI usage
     * @param {Object} usage - Usage data
     * @returns {number} Cost in cents
     */
    static calculateCost(usage) {
        const {
            model_name,
            input_tokens = 0,
            output_tokens = 0,
            cache_creation_tokens = 0,
            cache_read_tokens = 0
        } = usage;

        const pricing = AICostTracker.MODEL_PRICING[model_name];

        if (!pricing) {
            logger.warn(`Unknown model pricing: ${model_name}, using default Claude Sonnet pricing`);
            const defaultPricing = AICostTracker.MODEL_PRICING['claude-3-5-sonnet-20241022'];
            return AICostTracker._calculateWithPricing(usage, defaultPricing);
        }

        return AICostTracker._calculateWithPricing(usage, pricing);
    }

    /**
     * Internal helper to calculate cost with specific pricing
     */
    static _calculateWithPricing(usage, pricing) {
        const {
            input_tokens = 0,
            output_tokens = 0,
            cache_creation_tokens = 0,
            cache_read_tokens = 0
        } = usage;

        const inputCost = (input_tokens / 1000) * pricing.input_per_1k;
        const outputCost = (output_tokens / 1000) * pricing.output_per_1k;
        const cacheWriteCost = (cache_creation_tokens / 1000) * (pricing.cache_write_per_1k || pricing.input_per_1k);
        const cacheReadCost = (cache_read_tokens / 1000) * (pricing.cache_read_per_1k || pricing.input_per_1k * 0.1);

        const totalCostCents = Math.ceil(inputCost + outputCost + cacheWriteCost + cacheReadCost);

        return totalCostCents;
    }

    /**
     * Track AI usage
     * @param {Object} data - Usage data
     */
    static async track(data) {
        try {
            const {
                userId,
                clientId = null,
                projectId = null,
                moduleSlug = null,
                modelName,
                provider = 'anthropic',
                inputTokens = 0,
                outputTokens = 0,
                cacheCreationTokens = 0,
                cacheReadTokens = 0,
                latencyMs = 0,
                cacheHit = false,
                wasAutoRouted = false,
                requestId = null,
                endpoint = null,
                metadata = {}
            } = data;

            // Calculate cost
            const costCents = AICostTracker.calculateCost({
                model_name: modelName,
                input_tokens: inputTokens,
                output_tokens: outputTokens,
                cache_creation_tokens: cacheCreationTokens,
                cache_read_tokens: cacheReadTokens
            });

            // Insert into tracking table
            const result = await query(`
                INSERT INTO ai_usage_log (
                    user_id,
                    client_id,
                    project_id,
                    module_slug,
                    model_name,
                    provider,
                    input_tokens,
                    output_tokens,
                    cost_cents,
                    latency_ms,
                    cache_hit,
                    was_auto_routed,
                    request_id,
                    endpoint,
                    metadata,
                    execution_date
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, CURRENT_DATE)
                RETURNING id, cost_cents, cost_dollars
            `, [
                userId,
                clientId,
                projectId,
                moduleSlug,
                modelName,
                provider,
                inputTokens,
                outputTokens,
                costCents,
                latencyMs,
                cacheHit,
                wasAutoRouted,
                requestId,
                endpoint,
                JSON.stringify(metadata)
            ]);

            const tracked = result.rows[0];

            logger.info('AI usage tracked', {
                userId,
                clientId,
                moduleSlug,
                modelName,
                inputTokens,
                outputTokens,
                costCents,
                costDollars: tracked.cost_dollars,
                trackingId: tracked.id
            });

            return tracked;

        } catch (error) {
            logger.error('Error tracking AI usage:', error);
            // Don't throw - tracking failure shouldn't break AI calls
            return null;
        }
    }

    /**
     * Get realtime dashboard stats (last 24 hours)
     */
    static async getRealtimeDashboard() {
        try {
            const result = await query('SELECT * FROM ai_cost_realtime_dashboard');
            return result.rows[0] || {
                requests_24h: 0,
                cost_dollars_24h: 0,
                active_users_24h: 0,
                active_clients_24h: 0
            };
        } catch (error) {
            logger.error('Error fetching realtime dashboard:', error);
            throw error;
        }
    }

    /**
     * Get hierarchical cost breakdown (Super Admin view)
     * @param {Object} filters - Date range and filters
     */
    static async getHierarchicalCosts(filters = {}) {
        try {
            const {
                startDate = null,
                endDate = null,
                clientId = null,
                userId = null,
                moduleSlug = null
            } = filters;

            let whereClause = '1=1';
            const params = [];
            let paramIndex = 1;

            if (startDate) {
                whereClause += ` AND al.execution_date >= $${paramIndex}`;
                params.push(startDate);
                paramIndex++;
            }

            if (endDate) {
                whereClause += ` AND al.execution_date <= $${paramIndex}`;
                params.push(endDate);
                paramIndex++;
            }

            if (clientId) {
                whereClause += ` AND al.client_id = $${paramIndex}`;
                params.push(clientId);
                paramIndex++;
            }

            if (userId) {
                whereClause += ` AND al.user_id = $${paramIndex}`;
                params.push(userId);
                paramIndex++;
            }

            if (moduleSlug) {
                whereClause += ` AND al.module_slug = $${paramIndex}`;
                params.push(moduleSlug);
                paramIndex++;
            }

            const result = await query(`
                SELECT
                    c.id as client_id,
                    c.name as client_name,
                    c.owner_id as client_owner_id,
                    u.email as client_owner_email,
                    u.first_name || ' ' || u.last_name as client_owner_name,
                    u.role as client_owner_role,
                    COUNT(DISTINCT al.user_id) as unique_users,
                    COUNT(DISTINCT al.project_id) as unique_projects,
                    COUNT(*) as total_requests,
                    SUM(al.input_tokens) as total_input_tokens,
                    SUM(al.output_tokens) as total_output_tokens,
                    SUM(al.total_tokens) as total_tokens,
                    SUM(al.cost_cents) as total_cost_cents,
                    SUM(al.cost_dollars) as total_cost_dollars,
                    MIN(al.created_at) as first_usage,
                    MAX(al.created_at) as last_usage
                FROM clients c
                LEFT JOIN users u ON u.id = c.owner_id
                LEFT JOIN ai_usage_log al ON al.client_id = c.id
                WHERE ${whereClause}
                GROUP BY c.id, c.name, c.owner_id, u.email, u.first_name, u.last_name, u.role
                HAVING COUNT(al.id) > 0
                ORDER BY total_cost_dollars DESC
            `, params);

            return result.rows;
        } catch (error) {
            logger.error('Error fetching hierarchical costs:', error);
            throw error;
        }
    }

    /**
     * Get costs by user
     */
    static async getCostsByUser(filters = {}) {
        try {
            const { clientId = null, startDate = null, endDate = null } = filters;

            let whereClause = '1=1';
            const params = [];
            let paramIndex = 1;

            if (clientId) {
                whereClause += ` AND al.client_id = $${paramIndex}`;
                params.push(clientId);
                paramIndex++;
            }

            if (startDate) {
                whereClause += ` AND al.execution_date >= $${paramIndex}`;
                params.push(startDate);
                paramIndex++;
            }

            if (endDate) {
                whereClause += ` AND al.execution_date <= $${paramIndex}`;
                params.push(endDate);
                paramIndex++;
            }

            const result = await query(`
                SELECT * FROM ai_cost_by_user_detailed
                WHERE ${whereClause}
                ORDER BY total_cost_dollars DESC
            `, params);

            return result.rows;
        } catch (error) {
            logger.error('Error fetching costs by user:', error);
            throw error;
        }
    }

    /**
     * Get costs by module
     */
    static async getCostsByModule(filters = {}) {
        try {
            const result = await query('SELECT * FROM ai_cost_by_module_detailed ORDER BY total_cost_dollars DESC');
            return result.rows;
        } catch (error) {
            logger.error('Error fetching costs by module:', error);
            throw error;
        }
    }

    /**
     * Get costs by model
     */
    static async getCostsByModel(filters = {}) {
        try {
            const result = await query('SELECT * FROM ai_cost_by_model_detailed ORDER BY total_cost_dollars DESC');
            return result.rows;
        } catch (error) {
            logger.error('Error fetching costs by model:', error);
            throw error;
        }
    }

    /**
     * Get top consumers (clients, users, projects)
     */
    static async getTopConsumers(limit = 50) {
        try {
            const result = await query(`
                SELECT * FROM ai_cost_top_consumers
                ORDER BY total_cost_dollars DESC
                LIMIT $1
            `, [limit]);
            return result.rows;
        } catch (error) {
            logger.error('Error fetching top consumers:', error);
            throw error;
        }
    }

    /**
     * Get cost trends over time
     */
    static async getCostTrends(filters = {}) {
        try {
            const {
                startDate = null,
                endDate = null,
                clientId = null,
                groupBy = 'day' // day, week, month
            } = filters;

            let whereClause = '1=1';
            const params = [];
            let paramIndex = 1;

            if (startDate) {
                whereClause += ` AND execution_date >= $${paramIndex}`;
                params.push(startDate);
                paramIndex++;
            }

            if (endDate) {
                whereClause += ` AND execution_date <= $${paramIndex}`;
                params.push(endDate);
                paramIndex++;
            }

            if (clientId) {
                whereClause += ` AND client_id = $${paramIndex}`;
                params.push(clientId);
                paramIndex++;
            }

            const result = await query(`
                SELECT
                    execution_date as date,
                    COUNT(*) as requests,
                    SUM(input_tokens) as input_tokens,
                    SUM(output_tokens) as output_tokens,
                    SUM(total_tokens) as total_tokens,
                    SUM(cost_cents) as cost_cents,
                    SUM(cost_dollars) as cost_dollars,
                    COUNT(DISTINCT user_id) as unique_users,
                    COUNT(DISTINCT project_id) as unique_projects
                FROM ai_usage_log
                WHERE ${whereClause}
                GROUP BY execution_date
                ORDER BY execution_date DESC
            `, params);

            return result.rows;
        } catch (error) {
            logger.error('Error fetching cost trends:', error);
            throw error;
        }
    }

    /**
     * Refresh daily summary materialized view
     */
    static async refreshSummary() {
        try {
            await query('SELECT refresh_ai_cost_summary()');
            logger.info('AI cost summary refreshed');
            return true;
        } catch (error) {
            logger.error('Error refreshing AI cost summary:', error);
            return false;
        }
    }
}

module.exports = AICostTracker;
