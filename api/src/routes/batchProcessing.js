/**
 * Batch Processing Routes
 *
 * Manages parallel processing of multiple inputs through AI tools.
 *
 * @module routes/batchProcessing
 */

const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const batchProcessingService = require('../services/batchProcessingService');
const logger = require('../utils/logger');

/**
 * Create a new batch job
 * POST /api/batch
 */
router.post('/', authenticate, async (req, res) => {
    try {
        const { name, projectId, items, concurrency, options } = req.body;

        if (!name || !projectId || !items) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'name, projectId, and items are required'
            });
        }

        const batch = await batchProcessingService.createBatch(req.user.id, {
            name,
            projectId,
            items,
            concurrency,
            options
        });

        res.json({
            success: true,
            data: batch,
            message: 'Batch job created successfully'
        });
    } catch (error) {
        logger.error('Error creating batch job:', error);
        res.status(400).json({
            success: false,
            error: 'Bad request',
            message: error.message
        });
    }
});

/**
 * Start processing a batch job
 * POST /api/batch/:batchId/start
 */
router.post('/:batchId/start', authenticate, async (req, res) => {
    try {
        const { batchId } = req.params;

        const result = await batchProcessingService.startBatch(batchId, req.user.id);

        res.json({
            success: true,
            data: result
        });
    } catch (error) {
        logger.error('Error starting batch:', error);
        res.status(error.message.includes('not found') ? 404 : 400).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Bad request',
            message: error.message
        });
    }
});

/**
 * Pause a batch job
 * POST /api/batch/:batchId/pause
 */
router.post('/:batchId/pause', authenticate, async (req, res) => {
    try {
        const { batchId } = req.params;

        await batchProcessingService.pauseBatch(batchId, req.user.id);

        res.json({
            success: true,
            message: 'Batch paused successfully'
        });
    } catch (error) {
        logger.error('Error pausing batch:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Resume a paused batch job
 * POST /api/batch/:batchId/resume
 */
router.post('/:batchId/resume', authenticate, async (req, res) => {
    try {
        const { batchId } = req.params;

        await batchProcessingService.resumeBatch(batchId, req.user.id);

        res.json({
            success: true,
            message: 'Batch resumed successfully'
        });
    } catch (error) {
        logger.error('Error resuming batch:', error);
        res.status(error.message.includes('not found') ? 404 : 400).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Bad request',
            message: error.message
        });
    }
});

/**
 * Cancel a batch job
 * POST /api/batch/:batchId/cancel
 */
router.post('/:batchId/cancel', authenticate, async (req, res) => {
    try {
        const { batchId } = req.params;

        await batchProcessingService.cancelBatch(batchId, req.user.id);

        res.json({
            success: true,
            message: 'Batch cancelled successfully'
        });
    } catch (error) {
        logger.error('Error cancelling batch:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

/**
 * List user's batch jobs
 * GET /api/batch
 */
router.get('/', authenticate, async (req, res) => {
    try {
        const { status, projectId, limit, offset } = req.query;

        const options = {};
        if (status) options.status = status;
        if (projectId) options.projectId = projectId;
        if (limit) options.limit = parseInt(limit);
        if (offset) options.offset = parseInt(offset);

        const batches = await batchProcessingService.listBatches(req.user.id, options);

        res.json({
            success: true,
            data: batches
        });
    } catch (error) {
        logger.error('Error listing batches:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Get batch job details
 * GET /api/batch/:batchId
 */
router.get('/:batchId', authenticate, async (req, res) => {
    try {
        const { batchId } = req.params;

        const batch = await batchProcessingService.getBatchDetails(batchId, req.user.id);

        res.json({
            success: true,
            data: batch
        });
    } catch (error) {
        logger.error('Error getting batch details:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Get batch items with pagination
 * GET /api/batch/:batchId/items
 */
router.get('/:batchId/items', authenticate, async (req, res) => {
    try {
        const { batchId } = req.params;
        const { status, limit, offset } = req.query;

        const options = {};
        if (status) options.status = status;
        if (limit) options.limit = parseInt(limit);
        if (offset) options.offset = parseInt(offset);

        const items = await batchProcessingService.getBatchItems(
            batchId,
            req.user.id,
            options
        );

        res.json({
            success: true,
            data: items
        });
    } catch (error) {
        logger.error('Error getting batch items:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Get batch statistics
 * GET /api/batch/:batchId/stats
 */
router.get('/:batchId/stats', authenticate, async (req, res) => {
    try {
        const { batchId } = req.params;

        const stats = await batchProcessingService.getBatchStats(batchId, req.user.id);

        res.json({
            success: true,
            data: stats
        });
    } catch (error) {
        logger.error('Error getting batch stats:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Export batch results
 * GET /api/batch/:batchId/export
 */
router.get('/:batchId/export', authenticate, async (req, res) => {
    try {
        const { batchId } = req.params;
        const { format = 'json' } = req.query;

        const results = await batchProcessingService.exportResults(batchId, req.user.id);

        if (format === 'csv') {
            // Convert to CSV
            const csv = convertToCSV(results);
            res.setHeader('Content-Type', 'text/csv');
            res.setHeader('Content-Disposition', `attachment; filename="batch-${batchId}.csv"`);
            res.send(csv);
        } else {
            // Return JSON
            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Content-Disposition', `attachment; filename="batch-${batchId}.json"`);
            res.json({
                success: true,
                data: results
            });
        }
    } catch (error) {
        logger.error('Error exporting batch results:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Retry failed items
 * POST /api/batch/:batchId/retry
 */
router.post('/:batchId/retry', authenticate, async (req, res) => {
    try {
        const { batchId } = req.params;

        const result = await batchProcessingService.retryFailedItems(batchId, req.user.id);

        res.json({
            success: true,
            data: result,
            message: `Retrying ${result.retriedCount} failed items`
        });
    } catch (error) {
        logger.error('Error retrying batch items:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Delete a batch job
 * DELETE /api/batch/:batchId
 */
router.delete('/:batchId', authenticate, async (req, res) => {
    try {
        const { batchId } = req.params;

        await batchProcessingService.deleteBatch(batchId, req.user.id);

        res.json({
            success: true,
            message: 'Batch deleted successfully'
        });
    } catch (error) {
        logger.error('Error deleting batch:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Helper function to convert results to CSV
 */
function convertToCSV(results) {
    if (results.length === 0) {
        return '';
    }

    // Get all unique keys from input and result objects
    const inputKeys = new Set();
    const resultKeys = new Set();

    results.forEach(item => {
        if (item.input) {
            Object.keys(item.input).forEach(key => inputKeys.add(key));
        }
        if (item.result && item.result.response) {
            resultKeys.add('response');
        }
    });

    // Build header
    const headers = [
        'index',
        'status',
        ...Array.from(inputKeys).map(k => `input_${k}`),
        ...Array.from(resultKeys).map(k => `result_${k}`),
        'error',
        'duration_ms'
    ];

    // Build rows
    const rows = results.map(item => {
        const row = [
            item.index,
            item.status,
            ...Array.from(inputKeys).map(k => escapeCSV(item.input?.[k] || '')),
            ...Array.from(resultKeys).map(k => escapeCSV(item.result?.[k] || '')),
            escapeCSV(item.error || ''),
            item.durationMs || ''
        ];
        return row.join(',');
    });

    return [headers.join(','), ...rows].join('\n');
}

/**
 * Escape CSV values
 */
function escapeCSV(value) {
    if (value === null || value === undefined) {
        return '';
    }

    const str = String(value);

    // If value contains comma, quote, or newline, wrap in quotes and escape quotes
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
    }

    return str;
}

module.exports = router;
