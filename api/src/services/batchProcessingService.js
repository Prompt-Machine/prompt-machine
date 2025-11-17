/**
 * Batch Processing Service
 *
 * Enables parallel processing of multiple inputs through the same tool.
 * Features:
 * - Configurable concurrency limits
 * - Progress tracking and real-time updates
 * - CSV/JSON import/export
 * - Partial success handling
 * - Result aggregation and analytics
 * - Pause/resume functionality
 *
 * @module batchProcessingService
 */

const { query, transaction } = require('../config/database');
const { logger } = require('../utils/logger');
const EventEmitter = require('events');

// Event emitter for real-time progress updates
const batchEmitter = new EventEmitter();

// Active batch processors
const activeProcessors = new Map();

/**
 * Create a new batch job
 *
 * @param {string} userId - User ID creating the batch
 * @param {Object} options - Batch configuration
 * @param {string} options.name - Batch job name
 * @param {string} options.projectId - Project/tool to execute
 * @param {Array} options.items - Array of input objects
 * @param {number} [options.concurrency] - Max parallel executions (default: 5)
 * @param {Object} [options.options] - Additional batch options
 * @returns {Promise<Object>} Created batch job
 */
async function createBatch(userId, options) {
    const {
        name,
        projectId,
        items,
        concurrency = 5,
        options: batchOptions = {}
    } = options;

    if (!Array.isArray(items) || items.length === 0) {
        throw new Error('Items array is required and must not be empty');
    }

    if (items.length > 10000) {
        throw new Error('Maximum batch size is 10,000 items');
    }

    if (concurrency < 1 || concurrency > 50) {
        throw new Error('Concurrency must be between 1 and 50');
    }

    try {
        // Verify project exists and user has access
        const projectResult = await query(
            'SELECT id FROM projects WHERE id = $1 AND user_id = $2',
            [projectId, userId]
        );

        if (projectResult.rows.length === 0) {
            throw new Error('Project not found or access denied');
        }

        const batchJob = await transaction(async (client) => {
            // Create batch job
            const jobResult = await client.query(
                `INSERT INTO batch_jobs (
                    user_id, project_id, name, total_items, concurrency,
                    status, options, created_at, updated_at
                ) VALUES ($1, $2, $3, $4, $5, 'pending', $6, NOW(), NOW())
                RETURNING *`,
                [userId, projectId, name, items.length, concurrency, JSON.stringify(batchOptions)]
            );

            const job = jobResult.rows[0];

            // Create batch items
            const itemValues = items.map((item, index) =>
                `('${job.id}', ${index + 1}, '${JSON.stringify(item).replace(/'/g, "''")}', 'pending', NOW())`
            ).join(',');

            await client.query(
                `INSERT INTO batch_items (batch_job_id, item_index, input_data, status, created_at)
                 VALUES ${itemValues}`
            );

            return job;
        });

        logger.info(`Batch job created: ${batchJob.id} - ${name} (${items.length} items)`);

        return batchJob;
    } catch (error) {
        logger.error('Error creating batch job:', error);
        throw error;
    }
}

/**
 * Start processing a batch job
 *
 * @param {string} batchJobId - Batch job ID
 * @param {string} userId - User ID (for authorization)
 * @returns {Promise<Object>} Processing result
 */
async function startBatch(batchJobId, userId) {
    // Verify ownership
    const jobResult = await query(
        'SELECT * FROM batch_jobs WHERE id = $1 AND user_id = $2',
        [batchJobId, userId]
    );

    if (jobResult.rows.length === 0) {
        throw new Error('Batch job not found');
    }

    const job = jobResult.rows[0];

    if (job.status === 'processing') {
        throw new Error('Batch job is already processing');
    }

    if (job.status === 'completed') {
        throw new Error('Batch job is already completed');
    }

    // Update status to processing
    await query(
        `UPDATE batch_jobs
         SET status = 'processing', started_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [batchJobId]
    );

    // Start processing in background
    processBatch(batchJobId).catch(error => {
        logger.error(`Batch processing error for ${batchJobId}:`, error);
    });

    return { message: 'Batch processing started', batchJobId };
}

/**
 * Process a batch job
 *
 * @param {string} batchJobId - Batch job ID
 */
async function processBatch(batchJobId) {
    try {
        // Get batch job details
        const jobResult = await query(
            'SELECT * FROM batch_jobs WHERE id = $1',
            [batchJobId]
        );

        if (jobResult.rows.length === 0) {
            throw new Error('Batch job not found');
        }

        const job = jobResult.rows[0];

        // Get pending items
        const itemsResult = await query(
            'SELECT * FROM batch_items WHERE batch_job_id = $1 AND status = $2 ORDER BY item_index',
            [batchJobId, 'pending']
        );

        const items = itemsResult.rows;
        const concurrency = job.concurrency || 5;

        logger.info(`Processing batch ${batchJobId}: ${items.length} items with concurrency ${concurrency}`);

        // Process items in parallel with concurrency limit
        const processor = new BatchProcessor(batchJobId, job.project_id, items, concurrency);
        activeProcessors.set(batchJobId, processor);

        await processor.process();

        // Mark job as completed
        await query(
            `UPDATE batch_jobs
             SET status = 'completed', completed_at = NOW(), updated_at = NOW()
             WHERE id = $1`,
            [batchJobId]
        );

        activeProcessors.delete(batchJobId);

        logger.info(`Batch processing completed: ${batchJobId}`);

        // Emit completion event
        batchEmitter.emit('batchCompleted', batchJobId);
    } catch (error) {
        logger.error(`Error processing batch ${batchJobId}:`, error);

        // Mark job as failed
        await query(
            `UPDATE batch_jobs
             SET status = 'failed', error = $1, updated_at = NOW()
             WHERE id = $2`,
            [error.message, batchJobId]
        );

        activeProcessors.delete(batchJobId);

        // Emit error event
        batchEmitter.emit('batchFailed', batchJobId, error);
    }
}

/**
 * Batch Processor class
 * Handles parallel processing with concurrency control
 */
class BatchProcessor {
    constructor(batchJobId, projectId, items, concurrency) {
        this.batchJobId = batchJobId;
        this.projectId = projectId;
        this.items = items;
        this.concurrency = concurrency;
        this.processed = 0;
        this.succeeded = 0;
        this.failed = 0;
        this.paused = false;
    }

    async process() {
        const chunks = this.chunkArray(this.items, this.concurrency);

        for (const chunk of chunks) {
            if (this.paused) {
                logger.info(`Batch ${this.batchJobId} paused at ${this.processed}/${this.items.length}`);
                break;
            }

            await Promise.all(chunk.map(item => this.processItem(item)));
        }
    }

    async processItem(item) {
        const startTime = Date.now();

        try {
            // Update item status to processing
            await query(
                'UPDATE batch_items SET status = $1, started_at = NOW() WHERE id = $2',
                ['processing', item.id]
            );

            // Parse input data
            const inputData = typeof item.input_data === 'string'
                ? JSON.parse(item.input_data)
                : item.input_data;

            // Execute tool
            const aiService = require('./aiService');
            const result = await aiService.executeTool(
                this.projectId,
                inputData,
                null, // sessionId
                { isBatch: true, batchJobId: this.batchJobId, batchItemId: item.id }
            );

            const duration = Date.now() - startTime;

            // Update item with result
            await query(
                `UPDATE batch_items
                 SET status = 'completed', result = $1, completed_at = NOW(), duration_ms = $2
                 WHERE id = $3`,
                [JSON.stringify(result), duration, item.id]
            );

            this.succeeded++;
            this.processed++;

            // Update batch job progress
            await this.updateProgress();

            logger.debug(`Batch item completed: ${item.id} (${this.processed}/${this.items.length})`);
        } catch (error) {
            const duration = Date.now() - startTime;

            // Update item with error
            await query(
                `UPDATE batch_items
                 SET status = 'failed', error = $1, completed_at = NOW(), duration_ms = $2
                 WHERE id = $3`,
                [error.message, duration, item.id]
            );

            this.failed++;
            this.processed++;

            // Update batch job progress
            await this.updateProgress();

            logger.error(`Batch item failed: ${item.id}`, error);
        }
    }

    async updateProgress() {
        await query(
            `UPDATE batch_jobs
             SET processed_items = $1, successful_items = $2, failed_items = $3, updated_at = NOW()
             WHERE id = $4`,
            [this.processed, this.succeeded, this.failed, this.batchJobId]
        );

        // Emit progress event
        batchEmitter.emit('batchProgress', {
            batchJobId: this.batchJobId,
            processed: this.processed,
            succeeded: this.succeeded,
            failed: this.failed,
            total: this.items.length,
            progress: (this.processed / this.items.length) * 100
        });
    }

    pause() {
        this.paused = true;
    }

    resume() {
        this.paused = false;
    }

    chunkArray(array, size) {
        const chunks = [];
        for (let i = 0; i < array.length; i += size) {
            chunks.push(array.slice(i, i + size));
        }
        return chunks;
    }
}

/**
 * Pause a batch job
 *
 * @param {string} batchJobId - Batch job ID
 * @param {string} userId - User ID (for authorization)
 */
async function pauseBatch(batchJobId, userId) {
    // Verify ownership
    const jobResult = await query(
        'SELECT id FROM batch_jobs WHERE id = $1 AND user_id = $2',
        [batchJobId, userId]
    );

    if (jobResult.rows.length === 0) {
        throw new Error('Batch job not found');
    }

    const processor = activeProcessors.get(batchJobId);
    if (processor) {
        processor.pause();
    }

    await query(
        'UPDATE batch_jobs SET status = $1, updated_at = NOW() WHERE id = $2',
        ['paused', batchJobId]
    );

    logger.info(`Batch paused: ${batchJobId}`);
}

/**
 * Resume a paused batch job
 *
 * @param {string} batchJobId - Batch job ID
 * @param {string} userId - User ID (for authorization)
 */
async function resumeBatch(batchJobId, userId) {
    // Verify ownership
    const jobResult = await query(
        'SELECT * FROM batch_jobs WHERE id = $1 AND user_id = $2',
        [batchJobId, userId]
    );

    if (jobResult.rows.length === 0) {
        throw new Error('Batch job not found');
    }

    const job = jobResult.rows[0];

    if (job.status !== 'paused') {
        throw new Error('Batch job is not paused');
    }

    const processor = activeProcessors.get(batchJobId);
    if (processor) {
        processor.resume();
    } else {
        // Restart processing
        await startBatch(batchJobId, userId);
    }

    logger.info(`Batch resumed: ${batchJobId}`);
}

/**
 * Cancel a batch job
 *
 * @param {string} batchJobId - Batch job ID
 * @param {string} userId - User ID (for authorization)
 */
async function cancelBatch(batchJobId, userId) {
    // Verify ownership
    const jobResult = await query(
        'SELECT id FROM batch_jobs WHERE id = $1 AND user_id = $2',
        [batchJobId, userId]
    );

    if (jobResult.rows.length === 0) {
        throw new Error('Batch job not found');
    }

    const processor = activeProcessors.get(batchJobId);
    if (processor) {
        processor.pause();
        activeProcessors.delete(batchJobId);
    }

    await query(
        'UPDATE batch_jobs SET status = $1, updated_at = NOW() WHERE id = $2',
        ['cancelled', batchJobId]
    );

    logger.info(`Batch cancelled: ${batchJobId}`);
}

/**
 * Get batch job details
 *
 * @param {string} batchJobId - Batch job ID
 * @param {string} userId - User ID (for authorization)
 * @returns {Promise<Object>} Batch job with items
 */
async function getBatchDetails(batchJobId, userId) {
    const jobResult = await query(
        'SELECT * FROM batch_jobs WHERE id = $1 AND user_id = $2',
        [batchJobId, userId]
    );

    if (jobResult.rows.length === 0) {
        throw new Error('Batch job not found');
    }

    const job = jobResult.rows[0];

    // Get items summary
    const itemsResult = await query(
        `SELECT
            status,
            COUNT(*) as count,
            AVG(duration_ms) as avg_duration
         FROM batch_items
         WHERE batch_job_id = $1
         GROUP BY status`,
        [batchJobId]
    );

    return {
        ...job,
        itemsSummary: itemsResult.rows
    };
}

/**
 * Get batch items with pagination
 *
 * @param {string} batchJobId - Batch job ID
 * @param {string} userId - User ID (for authorization)
 * @param {Object} options - Query options
 * @returns {Promise<Array>} Batch items
 */
async function getBatchItems(batchJobId, userId, options = {}) {
    // Verify ownership
    const jobResult = await query(
        'SELECT id FROM batch_jobs WHERE id = $1 AND user_id = $2',
        [batchJobId, userId]
    );

    if (jobResult.rows.length === 0) {
        throw new Error('Batch job not found');
    }

    const { status, limit = 100, offset = 0 } = options;

    let queryStr = 'SELECT * FROM batch_items WHERE batch_job_id = $1';
    const params = [batchJobId];

    if (status) {
        queryStr += ' AND status = $2';
        params.push(status);
    }

    queryStr += ` ORDER BY item_index LIMIT ${limit} OFFSET ${offset}`;

    const result = await query(queryStr, params);
    return result.rows;
}

/**
 * List user's batch jobs
 *
 * @param {string} userId - User ID
 * @param {Object} options - Query options
 * @returns {Promise<Array>} List of batch jobs
 */
async function listBatches(userId, options = {}) {
    const { status, projectId, limit = 50, offset = 0 } = options;

    let queryStr = 'SELECT * FROM batch_jobs WHERE user_id = $1';
    const params = [userId];
    let paramIndex = 2;

    if (status) {
        queryStr += ` AND status = $${paramIndex}`;
        params.push(status);
        paramIndex++;
    }

    if (projectId) {
        queryStr += ` AND project_id = $${paramIndex}`;
        params.push(projectId);
        paramIndex++;
    }

    queryStr += ` ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const result = await query(queryStr, params);
    return result.rows;
}

/**
 * Delete a batch job
 *
 * @param {string} batchJobId - Batch job ID
 * @param {string} userId - User ID (for authorization)
 */
async function deleteBatch(batchJobId, userId) {
    // Cancel if processing
    const processor = activeProcessors.get(batchJobId);
    if (processor) {
        processor.pause();
        activeProcessors.delete(batchJobId);
    }

    const result = await query(
        'DELETE FROM batch_jobs WHERE id = $1 AND user_id = $2 RETURNING *',
        [batchJobId, userId]
    );

    if (result.rows.length === 0) {
        throw new Error('Batch job not found');
    }

    logger.info(`Batch job deleted: ${batchJobId}`);
}

/**
 * Export batch results to JSON
 *
 * @param {string} batchJobId - Batch job ID
 * @param {string} userId - User ID (for authorization)
 * @returns {Promise<Array>} Results array
 */
async function exportResults(batchJobId, userId) {
    // Verify ownership
    const jobResult = await query(
        'SELECT id FROM batch_jobs WHERE id = $1 AND user_id = $2',
        [batchJobId, userId]
    );

    if (jobResult.rows.length === 0) {
        throw new Error('Batch job not found');
    }

    const itemsResult = await query(
        `SELECT item_index, input_data, result, error, status, duration_ms
         FROM batch_items
         WHERE batch_job_id = $1
         ORDER BY item_index`,
        [batchJobId]
    );

    return itemsResult.rows.map(item => ({
        index: item.item_index,
        input: typeof item.input_data === 'string' ? JSON.parse(item.input_data) : item.input_data,
        result: item.result ? (typeof item.result === 'string' ? JSON.parse(item.result) : item.result) : null,
        error: item.error,
        status: item.status,
        durationMs: item.duration_ms
    }));
}

/**
 * Get batch statistics
 *
 * @param {string} batchJobId - Batch job ID
 * @param {string} userId - User ID (for authorization)
 * @returns {Promise<Object>} Batch statistics
 */
async function getBatchStats(batchJobId, userId) {
    // Verify ownership
    const jobResult = await query(
        'SELECT * FROM batch_jobs WHERE id = $1 AND user_id = $2',
        [batchJobId, userId]
    );

    if (jobResult.rows.length === 0) {
        throw new Error('Batch job not found');
    }

    const job = jobResult.rows[0];

    const statsResult = await query(
        `SELECT
            COUNT(*) as total,
            COUNT(*) FILTER (WHERE status = 'completed') as completed,
            COUNT(*) FILTER (WHERE status = 'failed') as failed,
            COUNT(*) FILTER (WHERE status = 'pending') as pending,
            COUNT(*) FILTER (WHERE status = 'processing') as processing,
            AVG(duration_ms) FILTER (WHERE status = 'completed') as avg_duration,
            MAX(duration_ms) as max_duration,
            MIN(duration_ms) FILTER (WHERE duration_ms > 0) as min_duration,
            SUM(duration_ms) as total_duration
         FROM batch_items
         WHERE batch_job_id = $1`,
        [batchJobId]
    );

    const stats = statsResult.rows[0];

    const progress = job.total_items > 0
        ? ((stats.completed + stats.failed) / job.total_items) * 100
        : 0;

    const successRate = (stats.completed + stats.failed) > 0
        ? (stats.completed / (stats.completed + stats.failed)) * 100
        : 0;

    return {
        batchJobId,
        name: job.name,
        status: job.status,
        progress: Math.round(progress * 100) / 100,
        successRate: Math.round(successRate * 100) / 100,
        ...stats,
        createdAt: job.created_at,
        startedAt: job.started_at,
        completedAt: job.completed_at
    };
}

/**
 * Retry failed items in a batch
 *
 * @param {string} batchJobId - Batch job ID
 * @param {string} userId - User ID (for authorization)
 * @returns {Promise<Object>} Retry result
 */
async function retryFailedItems(batchJobId, userId) {
    // Verify ownership
    const jobResult = await query(
        'SELECT * FROM batch_jobs WHERE id = $1 AND user_id = $2',
        [batchJobId, userId]
    );

    if (jobResult.rows.length === 0) {
        throw new Error('Batch job not found');
    }

    // Reset failed items to pending
    const result = await query(
        `UPDATE batch_items
         SET status = 'pending', error = NULL, started_at = NULL, completed_at = NULL, duration_ms = NULL
         WHERE batch_job_id = $1 AND status = 'failed'
         RETURNING id`,
        [batchJobId]
    );

    const retriedCount = result.rows.length;

    if (retriedCount > 0) {
        // Update batch job status and counts
        await query(
            `UPDATE batch_jobs
             SET status = 'processing',
                 failed_items = failed_items - $1,
                 processed_items = processed_items - $1,
                 updated_at = NOW()
             WHERE id = $2`,
            [retriedCount, batchJobId]
        );

        // Restart processing
        processBatch(batchJobId).catch(error => {
            logger.error(`Error retrying batch ${batchJobId}:`, error);
        });
    }

    return { retriedCount };
}

module.exports = {
    createBatch,
    startBatch,
    pauseBatch,
    resumeBatch,
    cancelBatch,
    getBatchDetails,
    getBatchItems,
    listBatches,
    deleteBatch,
    exportResults,
    getBatchStats,
    retryFailedItems,
    batchEmitter
};
