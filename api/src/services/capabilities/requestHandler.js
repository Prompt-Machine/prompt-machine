/**
 * Capability Request Handler
 * Processes capability requests from PE 2.5 AI
 */

const pool = require('../../config/database');
const catalogService = require('./catalogService');
const riskEngine = require('./riskEngine');
const autoApprover = require('./autoApprover');
const conditionChecker = require('./conditionChecker');
const provisionerService = require('./provisionerService');
const usageTracker = require('./usageTracker');

class RequestHandler {
  /**
   * Process a capability request from PE 2.5 AI
   * This is the main entry point for the request protocol
   */
  async processRequest(request, context) {
    const requestId = this.generateRequestId();
    const startTime = Date.now();

    try {
      // Validate request structure
      const validation = this.validateRequest(request);
      if (!validation.valid) {
        return this.buildErrorResponse(requestId, 'invalid_request', validation.errors);
      }

      // Log the incoming request
      await this.logRequest(requestId, request, context);

      // Process based on request type
      let result;
      switch (request.type) {
        case 'capability_query':
          result = await this.handleQuery(request, context);
          break;
        case 'capability_request':
          result = await this.handleCapabilityRequest(request, context);
          break;
        case 'capability_execute':
          result = await this.handleExecute(request, context);
          break;
        case 'status_check':
          result = await this.handleStatusCheck(request, context);
          break;
        default:
          result = this.buildErrorResponse(requestId, 'unknown_type', `Unknown request type: ${request.type}`);
      }

      // Add metadata to response
      result.requestId = requestId;
      result.processingTime = Date.now() - startTime;

      // Log the response
      await this.logResponse(requestId, result);

      return result;

    } catch (error) {
      console.error('Capability request error:', error);
      return this.buildErrorResponse(requestId, 'processing_error', error.message);
    }
  }

  /**
   * Handle capability query - what capabilities are available
   */
  async handleQuery(request, context) {
    const { query } = request;

    if (query.type === 'catalog') {
      // Return full catalog
      const catalog = await catalogService.getCapabilitiesByCategory();
      return {
        success: true,
        type: 'catalog',
        catalog
      };
    }

    if (query.type === 'search') {
      // Search capabilities
      const results = await catalogService.searchCapabilities(query.term);
      return {
        success: true,
        type: 'search',
        results
      };
    }

    if (query.type === 'category') {
      // Get capabilities in category
      const capabilities = await catalogService.getCapabilities({ category: query.category });
      return {
        success: true,
        type: 'category',
        category: query.category,
        capabilities
      };
    }

    if (query.type === 'check') {
      // Check specific capabilities
      const assessments = await riskEngine.assessMultiple(query.capabilities, context);
      return {
        success: true,
        type: 'check',
        assessments
      };
    }

    if (query.type === 'tool_capabilities') {
      // Get capabilities for a tool
      const capabilities = await autoApprover.getToolCapabilities(context.toolId);
      return {
        success: true,
        type: 'tool_capabilities',
        capabilities
      };
    }

    return {
      success: false,
      error: 'unknown_query_type',
      message: `Unknown query type: ${query.type}`
    };
  }

  /**
   * Handle capability request - request access to capabilities
   */
  async handleCapabilityRequest(request, context) {
    const { capabilities, justification, toolId } = request;

    if (!capabilities || !Array.isArray(capabilities) || capabilities.length === 0) {
      return {
        success: false,
        error: 'no_capabilities',
        message: 'No capabilities specified in request'
      };
    }

    if (!toolId && !context.toolId) {
      return {
        success: false,
        error: 'no_tool_id',
        message: 'Tool ID is required for capability requests'
      };
    }

    const targetToolId = toolId || context.toolId;
    const requestContext = {
      ...context,
      toolId: targetToolId,
      justification
    };

    // Process all capabilities
    const results = await autoApprover.processMultiple(targetToolId, capabilities, requestContext);

    // Provision approved capabilities
    for (const approved of results.approved) {
      const config = request.configs?.[approved.key] || {};
      await provisionerService.provision(targetToolId, approved.key, config);
    }

    return {
      success: true,
      type: 'capability_response',
      toolId: targetToolId,
      approved: results.approved.map(r => ({
        capability: r.key,
        status: 'approved',
        approvalType: r.approvalType
      })),
      pending: results.pending.map(r => ({
        capability: r.key,
        status: 'pending_review',
        requestId: r.requestId
      })),
      conditionsPending: results.conditionsPending.map(r => ({
        capability: r.key,
        status: 'conditions_pending',
        conditions: r.conditions
      })),
      rejected: results.rejected.map(r => ({
        capability: r.key,
        status: 'rejected',
        reason: r.reason,
        message: r.message
      })),
      summary: {
        requested: capabilities.length,
        approved: results.approved.length,
        pending: results.pending.length,
        conditionsPending: results.conditionsPending.length,
        rejected: results.rejected.length
      }
    };
  }

  /**
   * Handle capability execution - execute a capability
   */
  async handleExecute(request, context) {
    const { capability, params, toolId } = request;

    if (!capability) {
      return {
        success: false,
        error: 'no_capability',
        message: 'Capability key is required'
      };
    }

    const targetToolId = toolId || context.toolId;

    // Check if tool has this capability
    const hasCapability = await autoApprover.hasCapability(targetToolId, capability);
    if (!hasCapability) {
      return {
        success: false,
        error: 'capability_not_granted',
        message: `Tool does not have the '${capability}' capability. Request it first.`
      };
    }

    // Get capability details
    const capabilityDef = await catalogService.getCapability(capability);
    if (!capabilityDef) {
      return {
        success: false,
        error: 'capability_not_found',
        message: `Capability '${capability}' not found`
      };
    }

    // Check rate limit
    const rateCheck = await usageTracker.checkRateLimit(
      context.userId,
      targetToolId,
      capability,
      capabilityDef.default_rate_limit
    );

    if (!rateCheck.allowed) {
      return {
        success: false,
        error: 'rate_limit_exceeded',
        message: rateCheck.reason,
        resetAt: rateCheck.resetAt
      };
    }

    // Check credit balance if needed
    if (capabilityDef.credits_per_call > 0) {
      const balance = await usageTracker.getCreditBalance(context.userId);
      if (balance < capabilityDef.credits_per_call) {
        return {
          success: false,
          error: 'insufficient_credits',
          message: `Insufficient credits. Required: ${capabilityDef.credits_per_call}, Available: ${balance}`
        };
      }
    }

    // Execute the capability
    try {
      const result = await this.executeCapability(capability, params, {
        ...context,
        toolId: targetToolId
      });

      // Record usage
      await usageTracker.recordUsage(
        context.userId,
        targetToolId,
        capability,
        capabilityDef.credits_per_call
      );

      return {
        success: true,
        type: 'execution_result',
        capability,
        result,
        creditsUsed: capabilityDef.credits_per_call,
        remainingCalls: rateCheck.remaining
      };

    } catch (error) {
      return {
        success: false,
        error: 'execution_error',
        message: error.message
      };
    }
  }

  /**
   * Handle status check
   */
  async handleStatusCheck(request, context) {
    const { requestIds, toolId } = request;
    const targetToolId = toolId || context.toolId;

    if (requestIds && requestIds.length > 0) {
      // Check specific requests
      const result = await pool.query(`
        SELECT request_id, status, capabilities_approved, capabilities_denied, processing_notes
        FROM capability_requests
        WHERE request_id = ANY($1)
      `, [requestIds]);

      return {
        success: true,
        type: 'status_response',
        requests: result.rows
      };
    }

    if (targetToolId) {
      // Get all capabilities for tool
      const capabilities = await autoApprover.getToolCapabilities(targetToolId);
      return {
        success: true,
        type: 'tool_status',
        toolId: targetToolId,
        capabilities
      };
    }

    return {
      success: false,
      error: 'no_context',
      message: 'Provide requestIds or toolId for status check'
    };
  }

  /**
   * Execute a capability
   */
  async executeCapability(capabilityKey, params, context) {
    // Import handlers dynamically based on category
    const [category, ...rest] = capabilityKey.split('.');
    const subcategory = rest.join('.');

    // Get handler configuration from capability
    const capability = await catalogService.getCapability(capabilityKey);

    switch (capability?.handler_type) {
      case 'internal':
        return await this.executeInternalHandler(capabilityKey, params, context);

      case 'service':
        return await this.executeServiceHandler(capability.handler_config, params, context);

      case 'external':
        return await this.executeExternalHandler(capability.handler_config, params, context);

      default:
        throw new Error(`Unknown handler type: ${capability?.handler_type}`);
    }
  }

  /**
   * Execute internal handler
   */
  async executeInternalHandler(capabilityKey, params, context) {
    // Dynamic import of handler based on capability key
    const [category] = capabilityKey.split('.');

    try {
      const handler = require(`./handlers/${category}`);
      return await handler.execute(capabilityKey, params, context);
    } catch (error) {
      if (error.code === 'MODULE_NOT_FOUND') {
        throw new Error(`Handler not implemented for capability: ${capabilityKey}`);
      }
      throw error;
    }
  }

  /**
   * Execute service handler
   */
  async executeServiceHandler(config, params, context) {
    const serviceName = config.service;
    const methodName = config.method;

    try {
      const service = require(`../${serviceName}`);
      return await service[methodName](params, context);
    } catch (error) {
      throw new Error(`Service handler error: ${error.message}`);
    }
  }

  /**
   * Execute external handler (HTTP call)
   */
  async executeExternalHandler(config, params, context) {
    const axios = require('axios');

    const url = this.interpolateUrl(config.url, params);
    const method = config.method || 'POST';

    const response = await axios({
      method,
      url,
      data: params,
      headers: config.headers || {},
      timeout: config.timeout || 30000
    });

    return response.data;
  }

  /**
   * Interpolate URL with params
   */
  interpolateUrl(url, params) {
    return url.replace(/\{(\w+)\}/g, (match, key) => {
      return params[key] || match;
    });
  }

  /**
   * Validate request structure
   */
  validateRequest(request) {
    const errors = [];

    if (!request.type) {
      errors.push('Request type is required');
    }

    if (!['capability_query', 'capability_request', 'capability_execute', 'status_check'].includes(request.type)) {
      errors.push(`Invalid request type: ${request.type}`);
    }

    if (request.type === 'capability_request' && (!request.capabilities || !Array.isArray(request.capabilities))) {
      errors.push('capabilities array is required for capability_request');
    }

    if (request.type === 'capability_execute' && !request.capability) {
      errors.push('capability key is required for capability_execute');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Generate request ID
   */
  generateRequestId() {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `req-${timestamp}-${random}`;
  }

  /**
   * Log incoming request
   */
  async logRequest(requestId, request, context) {
    await pool.query(`
      INSERT INTO capability_audit_log (
        user_id, tool_id, request_id, action, details
      ) VALUES ($1, $2, $3, 'request_received', $4)
    `, [
      context.userId,
      context.toolId,
      requestId,
      JSON.stringify({ type: request.type, capabilities: request.capabilities })
    ]);
  }

  /**
   * Log response
   */
  async logResponse(requestId, response) {
    await pool.query(`
      UPDATE capability_audit_log
      SET details = details || $2
      WHERE request_id = $1
    `, [
      requestId,
      JSON.stringify({ response: { success: response.success, summary: response.summary } })
    ]);
  }

  /**
   * Build error response
   */
  buildErrorResponse(requestId, error, message) {
    return {
      success: false,
      requestId,
      error,
      message: Array.isArray(message) ? message.join('; ') : message
    };
  }

  /**
   * Get the capability protocol documentation for PE 2.5
   */
  getProtocolDocumentation() {
    return {
      version: '1.0',
      description: 'Capability Request Protocol for PE 2.5 AI',
      requestTypes: {
        capability_query: {
          description: 'Query available capabilities',
          queryTypes: ['catalog', 'search', 'category', 'check', 'tool_capabilities']
        },
        capability_request: {
          description: 'Request access to capabilities for a tool',
          required: ['capabilities'],
          optional: ['justification', 'configs']
        },
        capability_execute: {
          description: 'Execute an approved capability',
          required: ['capability', 'params']
        },
        status_check: {
          description: 'Check status of pending requests',
          optional: ['requestIds', 'toolId']
        }
      },
      responseFormat: {
        success: 'boolean - whether the request succeeded',
        requestId: 'string - unique request identifier',
        type: 'string - response type matching request',
        error: 'string - error code if failed',
        message: 'string - human-readable message'
      }
    };
  }
}

module.exports = new RequestHandler();
