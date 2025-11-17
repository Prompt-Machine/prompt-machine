#!/usr/bin/env node
/**
 * Standalone cleanup job runner
 * Can be run manually or via cron
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const { Pool } = require('pg');

// Database configuration
const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
});

const RETENTION_PERIODS = {
    daily_usage: 7,
    monthly_usage: 13 * 30, // 13 months in days
    session_usage: 30,
    conversion_events: 365,
    advertising_analytics: 90
};

async function runCleanup() {
    const client = await pool.connect();
    const stats = {
        started_at: new Date(),
        daily_usage_deleted: 0,
        monthly_usage_deleted: 0,
        session_usage_deleted: 0,
        conversion_events_deleted: 0,
        advertising_analytics_deleted: 0,
        total_deleted: 0,
        success: false,
        errors: []
    };

    try {
        console.log('🧹 Starting freemium cleanup job...\n');

        // Cleanup daily usage
        const dailyResult = await client.query(
            `DELETE FROM tool_feature_usage
             WHERE period = 'daily'
               AND period_start < NOW() - INTERVAL '${RETENTION_PERIODS.daily_usage} days'
             RETURNING id`
        );
        stats.daily_usage_deleted = dailyResult.rowCount;
        console.log(`✓ Deleted ${stats.daily_usage_deleted} daily usage records (older than ${RETENTION_PERIODS.daily_usage} days)`);

        // Cleanup monthly usage
        const monthlyResult = await client.query(
            `DELETE FROM tool_feature_usage
             WHERE period = 'monthly'
               AND period_start < NOW() - INTERVAL '${RETENTION_PERIODS.monthly_usage} days'
             RETURNING id`
        );
        stats.monthly_usage_deleted = monthlyResult.rowCount;
        console.log(`✓ Deleted ${stats.monthly_usage_deleted} monthly usage records (older than 13 months)`);

        // Cleanup session usage
        const sessionResult = await client.query(
            `DELETE FROM tool_feature_usage
             WHERE period = 'session'
               AND period_start < NOW() - INTERVAL '${RETENTION_PERIODS.session_usage} days'
             RETURNING id`
        );
        stats.session_usage_deleted = sessionResult.rowCount;
        console.log(`✓ Deleted ${stats.session_usage_deleted} session usage records (older than ${RETENTION_PERIODS.session_usage} days)`);

        // Cleanup conversion events
        const conversionResult = await client.query(
            `DELETE FROM tool_conversion_events
             WHERE created_at < NOW() - INTERVAL '${RETENTION_PERIODS.conversion_events} days'
             RETURNING id`
        );
        stats.conversion_events_deleted = conversionResult.rowCount;
        console.log(`✓ Deleted ${stats.conversion_events_deleted} conversion events (older than ${RETENTION_PERIODS.conversion_events} days)`);

        // Cleanup advertising analytics (skip if table doesn't exist)
        try {
            const adResult = await client.query(
                `DELETE FROM tool_advertising
                 WHERE created_at < NOW() - INTERVAL '${RETENTION_PERIODS.advertising_analytics} days'
                 RETURNING id`
            );
            stats.advertising_analytics_deleted = adResult.rowCount;
            console.log(`✓ Deleted ${stats.advertising_analytics_deleted} advertising records (older than ${RETENTION_PERIODS.advertising_analytics} days)`);
        } catch (adError) {
            if (adError.code === '42P01') { // Table doesn't exist
                console.log('⚠ Skipping advertising cleanup (table does not exist)');
                stats.advertising_analytics_deleted = 0;
            } else {
                throw adError;
            }
        }

        stats.completed_at = new Date();
        stats.duration_ms = stats.completed_at - stats.started_at;
        stats.total_deleted = stats.daily_usage_deleted + stats.monthly_usage_deleted +
                            stats.session_usage_deleted + stats.conversion_events_deleted +
                            stats.advertising_analytics_deleted;
        stats.success = true;

        // Log to database
        await client.query(
            `INSERT INTO freemium_cleanup_logs (
                started_at, completed_at, duration_ms,
                daily_usage_deleted, monthly_usage_deleted, session_usage_deleted,
                conversion_events_deleted, advertising_analytics_deleted, total_deleted,
                success, archive_mode
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [
                stats.started_at, stats.completed_at, stats.duration_ms,
                stats.daily_usage_deleted, stats.monthly_usage_deleted, stats.session_usage_deleted,
                stats.conversion_events_deleted, stats.advertising_analytics_deleted, stats.total_deleted,
                stats.success, false
            ]
        );

        // Run VACUUM ANALYZE
        console.log('\n🔧 Running VACUUM ANALYZE...');
        await client.query('VACUUM ANALYZE tool_feature_usage');
        await client.query('VACUUM ANALYZE tool_conversion_events');
        try {
            await client.query('VACUUM ANALYZE tool_advertising');
        } catch (e) {
            // Skip if table doesn't exist
        }
        console.log('✓ Database optimized\n');

        console.log('========================================');
        console.log('✅ CLEANUP COMPLETED SUCCESSFULLY');
        console.log('========================================');
        console.log(`Duration: ${stats.duration_ms}ms`);
        console.log(`Total records deleted: ${stats.total_deleted}`);
        console.log('========================================\n');

    } catch (error) {
        console.error('❌ Cleanup failed:', error.message);
        stats.errors.push(error.message);
        stats.success = false;
        stats.completed_at = new Date();

        // Try to log the error
        try {
            await client.query(
                `INSERT INTO freemium_cleanup_logs (
                    started_at, completed_at, success, errors
                ) VALUES ($1, $2, $3, $4)`,
                [stats.started_at, stats.completed_at, false, JSON.stringify(stats.errors)]
            );
        } catch (logError) {
            console.error('Failed to log cleanup error:', logError.message);
        }
    } finally {
        client.release();
        await pool.end();
    }

    return stats;
}

// Run if called directly
if (require.main === module) {
    runCleanup()
        .then(stats => {
            process.exit(stats.success ? 0 : 1);
        })
        .catch(error => {
            console.error('Fatal error:', error);
            process.exit(1);
        });
}

module.exports = { runCleanup };
