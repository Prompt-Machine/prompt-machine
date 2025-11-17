/**
 * Workflow Engine Service
 *
 * Enables tool chaining where one tool's output becomes the next tool's input
 * Supports conditional logic, error handling, and execution tracking
 */

const { query, transaction } = require('../config/database');
const { logger } = require('../utils/logger');
const aiService = require('./aiService');

/**
 * Create a new workflow
 */
async function createWorkflow({ userId, name, description, steps, settings = {} }) {
    try {
        // Validate workflow structure
        const validation = validateWorkflowSteps(steps);
        if (!validation.valid) {
            throw new Error(`Invalid workflow: ${validation.error}`);
        }

        const result = await query(
            `INSERT INTO tool_workflows
            (user_id, name, description, steps, settings, is_active, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
            RETURNING *`,
            [userId, name, description, JSON.stringify(steps), JSON.stringify(settings), true]
        );

        logger.info(`Workflow created: ${result.rows[0].id} by user ${userId}`);
        return result.rows[0];
    } catch (error) {
        logger.error('Failed to create workflow:', error);
        throw error;
    }
}

/**
 * Update an existing workflow
 */
async function updateWorkflow({ workflowId, userId, name, description, steps, settings, isActive }) {
    try {
        // Validate workflow structure if steps provided
        if (steps) {
            const validation = validateWorkflowSteps(steps);
            if (!validation.valid) {
                throw new Error(`Invalid workflow: ${validation.error}`);
            }
        }

        const updates = [];
        const values = [];
        let paramCount = 1;

        if (name !== undefined) {
            updates.push(`name = $${paramCount++}`);
            values.push(name);
        }
        if (description !== undefined) {
            updates.push(`description = $${paramCount++}`);
            values.push(description);
        }
        if (steps !== undefined) {
            updates.push(`steps = $${paramCount++}`);
            values.push(JSON.stringify(steps));
        }
        if (settings !== undefined) {
            updates.push(`settings = $${paramCount++}`);
            values.push(JSON.stringify(settings));
        }
        if (isActive !== undefined) {
            updates.push(`is_active = $${paramCount++}`);
            values.push(isActive);
        }

        updates.push(`updated_at = NOW()`);
        values.push(workflowId, userId);

        const result = await query(
            `UPDATE tool_workflows
            SET ${updates.join(', ')}
            WHERE id = $${paramCount++} AND user_id = $${paramCount++}
            RETURNING *`,
            values
        );

        if (result.rows.length === 0) {
            throw new Error('Workflow not found or access denied');
        }

        logger.info(`Workflow updated: ${workflowId} by user ${userId}`);
        return result.rows[0];
    } catch (error) {
        logger.error('Failed to update workflow:', error);
        throw error;
    }
}

/**
 * Execute a workflow
 */
async function executeWorkflow({ workflowId, userId, inputs, settings = {} }) {
    const executionId = await createExecution(workflowId, userId, inputs);

    try {
        // Get workflow definition with user ownership verification
        const workflowResult = await query(
            'SELECT * FROM tool_workflows WHERE id = $1 AND user_id = $2 AND is_active = true',
            [workflowId, userId]
        );

        if (workflowResult.rows.length === 0) {
            throw new Error('Workflow not found, inactive, or access denied');
        }

        const workflow = workflowResult.rows[0];
        const steps = typeof workflow.steps === 'string' ? JSON.parse(workflow.steps) : workflow.steps;
        const workflowSettings = typeof workflow.settings === 'string' ? JSON.parse(workflow.settings) : workflow.settings;

        logger.info(`Executing workflow ${workflowId} with ${steps.length} steps`);

        // Execute each step in sequence
        const stepResults = [];
        let currentContext = { ...inputs };

        for (let i = 0; i < steps.length; i++) {
            const step = steps[i];

            await updateExecutionStep(executionId, i, 'running');

            try {
                // Check if step should be skipped based on conditions
                if (step.condition) {
                    const shouldExecute = evaluateCondition(step.condition, currentContext);
                    if (!shouldExecute) {
                        logger.info(`Skipping step ${i + 1}: ${step.name} (condition not met)`);
                        await updateExecutionStep(executionId, i, 'skipped');
                        stepResults.push({
                            stepIndex: i,
                            stepName: step.name,
                            status: 'skipped',
                            reason: 'Condition not met'
                        });
                        continue;
                    }
                }

                // Prepare inputs for this step
                const stepInputs = prepareStepInputs(step, currentContext, stepResults);

                // Execute the tool
                const toolResult = await executeToolStep(step, stepInputs, userId, settings);

                // Update context with results
                if (step.outputKey) {
                    currentContext[step.outputKey] = toolResult.output;
                }

                stepResults.push({
                    stepIndex: i,
                    stepName: step.name,
                    toolId: step.toolId,
                    inputs: stepInputs,
                    output: toolResult.output,
                    metadata: toolResult.metadata,
                    status: 'completed',
                    completedAt: new Date().toISOString()
                });

                await updateExecutionStep(executionId, i, 'completed', toolResult);

                logger.info(`Completed step ${i + 1}/${steps.length}: ${step.name}`);
            } catch (stepError) {
                logger.error(`Failed step ${i + 1}: ${step.name}`, stepError);

                stepResults.push({
                    stepIndex: i,
                    stepName: step.name,
                    status: 'failed',
                    error: stepError.message,
                    failedAt: new Date().toISOString()
                });

                await updateExecutionStep(executionId, i, 'failed', null, stepError.message);

                // Check if workflow should continue on error
                if (!workflowSettings.continueOnError && !step.continueOnError) {
                    throw new Error(`Workflow failed at step ${i + 1}: ${stepError.message}`);
                }
            }
        }

        // Complete execution
        await completeExecution(executionId, 'completed', stepResults);

        logger.info(`Workflow ${workflowId} completed successfully`);

        return {
            executionId,
            status: 'completed',
            steps: stepResults,
            finalContext: currentContext,
            completedAt: new Date().toISOString()
        };
    } catch (error) {
        logger.error(`Workflow ${workflowId} execution failed:`, error);
        await completeExecution(executionId, 'failed', null, error.message);
        throw error;
    }
}

/**
 * Execute a single tool step
 */
async function executeToolStep(step, inputs, userId, settings) {
    try {
        // Get tool configuration with access verification
        const toolResult = await query(
            `SELECT * FROM projects
            WHERE id = $1
            AND (user_id = $2 OR is_public = true OR status = 'published')`,
            [step.toolId, userId]
        );

        if (toolResult.rows.length === 0) {
            throw new Error(`Tool ${step.toolId} not found or access denied`);
        }

        const tool = toolResult.rows[0];

        // Execute tool via aiService
        const result = await aiService.executeTool(tool, inputs, {
            user_id: userId,
            stream: false,
            speedTier: step.speedTier || settings.speedTier || 'balanced',
            timeout: step.timeout || settings.timeout || 60000
        });

        return {
            output: result.content || result.response,
            metadata: {
                model: result.model,
                tokens: result.usage,
                cost: result.cost,
                executionTime: result.executionTime
            }
        };
    } catch (error) {
        logger.error('Tool execution failed:', error);
        throw error;
    }
}

/**
 * Prepare inputs for a step based on mapping configuration
 */
function prepareStepInputs(step, context, previousResults) {
    const inputs = {};

    if (!step.inputMapping) {
        return context;
    }

    // Map inputs from context using the mapping configuration
    Object.entries(step.inputMapping).forEach(([targetField, source]) => {
        if (typeof source === 'string') {
            // Direct mapping from context
            if (source.startsWith('$context.')) {
                const contextKey = source.replace('$context.', '');
                inputs[targetField] = context[contextKey];
            }
            // Mapping from previous step output
            else if (source.startsWith('$step.')) {
                const [, stepIndex, outputKey] = source.match(/\$step\.(\d+)\.(.+)/) || [];
                if (stepIndex !== undefined && previousResults[parseInt(stepIndex)]) {
                    const stepResult = previousResults[parseInt(stepIndex)];
                    if (outputKey === 'output') {
                        inputs[targetField] = stepResult.output;
                    } else {
                        inputs[targetField] = stepResult.metadata?.[outputKey];
                    }
                }
            }
            // Static value
            else {
                inputs[targetField] = source;
            }
        } else {
            // Direct value
            inputs[targetField] = source;
        }
    });

    return inputs;
}

/**
 * Evaluate a condition expression
 */
function evaluateCondition(condition, context) {
    try {
        // Security: Limit condition length to prevent DoS
        if (!condition || typeof condition !== 'string' || condition.length > 500) {
            logger.warn(`Invalid condition: too long or invalid type`);
            return true;
        }

        // Simple condition evaluation
        // Format: "field operator value" or "field.path operator value"
        const match = condition.match(/^(.+?)\s+(==|!=|>|<|>=|<=|contains)\s+(.+)$/);

        if (!match) {
            logger.warn(`Invalid condition format: ${condition}`);
            return true;
        }

        const [, fieldPath, operator, expectedValue] = match;

        // Security: Validate field path - only allow alphanumeric, dots, and underscores
        const sanitizedFieldPath = fieldPath.trim();
        if (!/^[a-zA-Z0-9_.]+$/.test(sanitizedFieldPath)) {
            logger.warn(`Invalid field path in condition: ${sanitizedFieldPath}`);
            return true;
        }

        // Security: Limit field path depth to prevent abuse
        if (sanitizedFieldPath.split('.').length > 5) {
            logger.warn(`Field path too deep: ${sanitizedFieldPath}`);
            return true;
        }

        // Get actual value from context
        const actualValue = getNestedValue(context, sanitizedFieldPath);
        const expected = expectedValue.trim().replace(/^["']|["']$/g, '');

        // Security: Limit expected value length
        if (expected.length > 1000) {
            logger.warn(`Expected value too long in condition`);
            return true;
        }

        switch (operator) {
            case '==':
                return String(actualValue) === expected;
            case '!=':
                return String(actualValue) !== expected;
            case '>':
                return parseFloat(actualValue) > parseFloat(expected);
            case '<':
                return parseFloat(actualValue) < parseFloat(expected);
            case '>=':
                return parseFloat(actualValue) >= parseFloat(expected);
            case '<=':
                return parseFloat(actualValue) <= parseFloat(expected);
            case 'contains':
                return String(actualValue).includes(expected);
            default:
                return true;
        }
    } catch (error) {
        logger.error('Condition evaluation error:', error);
        return true; // Default to executing step
    }
}

/**
 * Get nested value from object using dot notation
 */
function getNestedValue(obj, path) {
    return path.split('.').reduce((current, key) => current?.[key], obj);
}

/**
 * Validate workflow steps structure
 */
function validateWorkflowSteps(steps) {
    if (!Array.isArray(steps)) {
        return { valid: false, error: 'Steps must be an array' };
    }

    if (steps.length === 0) {
        return { valid: false, error: 'Workflow must have at least one step' };
    }

    for (let i = 0; i < steps.length; i++) {
        const step = steps[i];

        if (!step.name) {
            return { valid: false, error: `Step ${i + 1} missing name` };
        }

        if (!step.toolId) {
            return { valid: false, error: `Step ${i + 1} missing toolId` };
        }

        if (step.inputMapping && typeof step.inputMapping !== 'object') {
            return { valid: false, error: `Step ${i + 1} inputMapping must be an object` };
        }
    }

    return { valid: true };
}

/**
 * Create a workflow execution record
 */
async function createExecution(workflowId, userId, inputs) {
    try {
        const result = await query(
            `INSERT INTO workflow_executions
            (workflow_id, user_id, status, inputs, created_at)
            VALUES ($1, $2, $3, $4, NOW())
            RETURNING id`,
            [workflowId, userId, 'running', JSON.stringify(inputs)]
        );

        return result.rows[0].id;
    } catch (error) {
        logger.error('Failed to create execution record:', error);
        throw error;
    }
}

/**
 * Update execution step status
 */
async function updateExecutionStep(executionId, stepIndex, status, result = null, error = null) {
    try {
        const stepResults = result ? JSON.stringify(result) : null;

        await query(
            `UPDATE workflow_executions
            SET current_step = $2,
                step_results = COALESCE(step_results, '[]'::jsonb) || $3::jsonb,
                error_message = CASE WHEN $4 IS NOT NULL THEN $4 ELSE error_message END,
                updated_at = NOW()
            WHERE id = $1`,
            [
                executionId,
                stepIndex,
                JSON.stringify([{ stepIndex, status, result: stepResults, error, timestamp: new Date().toISOString() }]),
                error
            ]
        );
    } catch (err) {
        logger.error('Failed to update execution step:', err);
    }
}

/**
 * Complete a workflow execution
 */
async function completeExecution(executionId, status, results = null, error = null) {
    try {
        await query(
            `UPDATE workflow_executions
            SET status = $2,
                outputs = $3,
                error_message = $4,
                completed_at = NOW(),
                updated_at = NOW()
            WHERE id = $1`,
            [
                executionId,
                status,
                results ? JSON.stringify(results) : null,
                error
            ]
        );
    } catch (err) {
        logger.error('Failed to complete execution:', err);
    }
}

/**
 * Get workflow by ID
 */
async function getWorkflow(workflowId, userId = null) {
    try {
        const conditions = ['id = $1'];
        const params = [workflowId];

        if (userId) {
            conditions.push('user_id = $2');
            params.push(userId);
        }

        const result = await query(
            `SELECT * FROM tool_workflows WHERE ${conditions.join(' AND ')}`,
            params
        );

        if (result.rows.length === 0) {
            return null;
        }

        const workflow = result.rows[0];

        // Parse JSON fields
        workflow.steps = typeof workflow.steps === 'string' ? JSON.parse(workflow.steps) : workflow.steps;
        workflow.settings = typeof workflow.settings === 'string' ? JSON.parse(workflow.settings) : workflow.settings;

        return workflow;
    } catch (error) {
        logger.error('Failed to get workflow:', error);
        throw error;
    }
}

/**
 * List workflows for a user
 */
async function listWorkflows(userId, options = {}) {
    try {
        const { limit = 50, offset = 0, isActive } = options;

        const conditions = ['user_id = $1'];
        const params = [userId];
        let paramCount = 2;

        if (isActive !== undefined) {
            conditions.push(`is_active = $${paramCount++}`);
            params.push(isActive);
        }

        params.push(limit, offset);

        const result = await query(
            `SELECT id, user_id, name, description, is_active, created_at, updated_at,
                    (SELECT COUNT(*) FROM workflow_executions WHERE workflow_id = tool_workflows.id) as execution_count
            FROM tool_workflows
            WHERE ${conditions.join(' AND ')}
            ORDER BY updated_at DESC
            LIMIT $${paramCount++} OFFSET $${paramCount++}`,
            params
        );

        return result.rows;
    } catch (error) {
        logger.error('Failed to list workflows:', error);
        throw error;
    }
}

/**
 * Delete a workflow
 */
async function deleteWorkflow(workflowId, userId) {
    try {
        await transaction(async (client) => {
            // Delete executions first
            await client.query(
                'DELETE FROM workflow_executions WHERE workflow_id = $1',
                [workflowId]
            );

            // Delete workflow
            const result = await client.query(
                'DELETE FROM tool_workflows WHERE id = $1 AND user_id = $2 RETURNING id',
                [workflowId, userId]
            );

            if (result.rows.length === 0) {
                throw new Error('Workflow not found or access denied');
            }
        });

        logger.info(`Workflow deleted: ${workflowId} by user ${userId}`);
        return true;
    } catch (error) {
        logger.error('Failed to delete workflow:', error);
        throw error;
    }
}

/**
 * Get workflow execution history
 */
async function getExecutionHistory(workflowId, userId, options = {}) {
    try {
        const { limit = 50, offset = 0, status } = options;

        const conditions = ['workflow_id = $1'];
        const params = [workflowId];
        let paramCount = 2;

        if (userId) {
            conditions.push(`user_id = $${paramCount++}`);
            params.push(userId);
        }

        if (status) {
            conditions.push(`status = $${paramCount++}`);
            params.push(status);
        }

        params.push(limit, offset);

        const result = await query(
            `SELECT * FROM workflow_executions
            WHERE ${conditions.join(' AND ')}
            ORDER BY created_at DESC
            LIMIT $${paramCount++} OFFSET $${paramCount++}`,
            params
        );

        // Parse JSON fields
        result.rows.forEach(row => {
            row.inputs = typeof row.inputs === 'string' ? JSON.parse(row.inputs) : row.inputs;
            row.outputs = typeof row.outputs === 'string' ? JSON.parse(row.outputs) : row.outputs;
            row.step_results = typeof row.step_results === 'string' ? JSON.parse(row.step_results) : row.step_results;
        });

        return result.rows;
    } catch (error) {
        logger.error('Failed to get execution history:', error);
        throw error;
    }
}

/**
 * Get execution details
 */
async function getExecution(executionId, userId = null) {
    try {
        const conditions = ['id = $1'];
        const params = [executionId];

        if (userId) {
            conditions.push('user_id = $2');
            params.push(userId);
        }

        const result = await query(
            `SELECT * FROM workflow_executions WHERE ${conditions.join(' AND ')}`,
            params
        );

        if (result.rows.length === 0) {
            return null;
        }

        const execution = result.rows[0];

        // Parse JSON fields
        execution.inputs = typeof execution.inputs === 'string' ? JSON.parse(execution.inputs) : execution.inputs;
        execution.outputs = typeof execution.outputs === 'string' ? JSON.parse(execution.outputs) : execution.outputs;
        execution.step_results = typeof execution.step_results === 'string' ? JSON.parse(execution.step_results) : execution.step_results;

        return execution;
    } catch (error) {
        logger.error('Failed to get execution:', error);
        throw error;
    }
}

/**
 * Get workflow analytics
 */
async function getWorkflowAnalytics(workflowId, userId) {
    try {
        const result = await query(
            `SELECT
                COUNT(*) as total_executions,
                COUNT(CASE WHEN status = 'completed' THEN 1 END) as successful_executions,
                COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed_executions,
                AVG(EXTRACT(EPOCH FROM (completed_at - created_at))) as avg_duration_seconds,
                MAX(created_at) as last_execution
            FROM workflow_executions
            WHERE workflow_id = $1 AND user_id = $2`,
            [workflowId, userId]
        );

        return result.rows[0];
    } catch (error) {
        logger.error('Failed to get workflow analytics:', error);
        throw error;
    }
}

module.exports = {
    createWorkflow,
    updateWorkflow,
    executeWorkflow,
    getWorkflow,
    listWorkflows,
    deleteWorkflow,
    getExecutionHistory,
    getExecution,
    getWorkflowAnalytics
};
