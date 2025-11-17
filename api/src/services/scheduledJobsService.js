/**
 * Scheduled Jobs Service
 *
 * Enables cron-style automation for AI tools.
 * Supports:
 * - Cron expression scheduling
 * - Tool execution automation
 * - Retry logic with exponential backoff
 * - Webhook/email notifications
 * - Execution history tracking
 *
 * @module scheduledJobsService
 */

const { query, transaction } = require('../config/database');
const { logger } = require('../utils/logger');
const cron = require('node-cron');
const axios = require('axios');

// In-memory job registry for active cron jobs
const activeJobs = new Map();

/**
 * Create a new scheduled job
 *
 * @param {string} userId - User ID creating the job
 * @param {Object} options - Job configuration
 * @param {string} options.name - Job name
 * @param {string} options.cronExpression - Cron expression (e.g., "0 9 * * *")
 * @param {string} options.jobType - 'tool_execution' | 'webhook' | 'email'
 * @param {Object} options.config - Job-specific configuration
 * @param {string} [options.timezone] - Timezone (default: UTC)
 * @param {number} [options.maxRetries] - Maximum retry attempts (default: 3)
 * @param {string} [options.notificationEmail] - Email for notifications
 * @param {string} [options.webhookUrl] - Webhook URL for notifications
 * @returns {Promise<Object>} Created job
 */
async function createJob(userId, options) {
    const {
        name,
        cronExpression,
        jobType,
        config,
        timezone = 'UTC',
        maxRetries = 3,
        notificationEmail,
        webhookUrl
    } = options;

    // Validate cron expression
    if (!cron.validate(cronExpression)) {
        throw new Error('Invalid cron expression');
    }

    // Validate job type
    const validTypes = ['tool_execution', 'webhook', 'email'];
    if (!validTypes.includes(jobType)) {
        throw new Error(`Invalid job type. Must be one of: ${validTypes.join(', ')}`);
    }

    // Validate config based on job type
    if (jobType === 'tool_execution' && !config.projectId) {
        throw new Error('Tool execution jobs require projectId in config');
    }

    if (jobType === 'webhook' && !config.url) {
        throw new Error('Webhook jobs require url in config');
    }

    if (jobType === 'email' && (!config.to || !config.subject)) {
        throw new Error('Email jobs require to and subject in config');
    }

    try {
        const result = await query(
            `INSERT INTO scheduled_jobs (
                user_id, name, cron_expression, job_type, config,
                timezone, max_retries, notification_email, webhook_url,
                is_active, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, NOW(), NOW())
            RETURNING *`,
            [
                userId,
                name,
                cronExpression,
                jobType,
                JSON.stringify(config),
                timezone,
                maxRetries,
                notificationEmail,
                webhookUrl
            ]
        );

        const job = result.rows[0];

        // Start the cron job
        await startCronJob(job);

        logger.info(`Scheduled job created: ${job.id} - ${name}`);

        return job;
    } catch (error) {
        logger.error('Error creating scheduled job:', error);
        throw error;
    }
}

/**
 * Start a cron job
 *
 * @param {Object} job - Job configuration from database
 */
async function startCronJob(job) {
    // Don't start if already running or inactive
    if (activeJobs.has(job.id) || !job.is_active) {
        return;
    }

    try {
        const task = cron.schedule(
            job.cron_expression,
            async () => {
                await executeJob(job.id);
            },
            {
                scheduled: true,
                timezone: job.timezone || 'UTC'
            }
        );

        activeJobs.set(job.id, task);
        logger.info(`Cron job started: ${job.id} - ${job.name}`);
    } catch (error) {
        logger.error(`Error starting cron job ${job.id}:`, error);
        throw error;
    }
}

/**
 * Execute a scheduled job
 *
 * @param {string} jobId - Job ID to execute
 * @returns {Promise<Object>} Execution result
 */
async function executeJob(jobId) {
    const startTime = new Date();
    let executionId;
    let status = 'failed';
    let result = null;
    let error = null;

    try {
        // Get job details
        const jobResult = await query(
            'SELECT * FROM scheduled_jobs WHERE id = $1',
            [jobId]
        );

        if (jobResult.rows.length === 0) {
            throw new Error('Job not found');
        }

        const job = jobResult.rows[0];
        const config = typeof job.config === 'string' ? JSON.parse(job.config) : job.config;

        // Create execution record
        const execResult = await query(
            `INSERT INTO job_executions (
                job_id, status, started_at
            ) VALUES ($1, 'running', $2)
            RETURNING id`,
            [jobId, startTime]
        );

        executionId = execResult.rows[0].id;

        // Execute based on job type
        switch (job.job_type) {
            case 'tool_execution':
                result = await executeToolJob(config);
                break;
            case 'webhook':
                result = await executeWebhookJob(config);
                break;
            case 'email':
                result = await executeEmailJob(config);
                break;
            default:
                throw new Error(`Unknown job type: ${job.job_type}`);
        }

        status = 'completed';

        // Update last run time
        await query(
            'UPDATE scheduled_jobs SET last_run_at = NOW(), updated_at = NOW() WHERE id = $1',
            [jobId]
        );

        logger.info(`Job executed successfully: ${jobId}`);
    } catch (err) {
        error = err.message;
        logger.error(`Job execution failed: ${jobId}`, err);

        // Check if we should retry
        if (executionId) {
            const retryResult = await query(
                `SELECT retry_count, j.max_retries
                 FROM job_executions e
                 JOIN scheduled_jobs j ON e.job_id = j.id
                 WHERE e.id = $1`,
                [executionId]
            );

            const { retry_count, max_retries } = retryResult.rows[0];

            if (retry_count < max_retries) {
                // Schedule retry with exponential backoff
                const retryDelay = Math.pow(2, retry_count) * 1000; // 2^n seconds
                setTimeout(() => {
                    retryJobExecution(executionId, jobId);
                }, retryDelay);

                status = 'retry_scheduled';
                logger.info(`Job retry scheduled: ${jobId} (attempt ${retry_count + 1}/${max_retries})`);
            }
        }
    } finally {
        const endTime = new Date();
        const duration = endTime - startTime;

        // Update execution record
        if (executionId) {
            await query(
                `UPDATE job_executions
                 SET status = $1, result = $2, error = $3, completed_at = $4, duration_ms = $5
                 WHERE id = $6`,
                [status, JSON.stringify(result), error, endTime, duration, executionId]
            );
        }

        // Send notifications if configured
        if (status === 'failed') {
            await sendJobNotification(jobId, executionId, status, error);
        }
    }

    return {
        executionId,
        status,
        result,
        error,
        duration: new Date() - startTime
    };
}

/**
 * Retry a failed job execution
 *
 * @param {string} executionId - Execution ID to retry
 * @param {string} jobId - Job ID
 */
async function retryJobExecution(executionId, jobId) {
    try {
        await query(
            `UPDATE job_executions
             SET retry_count = retry_count + 1, status = 'running', started_at = NOW()
             WHERE id = $1`,
            [executionId]
        );

        await executeJob(jobId);
    } catch (error) {
        logger.error(`Retry failed for execution ${executionId}:`, error);
    }
}

/**
 * Execute a tool automation job
 *
 * @param {Object} config - Tool execution configuration
 * @returns {Promise<Object>} Execution result
 */
async function executeToolJob(config) {
    const { projectId, inputs = {} } = config;

    // Get project details
    const projectResult = await query(
        'SELECT * FROM projects WHERE id = $1',
        [projectId]
    );

    if (projectResult.rows.length === 0) {
        throw new Error('Project not found');
    }

    const project = projectResult.rows[0];

    // Build prompt with inputs
    let prompt = project.prompt_template;
    Object.keys(inputs).forEach(key => {
        const regex = new RegExp(`{{${key}}}`, 'g');
        prompt = prompt.replace(regex, inputs[key]);
    });

    // Execute with AI service
    const aiService = require('./aiService');
    const result = await aiService.executeTool(
        projectId,
        inputs,
        null, // sessionId
        { isScheduled: true }
    );

    return result;
}

/**
 * Execute a webhook job
 *
 * @param {Object} config - Webhook configuration
 * @returns {Promise<Object>} Webhook response
 */
async function executeWebhookJob(config) {
    const { url, method = 'POST', headers = {}, body = {} } = config;

    const response = await axios({
        url,
        method,
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Prompt-Machine-Scheduler/1.0',
            ...headers
        },
        data: body,
        timeout: 30000
    });

    return {
        status: response.status,
        data: response.data
    };
}

/**
 * Execute an email job
 *
 * @param {Object} config - Email configuration
 * @returns {Promise<Object>} Email send result
 */
async function executeEmailJob(config) {
    const { to, subject, body, html } = config;

    const emailService = require('./emailService');
    const result = await emailService.sendEmail({
        to,
        subject,
        text: body,
        html: html || body
    });

    return result;
}

/**
 * Send job notification
 *
 * @param {string} jobId - Job ID
 * @param {string} executionId - Execution ID
 * @param {string} status - Execution status
 * @param {string} error - Error message if failed
 */
async function sendJobNotification(jobId, executionId, status, error) {
    try {
        const jobResult = await query(
            'SELECT * FROM scheduled_jobs WHERE id = $1',
            [jobId]
        );

        if (jobResult.rows.length === 0) return;

        const job = jobResult.rows[0];

        // Send webhook notification
        if (job.webhook_url) {
            await axios.post(job.webhook_url, {
                jobId,
                executionId,
                jobName: job.name,
                status,
                error,
                timestamp: new Date().toISOString()
            }).catch(err => {
                logger.error(`Failed to send webhook notification for job ${jobId}:`, err);
            });
        }

        // Send email notification
        if (job.notification_email) {
            const emailService = require('./emailService');
            await emailService.sendEmail({
                to: job.notification_email,
                subject: `Scheduled Job ${status === 'failed' ? 'Failed' : 'Completed'}: ${job.name}`,
                text: `
Job: ${job.name}
Status: ${status}
Execution ID: ${executionId}
${error ? `Error: ${error}` : ''}
Time: ${new Date().toISOString()}
                `.trim()
            }).catch(err => {
                logger.error(`Failed to send email notification for job ${jobId}:`, err);
            });
        }
    } catch (error) {
        logger.error(`Error sending job notification for ${jobId}:`, error);
    }
}

/**
 * List user's scheduled jobs
 *
 * @param {string} userId - User ID
 * @param {Object} options - Query options
 * @returns {Promise<Array>} List of jobs
 */
async function listJobs(userId, options = {}) {
    const { isActive, jobType, limit = 50, offset = 0 } = options;

    let queryStr = 'SELECT * FROM scheduled_jobs WHERE user_id = $1';
    const params = [userId];
    let paramIndex = 2;

    if (isActive !== undefined) {
        queryStr += ` AND is_active = $${paramIndex}`;
        params.push(isActive);
        paramIndex++;
    }

    if (jobType) {
        queryStr += ` AND job_type = $${paramIndex}`;
        params.push(jobType);
        paramIndex++;
    }

    queryStr += ` ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const result = await query(queryStr, params);
    return result.rows;
}

/**
 * Get job details with execution history
 *
 * @param {string} jobId - Job ID
 * @param {string} userId - User ID (for authorization)
 * @returns {Promise<Object>} Job details with executions
 */
async function getJobDetails(jobId, userId) {
    const jobResult = await query(
        'SELECT * FROM scheduled_jobs WHERE id = $1 AND user_id = $2',
        [jobId, userId]
    );

    if (jobResult.rows.length === 0) {
        throw new Error('Job not found');
    }

    const job = jobResult.rows[0];

    // Get recent executions
    const executionsResult = await query(
        `SELECT * FROM job_executions
         WHERE job_id = $1
         ORDER BY started_at DESC
         LIMIT 10`,
        [jobId]
    );

    return {
        ...job,
        executions: executionsResult.rows
    };
}

/**
 * Update a scheduled job
 *
 * @param {string} jobId - Job ID
 * @param {string} userId - User ID (for authorization)
 * @param {Object} updates - Fields to update
 * @returns {Promise<Object>} Updated job
 */
async function updateJob(jobId, userId, updates) {
    const {
        name,
        cronExpression,
        config,
        timezone,
        maxRetries,
        notificationEmail,
        webhookUrl,
        isActive
    } = updates;

    // Validate cron expression if provided
    if (cronExpression && !cron.validate(cronExpression)) {
        throw new Error('Invalid cron expression');
    }

    const fields = [];
    const values = [];
    let paramIndex = 1;

    if (name) {
        fields.push(`name = $${paramIndex}`);
        values.push(name);
        paramIndex++;
    }

    if (cronExpression) {
        fields.push(`cron_expression = $${paramIndex}`);
        values.push(cronExpression);
        paramIndex++;
    }

    if (config) {
        fields.push(`config = $${paramIndex}`);
        values.push(JSON.stringify(config));
        paramIndex++;
    }

    if (timezone) {
        fields.push(`timezone = $${paramIndex}`);
        values.push(timezone);
        paramIndex++;
    }

    if (maxRetries !== undefined) {
        fields.push(`max_retries = $${paramIndex}`);
        values.push(maxRetries);
        paramIndex++;
    }

    if (notificationEmail !== undefined) {
        fields.push(`notification_email = $${paramIndex}`);
        values.push(notificationEmail);
        paramIndex++;
    }

    if (webhookUrl !== undefined) {
        fields.push(`webhook_url = $${paramIndex}`);
        values.push(webhookUrl);
        paramIndex++;
    }

    if (isActive !== undefined) {
        fields.push(`is_active = $${paramIndex}`);
        values.push(isActive);
        paramIndex++;
    }

    if (fields.length === 0) {
        throw new Error('No fields to update');
    }

    fields.push(`updated_at = NOW()`);
    values.push(jobId, userId);

    const result = await query(
        `UPDATE scheduled_jobs
         SET ${fields.join(', ')}
         WHERE id = $${paramIndex} AND user_id = $${paramIndex + 1}
         RETURNING *`,
        values
    );

    if (result.rows.length === 0) {
        throw new Error('Job not found');
    }

    const job = result.rows[0];

    // Restart cron job if active and schedule changed
    if (isActive && (cronExpression || timezone)) {
        await stopCronJob(jobId);
        await startCronJob(job);
    } else if (isActive === false) {
        await stopCronJob(jobId);
    } else if (isActive === true) {
        await startCronJob(job);
    }

    return job;
}

/**
 * Stop a cron job
 *
 * @param {string} jobId - Job ID
 */
async function stopCronJob(jobId) {
    if (activeJobs.has(jobId)) {
        const task = activeJobs.get(jobId);
        task.stop();
        activeJobs.delete(jobId);
        logger.info(`Cron job stopped: ${jobId}`);
    }
}

/**
 * Delete a scheduled job
 *
 * @param {string} jobId - Job ID
 * @param {string} userId - User ID (for authorization)
 */
async function deleteJob(jobId, userId) {
    await stopCronJob(jobId);

    const result = await query(
        'DELETE FROM scheduled_jobs WHERE id = $1 AND user_id = $2 RETURNING *',
        [jobId, userId]
    );

    if (result.rows.length === 0) {
        throw new Error('Job not found');
    }

    logger.info(`Scheduled job deleted: ${jobId}`);
}

/**
 * Initialize scheduler - load and start all active jobs
 */
async function initializeScheduler() {
    try {
        const result = await query(
            'SELECT * FROM scheduled_jobs WHERE is_active = true'
        );

        for (const job of result.rows) {
            await startCronJob(job);
        }

        logger.info(`Scheduler initialized with ${result.rows.length} active jobs`);
    } catch (error) {
        logger.error('Error initializing scheduler:', error);
        throw error;
    }
}

/**
 * Shutdown scheduler - stop all active jobs
 */
async function shutdownScheduler() {
    for (const [jobId, task] of activeJobs.entries()) {
        task.stop();
        logger.info(`Stopped job: ${jobId}`);
    }
    activeJobs.clear();
    logger.info('Scheduler shutdown complete');
}

/**
 * Get execution statistics
 *
 * @param {string} jobId - Job ID
 * @param {string} userId - User ID (for authorization)
 * @param {Object} dateRange - Date range for stats
 * @returns {Promise<Object>} Execution statistics
 */
async function getExecutionStats(jobId, userId, dateRange = {}) {
    const { startDate, endDate } = dateRange;

    // Verify ownership
    const jobResult = await query(
        'SELECT id FROM scheduled_jobs WHERE id = $1 AND user_id = $2',
        [jobId, userId]
    );

    if (jobResult.rows.length === 0) {
        throw new Error('Job not found');
    }

    let dateFilter = '';
    const params = [jobId];

    if (startDate) {
        dateFilter += ' AND started_at >= $2';
        params.push(startDate);
    }

    if (endDate) {
        const paramIndex = params.length + 1;
        dateFilter += ` AND started_at <= $${paramIndex}`;
        params.push(endDate);
    }

    const result = await query(
        `SELECT
            COUNT(*) as total_executions,
            COUNT(*) FILTER (WHERE status = 'completed') as successful,
            COUNT(*) FILTER (WHERE status = 'failed') as failed,
            COUNT(*) FILTER (WHERE status = 'retry_scheduled') as retried,
            AVG(duration_ms) as avg_duration_ms,
            MAX(duration_ms) as max_duration_ms,
            MIN(duration_ms) as min_duration_ms
         FROM job_executions
         WHERE job_id = $1 ${dateFilter}`,
        params
    );

    return result.rows[0];
}

module.exports = {
    createJob,
    executeJob,
    listJobs,
    getJobDetails,
    updateJob,
    deleteJob,
    initializeScheduler,
    shutdownScheduler,
    getExecutionStats,
    // Internal exports for testing
    _startCronJob: startCronJob,
    _stopCronJob: stopCronJob
};
