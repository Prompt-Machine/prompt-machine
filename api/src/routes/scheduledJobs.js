/**
 * Scheduled Jobs Routes
 *
 * Manages cron-style automation for AI tools.
 *
 * @module routes/scheduledJobs
 */

const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const scheduledJobsService = require('../services/scheduledJobsService');
const logger = require('../utils/logger');

/**
 * Create a new scheduled job
 * POST /api/scheduled-jobs
 */
router.post('/', authenticate, async (req, res) => {
    try {
        const {
            name,
            cronExpression,
            jobType,
            config,
            timezone,
            maxRetries,
            notificationEmail,
            webhookUrl
        } = req.body;

        if (!name || !cronExpression || !jobType || !config) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'name, cronExpression, jobType, and config are required'
            });
        }

        const job = await scheduledJobsService.createJob(req.user.id, {
            name,
            cronExpression,
            jobType,
            config,
            timezone,
            maxRetries,
            notificationEmail,
            webhookUrl
        });

        res.json({
            success: true,
            data: job,
            message: 'Scheduled job created successfully'
        });
    } catch (error) {
        logger.error('Error creating scheduled job:', error);
        res.status(400).json({
            success: false,
            error: 'Bad request',
            message: error.message
        });
    }
});

/**
 * List user's scheduled jobs
 * GET /api/scheduled-jobs
 */
router.get('/', authenticate, async (req, res) => {
    try {
        const { isActive, jobType, limit, offset } = req.query;

        const options = {};
        if (isActive !== undefined) options.isActive = isActive === 'true';
        if (jobType) options.jobType = jobType;
        if (limit) options.limit = parseInt(limit);
        if (offset) options.offset = parseInt(offset);

        const jobs = await scheduledJobsService.listJobs(req.user.id, options);

        res.json({
            success: true,
            data: jobs
        });
    } catch (error) {
        logger.error('Error listing scheduled jobs:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Get job details with execution history
 * GET /api/scheduled-jobs/:jobId
 */
router.get('/:jobId', authenticate, async (req, res) => {
    try {
        const { jobId } = req.params;

        const job = await scheduledJobsService.getJobDetails(jobId, req.user.id);

        res.json({
            success: true,
            data: job
        });
    } catch (error) {
        logger.error('Error getting job details:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Update a scheduled job
 * PUT /api/scheduled-jobs/:jobId
 */
router.put('/:jobId', authenticate, async (req, res) => {
    try {
        const { jobId } = req.params;
        const updates = req.body;

        const job = await scheduledJobsService.updateJob(jobId, req.user.id, updates);

        res.json({
            success: true,
            data: job,
            message: 'Scheduled job updated successfully'
        });
    } catch (error) {
        logger.error('Error updating scheduled job:', error);
        res.status(error.message.includes('not found') ? 404 : 400).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Bad request',
            message: error.message
        });
    }
});

/**
 * Delete a scheduled job
 * DELETE /api/scheduled-jobs/:jobId
 */
router.delete('/:jobId', authenticate, async (req, res) => {
    try {
        const { jobId } = req.params;

        await scheduledJobsService.deleteJob(jobId, req.user.id);

        res.json({
            success: true,
            message: 'Scheduled job deleted successfully'
        });
    } catch (error) {
        logger.error('Error deleting scheduled job:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Execute a job manually
 * POST /api/scheduled-jobs/:jobId/execute
 */
router.post('/:jobId/execute', authenticate, async (req, res) => {
    try {
        const { jobId } = req.params;

        // Verify ownership first
        await scheduledJobsService.getJobDetails(jobId, req.user.id);

        // Execute job
        const result = await scheduledJobsService.executeJob(jobId);

        res.json({
            success: true,
            data: result,
            message: 'Job executed successfully'
        });
    } catch (error) {
        logger.error('Error executing job:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Get job execution statistics
 * GET /api/scheduled-jobs/:jobId/stats
 */
router.get('/:jobId/stats', authenticate, async (req, res) => {
    try {
        const { jobId } = req.params;
        const { startDate, endDate } = req.query;

        const dateRange = {};
        if (startDate) dateRange.startDate = new Date(startDate);
        if (endDate) dateRange.endDate = new Date(endDate);

        const stats = await scheduledJobsService.getExecutionStats(
            jobId,
            req.user.id,
            dateRange
        );

        res.json({
            success: true,
            data: stats
        });
    } catch (error) {
        logger.error('Error getting job stats:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

module.exports = router;
