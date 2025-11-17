/**
 * Freemium Cleanup Service
 * Automated cleanup of old usage records and analytics data
 * Prevents database bloat and maintains optimal performance
 *
 * @version 1.0.0
 * @date 2025-11-16
 */

const { query } = require('../config/database');
const { logger } = require('../utils/logger');

class FreemiumCleanupService {

    /**
     * Cleanup configuration
     * Defines retention periods for different data types
     */
    static RETENTION_PERIODS = {
        daily_usage: 7,        // Keep 7 days of daily usage
        monthly_usage: 13,     // Keep 13 months of monthly usage
        lifetime_usage: null,  // Keep forever (no cleanup)
        session_usage: 30,     // Keep 30 days of session-based usage
        conversion_events: 365, // Keep 1 year of conversion events
        advertising_analytics: 90 // Keep 90 days of ad analytics
    };

    /**
     * Run full cleanup process
     * This is the main method called by the cron job
     *
     * @returns {Promise<Object>} Cleanup statistics
     */
    async runCleanup() {
        logger.info('Starting freemium database cleanup...');

        const stats = {
            started_at: new Date(),
            daily_usage_deleted: 0,
            monthly_usage_deleted: 0,
            session_usage_deleted: 0,
            conversion_events_deleted: 0,
            advertising_analytics_deleted: 0,
            errors: []
        };

        try {
            // Cleanup daily usage records (older than 7 days)
            stats.daily_usage_deleted = await this.cleanupDailyUsage();

            // Cleanup monthly usage records (older than 13 months)
            stats.monthly_usage_deleted = await this.cleanupMonthlyUsage();

            // Cleanup session-based usage (older than 30 days)
            stats.session_usage_deleted = await this.cleanupSessionUsage();

            // Cleanup old conversion events (older than 1 year)
            stats.conversion_events_deleted = await this.cleanupConversionEvents();

            // Cleanup old advertising analytics (older than 90 days)
            stats.advertising_analytics_deleted = await this.cleanupAdvertisingAnalytics();

            stats.completed_at = new Date();
            stats.duration_ms = stats.completed_at - stats.started_at;
            stats.total_deleted = stats.daily_usage_deleted + stats.monthly_usage_deleted +
                                 stats.session_usage_deleted + stats.conversion_events_deleted +
                                 stats.advertising_analytics_deleted;
            stats.success = true;

            logger.info('Freemium cleanup completed successfully', stats);

            // Store cleanup stats in database for monitoring
            await this.logCleanupStats(stats);

            // Optimize database after cleanup
            await this.vacuumTables();

            return stats;

        } catch (error) {
            logger.error('Error during freemium cleanup:', error);
            stats.errors.push(error.message);
            stats.success = false;
            stats.completed_at = new Date();

            return stats;
        }
    }

    /**
     * Cleanup daily usage records older than retention period
     */
    async cleanupDailyUsage() {
        const retentionDays = this.constructor.RETENTION_PERIODS.daily_usage;

        logger.info(`Cleaning up daily usage records older than ${retentionDays} days...`);

        const result = await query(
            `DELETE FROM tool_feature_usage
             WHERE period = 'daily'
               AND period_start < NOW() - make_interval(days => $1)
             RETURNING id`,
            [retentionDays]
        );

        const deletedCount = result.rowCount;
        logger.info(`Deleted ${deletedCount} daily usage records`);

        return deletedCount;
    }

    /**
     * Cleanup monthly usage records older than retention period
     */
    async cleanupMonthlyUsage() {
        const retentionMonths = this.constructor.RETENTION_PERIODS.monthly_usage;

        logger.info(`Cleaning up monthly usage records older than ${retentionMonths} months...`);

        const result = await query(
            `DELETE FROM tool_feature_usage
             WHERE period = 'monthly'
               AND period_start < NOW() - make_interval(months => $1)
             RETURNING id`,
            [retentionMonths]
        );

        const deletedCount = result.rowCount;
        logger.info(`Deleted ${deletedCount} monthly usage records`);

        return deletedCount;
    }

    /**
     * Cleanup session-based usage records
     * These are for anonymous users and become stale quickly
     */
    async cleanupSessionUsage() {
        const retentionDays = this.constructor.RETENTION_PERIODS.session_usage;

        logger.info(`Cleaning up session-based usage older than ${retentionDays} days...`);

        const result = await query(
            `DELETE FROM tool_feature_usage
             WHERE user_id IS NULL
               AND session_id IS NOT NULL
               AND created_at < NOW() - make_interval(days => $1)
             RETURNING id`,
            [retentionDays]
        );

        const deletedCount = result.rowCount;
        logger.info(`Deleted ${deletedCount} session usage records`);

        return deletedCount;
    }

    /**
     * Cleanup old conversion events
     * Keep 1 year for analytics purposes
     */
    async cleanupConversionEvents() {
        const retentionDays = this.constructor.RETENTION_PERIODS.conversion_events;

        logger.info(`Cleaning up conversion events older than ${retentionDays} days...`);

        const result = await query(
            `DELETE FROM tool_conversion_events
             WHERE created_at < NOW() - make_interval(days => $1)
             RETURNING id`,
            [retentionDays]
        );

        const deletedCount = result.rowCount;
        logger.info(`Deleted ${deletedCount} conversion event records`);

        return deletedCount;
    }

    /**
     * Cleanup old advertising analytics
     * Keep 90 days for performance reporting
     */
    async cleanupAdvertisingAnalytics() {
        const retentionDays = this.constructor.RETENTION_PERIODS.advertising_analytics;

        logger.info(`Cleaning up advertising analytics older than ${retentionDays} days...`);

        try {
            const result = await query(
                `DELETE FROM tool_advertising
                 WHERE created_at < NOW() - make_interval(days => $1)
                 RETURNING id`,
                [retentionDays]
            );

            const deletedCount = result.rowCount;
            logger.info(`Deleted ${deletedCount} advertising analytics records`);

            return deletedCount;
        } catch (error) {
            // Table might not exist yet, skip gracefully
            if (error.code === '42P01') {
                logger.info('tool_advertising table does not exist, skipping cleanup');
                return 0;
            }
            throw error;
        }
    }

    /**
     * Archive records instead of deleting (optional alternative)
     * Useful if you want to keep historical data but move it out of main tables
     *
     * @param {string} tableName - Table to archive from
     * @param {number} daysOld - Archive records older than this
     */
    async archiveOldRecords(tableName, daysOld) {
        logger.info(`Archiving ${tableName} records older than ${daysOld} days...`);

        // Create archive table if doesn't exist
        await query(
            `CREATE TABLE IF NOT EXISTS ${tableName}_archive (LIKE ${tableName} INCLUDING ALL)`,
            []
        );

        // Copy old records to archive
        const archiveResult = await query(
            `INSERT INTO ${tableName}_archive
             SELECT * FROM ${tableName}
             WHERE created_at < NOW() - INTERVAL '${daysOld} days'
             ON CONFLICT DO NOTHING`,
            []
        );

        // Delete archived records from main table
        const deleteResult = await query(
            `DELETE FROM ${tableName}
             WHERE created_at < NOW() - INTERVAL '${daysOld} days'`,
            []
        );

        logger.info(`Archived ${archiveResult.rowCount} records, deleted ${deleteResult.rowCount} from ${tableName}`);

        return {
            archived: archiveResult.rowCount,
            deleted: deleteResult.rowCount
        };
    }

    /**
     * Log cleanup statistics to database for monitoring
     */
    async logCleanupStats(stats) {
        try {
            // Create cleanup_logs table if doesn't exist
            await query(
                `CREATE TABLE IF NOT EXISTS freemium_cleanup_logs (
                    id SERIAL PRIMARY KEY,
                    started_at TIMESTAMP NOT NULL,
                    completed_at TIMESTAMP,
                    duration_ms INTEGER,
                    daily_usage_deleted INTEGER DEFAULT 0,
                    monthly_usage_deleted INTEGER DEFAULT 0,
                    session_usage_deleted INTEGER DEFAULT 0,
                    conversion_events_deleted INTEGER DEFAULT 0,
                    advertising_analytics_deleted INTEGER DEFAULT 0,
                    success BOOLEAN DEFAULT true,
                    errors JSONB,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )`,
                []
            );

            // Insert cleanup stats
            await query(
                `INSERT INTO freemium_cleanup_logs (
                    started_at, completed_at, duration_ms,
                    daily_usage_deleted, monthly_usage_deleted, session_usage_deleted,
                    conversion_events_deleted, advertising_analytics_deleted,
                    total_deleted, success, errors, archive_mode
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
                [
                    stats.started_at,
                    stats.completed_at,
                    stats.duration_ms,
                    stats.daily_usage_deleted,
                    stats.monthly_usage_deleted,
                    stats.session_usage_deleted,
                    stats.conversion_events_deleted,
                    stats.advertising_analytics_deleted,
                    stats.total_deleted || 0,
                    stats.success,
                    JSON.stringify(stats.errors),
                    stats.archive_mode || false
                ]
            );

            logger.info('Cleanup stats logged to database');

        } catch (error) {
            logger.error('Error logging cleanup stats:', error);
            // Don't fail cleanup if logging fails
        }
    }

    /**
     * Get cleanup history from logs
     *
     * @param {number} days - Number of days of history to retrieve
     * @returns {Promise<Array>} Cleanup log entries
     */
    async getCleanupHistory(days = 30) {
        const result = await query(
            `SELECT * FROM freemium_cleanup_logs
             WHERE created_at >= NOW() - make_interval(days => $1)
             ORDER BY created_at DESC`,
            [Math.max(1, Math.min(365, parseInt(days) || 30))] // Validate between 1-365 days
        );

        return result.rows;
    }

    /**
     * Get database size statistics
     * Useful for monitoring cleanup effectiveness
     */
    async getDatabaseStats() {
        const stats = {};

        // Get row counts for each table
        const tables = [
            'tool_feature_usage',
            'tool_conversion_events',
            'advertising_analytics'
        ];

        for (const table of tables) {
            const result = await query(
                `SELECT
                    COUNT(*) as total_rows,
                    pg_size_pretty(pg_total_relation_size($1)) as total_size,
                    pg_size_pretty(pg_relation_size($1)) as table_size,
                    pg_size_pretty(pg_total_relation_size($1) - pg_relation_size($1)) as index_size
                 FROM ${table}`,
                [table]
            );

            stats[table] = result.rows[0];
        }

        return stats;
    }

    /**
     * Manual cleanup trigger (for admin use)
     * Allows admins to run cleanup on demand
     *
     * @param {Object} options - Cleanup options
     * @returns {Promise<Object>} Cleanup results
     */
    async manualCleanup(options = {}) {
        logger.info('Manual cleanup triggered', options);

        const results = {};

        if (options.daily_usage !== false) {
            results.daily_usage = await this.cleanupDailyUsage();
        }

        if (options.monthly_usage !== false) {
            results.monthly_usage = await this.cleanupMonthlyUsage();
        }

        if (options.session_usage !== false) {
            results.session_usage = await this.cleanupSessionUsage();
        }

        if (options.conversion_events !== false) {
            results.conversion_events = await this.cleanupConversionEvents();
        }

        if (options.advertising_analytics !== false) {
            results.advertising_analytics = await this.cleanupAdvertisingAnalytics();
        }

        logger.info('Manual cleanup completed', results);

        return results;
    }

    /**
     * Vacuum and analyze tables after cleanup
     * Reclaims disk space and updates statistics
     */
    async vacuumTables() {
        logger.info('Running VACUUM ANALYZE on freemium tables...');

        const tables = [
            'tool_feature_usage',
            'tool_conversion_events',
            'advertising_analytics'
        ];

        for (const table of tables) {
            try {
                await query(`VACUUM ANALYZE ${table}`, []);
                logger.info(`VACUUM ANALYZE completed for ${table}`);
            } catch (error) {
                logger.error(`Error vacuuming ${table}:`, error);
            }
        }
    }
}

module.exports = new FreemiumCleanupService();
