/**
 * Model Sync Job
 * Automatic synchronization of AI models from provider APIs
 * Runs daily to ensure model information is current
 */

const cron = require('node-cron');
const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const modelSyncService = require('../services/modelSyncService');

class ModelSyncJob {
    constructor() {
        this.isRunning = false;
        this.lastRun = null;
        this.nextRun = null;
        this.cronJob = null;
    }

    /**
     * Initialize the cron job
     */
    init() {
        // Schedule daily sync at 2 AM (server time)
        // Can be configured via environment variable
        const schedule = process.env.MODEL_SYNC_SCHEDULE || '0 2 * * *';

        this.cronJob = cron.schedule(schedule, async () => {
            await this.runSync('scheduled');
        }, {
            scheduled: true,
            timezone: process.env.TZ || 'UTC'
        });

        // Calculate next run time
        this.calculateNextRun(schedule);

        // Run initial sync if models are outdated
        this.checkAndSyncIfNeeded();

        logger.info('Model sync job initialized', {
            schedule,
            nextRun: this.nextRun
        });
    }

    /**
     * Check if models need sync and run if necessary
     */
    async checkAndSyncIfNeeded() {
        try {
            const freshness = await modelSyncService.checkModelFreshness();

            if (freshness.needsSync) {
                logger.info('Models need sync, running initial sync...');
                await this.runSync('automatic');
            } else {
                logger.info('Models are up to date, skipping initial sync');
            }
        } catch (error) {
            logger.error('Failed to check model freshness on init:', error);
        }
    }

    /**
     * Run model synchronization
     */
    async runSync(syncType = 'scheduled') {
        if (this.isRunning) {
            logger.warn('Model sync already in progress, skipping...');
            return;
        }

        this.isRunning = true;
        const startTime = Date.now();

        try {
            logger.info(`Starting ${syncType} model sync...`);

            // Check if sync is needed (unless forced)
            const freshness = await modelSyncService.checkModelFreshness();

            if (!freshness.needsSync && syncType !== 'manual') {
                logger.info('Models are fresh, skipping sync');
                this.isRunning = false;
                return;
            }

            // Perform sync
            const syncResult = await modelSyncService.syncModels({
                forceRefresh: syncType === 'manual'
            });

            const duration = Date.now() - startTime;
            this.lastRun = new Date();

            // Log sync operation
            await query(
                `INSERT INTO ai_model_sync_history
                 (provider, models_synced, models_failed, sync_type, sync_duration_ms, metadata)
                 VALUES ('all', $1, $2, $3, $4, $5)`,
                [
                    syncResult.synced.length,
                    syncResult.failed.length,
                    syncType,
                    duration,
                    JSON.stringify(syncResult)
                ]
            );

            // Create notifications based on results
            if (syncResult.synced.length > 0) {
                await this.createNotification(
                    'sync_complete',
                    `Successfully synced ${syncResult.synced.length} models`,
                    'info'
                );

                // Check for new models
                const newModels = await this.detectNewModels(syncResult.synced);
                if (newModels.length > 0) {
                    await this.createNotification(
                        'new_model',
                        `New models available: ${newModels.join(', ')}`,
                        'info'
                    );
                }
            }

            if (syncResult.failed.length > 0) {
                await this.createNotification(
                    'sync_error',
                    `Failed to sync ${syncResult.failed.length} models`,
                    'warning'
                );
            }

            logger.info('Model sync completed', {
                syncType,
                duration,
                synced: syncResult.synced.length,
                failed: syncResult.failed.length
            });

        } catch (error) {
            logger.error('Model sync failed:', error);

            await this.createNotification(
                'sync_error',
                `Model sync failed: ${error.message}`,
                'critical'
            );

            // Log failed sync
            await query(
                `INSERT INTO ai_model_sync_history
                 (provider, sync_type, sync_duration_ms, error_details)
                 VALUES ('all', $1, $2, $3)`,
                [syncType, Date.now() - startTime, error.message]
            );

        } finally {
            this.isRunning = false;
        }
    }

    /**
     * Detect new models that weren't previously available
     */
    async detectNewModels(syncedModels) {
        try {
            // Get models that were created in the last sync
            const result = await query(
                `SELECT model_name FROM ai_model_configs
                 WHERE model_name = ANY($1)
                 AND created_at >= NOW() - INTERVAL '1 hour'`,
                [syncedModels]
            );

            return result.rows.map(r => r.model_name);
        } catch (error) {
            logger.error('Failed to detect new models:', error);
            return [];
        }
    }

    /**
     * Create admin notification
     */
    async createNotification(type, message, severity) {
        try {
            await query(
                `INSERT INTO ai_model_notifications
                 (notification_type, message, severity)
                 VALUES ($1, $2, $3)`,
                [type, message, severity]
            );
        } catch (error) {
            logger.error('Failed to create notification:', error);
        }
    }

    /**
     * Check for deprecated models and notify
     */
    async checkDeprecatedModels() {
        try {
            const result = await query(
                `SELECT model_name, display_name
                 FROM ai_model_configs
                 WHERE deprecated = true
                 AND model_name IN (
                     SELECT DISTINCT model_name
                     FROM tool_model_preferences
                     WHERE preferred_model IS NOT NULL
                 )`
            );

            if (result.rows.length > 0) {
                const modelList = result.rows.map(r => r.display_name).join(', ');
                await this.createNotification(
                    'deprecated_model',
                    `Warning: Some tools are using deprecated models: ${modelList}`,
                    'warning'
                );
            }
        } catch (error) {
            logger.error('Failed to check deprecated models:', error);
        }
    }

    /**
     * Calculate next run time based on cron schedule
     */
    calculateNextRun(schedule) {
        // Simple calculation for daily schedule
        // For more complex schedules, use a cron parser library
        const now = new Date();
        const next = new Date();
        next.setDate(next.getDate() + 1);
        next.setHours(2, 0, 0, 0); // 2 AM

        if (next < now) {
            next.setDate(next.getDate() + 1);
        }

        this.nextRun = next;
    }

    /**
     * Manual trigger for sync (called from API)
     */
    async triggerManualSync(userId) {
        logger.info(`Manual sync triggered by user ${userId}`);

        // Update initiated_by in the sync
        const originalSync = this.runSync.bind(this);
        const result = await originalSync('manual');

        // Update the last sync record with user ID
        await query(
            `UPDATE ai_model_sync_history
             SET initiated_by = $1
             WHERE id = (SELECT MAX(id) FROM ai_model_sync_history)`,
            [userId]
        );

        return result;
    }

    /**
     * Get job status
     */
    getStatus() {
        return {
            isRunning: this.isRunning,
            lastRun: this.lastRun,
            nextRun: this.nextRun,
            isScheduled: this.cronJob !== null
        };
    }

    /**
     * Stop the cron job
     */
    stop() {
        if (this.cronJob) {
            this.cronJob.stop();
            this.cronJob = null;
            logger.info('Model sync job stopped');
        }
    }

    /**
     * Start the cron job
     */
    start() {
        if (this.cronJob) {
            this.cronJob.start();
            logger.info('Model sync job started');
        }
    }
}

// Export singleton instance
module.exports = new ModelSyncJob();