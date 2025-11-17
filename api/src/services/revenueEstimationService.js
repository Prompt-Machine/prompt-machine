/**
 * Revenue Estimation Service
 * Calculates estimated revenue from advertising based on impressions, clicks, and provider rates
 *
 * @version 1.0.0
 * @date 2025-11-16
 */

const { query } = require('../config/database');
const { logger } = require('../utils/logger');

class RevenueEstimationService {

    /**
     * Default revenue rates by advertising provider
     * These are industry averages and should be configurable per provider
     */
    DEFAULT_RATES = {
        google_adsense: {
            cpm: 2.50, // Cost per 1000 impressions (average)
            cpc: 0.50, // Cost per click (average)
            ctr: 0.02  // Click-through rate (2%)
        },
        custom_ads: {
            cpm: 5.00, // Higher rates for direct ads
            cpc: 1.00,
            ctr: 0.03
        },
        default: {
            cpm: 2.00,
            cpc: 0.40,
            ctr: 0.02
        }
    };

    /**
     * Calculate estimated revenue for advertising analytics
     *
     * @param {Object} params - Calculation parameters
     * @returns {Promise<Object>} Revenue calculation
     */
    async calculateRevenue(params) {
        const {
            toolId,
            providerId = null,
            impressions = 0,
            clicks = 0,
            conversions = 0,
            startDate = null,
            endDate = null
        } = params;

        try {
            // Get provider configuration
            let providerConfig = this.DEFAULT_RATES.default;
            let providerSlug = 'default';

            if (providerId) {
                const providerResult = await query(
                    `SELECT slug, revenue_model_config
                     FROM advertising_providers
                     WHERE id = $1`,
                    [providerId]
                );

                if (providerResult.rows.length > 0) {
                    const provider = providerResult.rows[0];
                    providerSlug = provider.slug;

                    // Use provider-specific rates if configured
                    if (provider.revenue_model_config && provider.revenue_model_config.rates) {
                        providerConfig = {
                            ...this.DEFAULT_RATES[providerSlug] || this.DEFAULT_RATES.default,
                            ...provider.revenue_model_config.rates
                        };
                    } else {
                        providerConfig = this.DEFAULT_RATES[providerSlug] || this.DEFAULT_RATES.default;
                    }
                }
            }

            // Calculate revenue components
            const cpmRevenue = (impressions / 1000) * providerConfig.cpm;
            const cpcRevenue = clicks * providerConfig.cpc;
            const totalRevenue = cpmRevenue + cpcRevenue;

            // Calculate estimated CTR if we have impressions
            const actualCtr = impressions > 0 ? (clicks / impressions) : providerConfig.ctr;

            // Estimated future revenue based on current performance
            const estimatedMonthlyImpressions = impressions * 30; // Extrapolate daily to monthly
            const estimatedMonthlyClicks = estimatedMonthlyImpressions * actualCtr;
            const estimatedMonthlyRevenue =
                (estimatedMonthlyImpressions / 1000) * providerConfig.cpm +
                estimatedMonthlyClicks * providerConfig.cpc;

            return {
                success: true,
                breakdown: {
                    impressions,
                    clicks,
                    conversions,
                    ctr: (actualCtr * 100).toFixed(2) + '%',
                    cpm_rate: providerConfig.cpm,
                    cpc_rate: providerConfig.cpc,
                    cpm_revenue: parseFloat(cpmRevenue.toFixed(2)),
                    cpc_revenue: parseFloat(cpcRevenue.toFixed(2)),
                    total_revenue: parseFloat(totalRevenue.toFixed(2)),
                    currency: 'USD'
                },
                estimates: {
                    monthly_impressions: Math.round(estimatedMonthlyImpressions),
                    monthly_clicks: Math.round(estimatedMonthlyClicks),
                    monthly_revenue: parseFloat(estimatedMonthlyRevenue.toFixed(2)),
                    annual_revenue: parseFloat((estimatedMonthlyRevenue * 12).toFixed(2))
                },
                provider: providerSlug
            };

        } catch (error) {
            logger.error('Error calculating revenue:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Update estimated_revenue in advertising_analytics table
     *
     * @param {UUID} analyticsId - Analytics record ID
     * @returns {Promise<Object>} Update result
     */
    async updateEstimatedRevenue(analyticsId) {
        try {
            // Get analytics record
            const analyticsResult = await query(
                `SELECT aa.*, ta.provider_id
                 FROM advertising_analytics aa
                 LEFT JOIN tool_advertising ta ON aa.tool_id = ta.tool_id
                 WHERE aa.id = $1`,
                [analyticsId]
            );

            if (analyticsResult.rows.length === 0) {
                return { success: false, error: 'Analytics record not found' };
            }

            const analytics = analyticsResult.rows[0];

            // Calculate revenue
            const revenueCalc = await this.calculateRevenue({
                toolId: analytics.tool_id,
                providerId: analytics.provider_id,
                impressions: analytics.impressions || 0,
                clicks: analytics.clicks || 0,
                conversions: analytics.conversions || 0
            });

            if (!revenueCalc.success) {
                return revenueCalc;
            }

            // Update analytics record
            await query(
                `UPDATE advertising_analytics
                 SET estimated_revenue = $1,
                     revenue_metadata = $2,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $3`,
                [
                    revenueCalc.breakdown.total_revenue,
                    JSON.stringify({
                        breakdown: revenueCalc.breakdown,
                        estimates: revenueCalc.estimates,
                        calculated_at: new Date().toISOString()
                    }),
                    analyticsId
                ]
            );

            logger.info(`Updated estimated revenue for analytics ${analyticsId}: $${revenueCalc.breakdown.total_revenue}`);

            return {
                success: true,
                revenue: revenueCalc.breakdown.total_revenue,
                breakdown: revenueCalc.breakdown
            };

        } catch (error) {
            logger.error('Error updating estimated revenue:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Calculate revenue share between platform and creator
     *
     * @param {number} totalRevenue - Total revenue generated
     * @param {number} platformPercentage - Platform's share percentage (default 30%)
     * @returns {Object} Revenue split
     */
    calculateRevenueShare(totalRevenue, platformPercentage = 30) {
        const platformRevenue = totalRevenue * (platformPercentage / 100);
        const creatorRevenue = totalRevenue - platformRevenue;

        return {
            total: parseFloat(totalRevenue.toFixed(2)),
            platform: {
                amount: parseFloat(platformRevenue.toFixed(2)),
                percentage: platformPercentage
            },
            creator: {
                amount: parseFloat(creatorRevenue.toFixed(2)),
                percentage: 100 - platformPercentage
            }
        };
    }

    /**
     * Get revenue analytics for a tool
     *
     * @param {UUID} toolId - Tool ID
     * @param {Object} options - Query options
     * @returns {Promise<Object>} Revenue analytics
     */
    async getToolRevenueAnalytics(toolId, options = {}) {
        const {
            startDate = null,
            endDate = null,
            groupBy = 'day' // 'day', 'week', 'month'
        } = options;

        try {
            let dateFilter = '';
            const params = [toolId];

            if (startDate && endDate) {
                dateFilter = 'AND aa.period_start >= $2 AND aa.period_end <= $3';
                params.push(startDate, endDate);
            }

            // Get aggregated analytics
            const analyticsResult = await query(
                `SELECT
                    SUM(aa.impressions) as total_impressions,
                    SUM(aa.clicks) as total_clicks,
                    SUM(aa.conversions) as total_conversions,
                    SUM(aa.estimated_revenue) as total_revenue,
                    AVG(CASE
                        WHEN aa.impressions > 0
                        THEN (aa.clicks::FLOAT / aa.impressions::FLOAT)
                        ELSE 0
                    END) as avg_ctr,
                    ta.provider_id,
                    ap.display_name as provider_name,
                    ta.platform_revenue_percentage
                 FROM advertising_analytics aa
                 LEFT JOIN tool_advertising ta ON aa.tool_id = ta.tool_id
                 LEFT JOIN advertising_providers ap ON ta.provider_id = ap.id
                 WHERE aa.tool_id = $1 ${dateFilter}
                 GROUP BY ta.provider_id, ap.display_name, ta.platform_revenue_percentage`,
                params
            );

            if (analyticsResult.rows.length === 0) {
                return {
                    success: true,
                    total_revenue: 0,
                    total_impressions: 0,
                    total_clicks: 0,
                    revenue_share: null
                };
            }

            const analytics = analyticsResult.rows[0];
            const totalRevenue = parseFloat(analytics.total_revenue) || 0;
            const platformPercentage = analytics.platform_revenue_percentage || 30;

            // Calculate revenue share
            const revenueShare = this.calculateRevenueShare(totalRevenue, platformPercentage);

            // Get time-series data
            const timeSeriesResult = await query(
                `SELECT
                    DATE_TRUNC('${groupBy}', aa.period_start) as period,
                    SUM(aa.impressions) as impressions,
                    SUM(aa.clicks) as clicks,
                    SUM(aa.estimated_revenue) as revenue
                 FROM advertising_analytics aa
                 WHERE aa.tool_id = $1 ${dateFilter}
                 GROUP BY DATE_TRUNC('${groupBy}', aa.period_start)
                 ORDER BY period DESC
                 LIMIT 30`,
                params
            );

            return {
                success: true,
                summary: {
                    total_impressions: parseInt(analytics.total_impressions) || 0,
                    total_clicks: parseInt(analytics.total_clicks) || 0,
                    total_conversions: parseInt(analytics.total_conversions) || 0,
                    total_revenue: totalRevenue,
                    avg_ctr: parseFloat((analytics.avg_ctr * 100).toFixed(2)),
                    provider: analytics.provider_name || 'Unknown'
                },
                revenue_share: revenueShare,
                time_series: timeSeriesResult.rows.map(row => ({
                    period: row.period,
                    impressions: parseInt(row.impressions),
                    clicks: parseInt(row.clicks),
                    revenue: parseFloat(row.revenue || 0)
                }))
            };

        } catch (error) {
            logger.error('Error getting tool revenue analytics:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Recalculate all estimated revenues for a tool
     * Useful after updating provider rates
     *
     * @param {UUID} toolId - Tool ID
     * @returns {Promise<Object>} Recalculation result
     */
    async recalculateToolRevenues(toolId) {
        try {
            const analyticsResult = await query(
                `SELECT id FROM advertising_analytics WHERE tool_id = $1`,
                [toolId]
            );

            let updated = 0;
            let failed = 0;

            for (const row of analyticsResult.rows) {
                const result = await this.updateEstimatedRevenue(row.id);
                if (result.success) {
                    updated++;
                } else {
                    failed++;
                }
            }

            logger.info(`Recalculated revenues for tool ${toolId}: ${updated} updated, ${failed} failed`);

            return {
                success: true,
                updated,
                failed,
                total: analyticsResult.rows.length
            };

        } catch (error) {
            logger.error('Error recalculating tool revenues:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }
}

module.exports = new RevenueEstimationService();
