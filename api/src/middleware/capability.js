/**
 * Capability System Middleware
 * Handles capability authentication, rate limiting, and usage tracking
 */

const capabilityService = require('../services/capabilities');

/**
 * Middleware to check if a tool has a specific capability
 */
function requireCapability(capabilityKey) {
  return async (req, res, next) => {
    try {
      const toolId = req.params.toolId || req.body.toolId || req.query.toolId;

      if (!toolId) {
        return res.status(400).json({
          error: 'missing_tool_id',
          message: 'Tool ID is required for capability check'
        });
      }

      const hasCapability = await capabilityService.canUse(toolId, capabilityKey);

      if (!hasCapability) {
        return res.status(403).json({
          error: 'capability_not_granted',
          message: `Tool does not have the '${capabilityKey}' capability`,
          capability: capabilityKey,
          toolId
        });
      }

      // Add capability info to request
      req.capability = {
        key: capabilityKey,
        toolId
      };

      next();
    } catch (error) {
      console.error('Capability check error:', error);
      res.status(500).json({
        error: 'capability_check_failed',
        message: error.message
      });
    }
  };
}

/**
 * Middleware to rate limit capability usage
 */
function capabilityRateLimit(options = {}) {
  return async (req, res, next) => {
    try {
      const userId = req.user?.id;
      const toolId = req.params.toolId || req.body.toolId || req.capability?.toolId;
      const capabilityKey = req.capability?.key || req.body.capability;

      if (!userId || !toolId || !capabilityKey) {
        return next();
      }

      // Get capability rate limit
      const capability = await capabilityService.catalog.getCapability(capabilityKey);
      if (!capability || !capability.default_rate_limit) {
        return next();
      }

      // Check rate limit
      const rateCheck = await capabilityService.usage.checkRateLimit(
        userId,
        toolId,
        capabilityKey,
        capability.default_rate_limit
      );

      if (!rateCheck.allowed) {
        return res.status(429).json({
          error: 'rate_limit_exceeded',
          message: 'Rate limit exceeded for this capability',
          limit: rateCheck.limit,
          period: rateCheck.period,
          resetAt: rateCheck.resetAt
        });
      }

      // Add rate info to response headers
      res.set('X-RateLimit-Limit', rateCheck.limit);
      res.set('X-RateLimit-Remaining', rateCheck.remaining);
      res.set('X-RateLimit-Reset', rateCheck.resetAt?.toISOString());

      next();
    } catch (error) {
      console.error('Rate limit check error:', error);
      next(); // Don't block on rate limit errors
    }
  };
}

/**
 * Middleware to track capability usage
 */
function trackCapabilityUsage(options = {}) {
  return async (req, res, next) => {
    // Store original end function
    const originalEnd = res.end;

    res.end = async function(...args) {
      try {
        // Only track successful responses
        if (res.statusCode >= 200 && res.statusCode < 300) {
          const userId = req.user?.id;
          const toolId = req.params.toolId || req.body.toolId || req.capability?.toolId;
          const capabilityKey = req.capability?.key || req.body.capability;

          if (userId && toolId && capabilityKey) {
            // Get credits for this capability
            const capability = await capabilityService.catalog.getCapability(capabilityKey);
            const credits = capability?.credits_per_call || 0;

            // Record usage asynchronously
            capabilityService.usage.recordUsage(userId, toolId, capabilityKey, credits)
              .catch(err => console.error('Failed to record usage:', err));
          }
        }
      } catch (error) {
        console.error('Usage tracking error:', error);
      }

      // Call original end
      return originalEnd.apply(this, args);
    };

    next();
  };
}

/**
 * Middleware to inject capability context
 */
function injectCapabilityContext(req, res, next) {
  req.capabilityContext = {
    userId: req.user?.id,
    userTier: req.user?.tier || 'free',
    toolId: req.params.toolId || req.body.toolId || req.query.toolId,
    hasBetaAccess: req.user?.beta_access || false
  };
  next();
}

/**
 * Middleware to check credit balance
 */
function requireCredits(minCredits) {
  return async (req, res, next) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          error: 'unauthorized',
          message: 'Authentication required'
        });
      }

      const balance = await capabilityService.usage.getCreditBalance(userId);

      if (balance < minCredits) {
        return res.status(402).json({
          error: 'insufficient_credits',
          message: `Insufficient credits. Required: ${minCredits}, Available: ${balance}`,
          required: minCredits,
          available: balance
        });
      }

      req.creditBalance = balance;
      next();
    } catch (error) {
      console.error('Credit check error:', error);
      res.status(500).json({
        error: 'credit_check_failed',
        message: error.message
      });
    }
  };
}

/**
 * Middleware to validate capability request payload
 */
function validateCapabilityRequest(req, res, next) {
  const { type, capabilities, capability } = req.body;

  if (!type) {
    return res.status(400).json({
      error: 'invalid_request',
      message: 'Request type is required'
    });
  }

  const validTypes = ['capability_query', 'capability_request', 'capability_execute', 'status_check'];
  if (!validTypes.includes(type)) {
    return res.status(400).json({
      error: 'invalid_request',
      message: `Invalid request type. Must be one of: ${validTypes.join(', ')}`
    });
  }

  if (type === 'capability_request' && (!capabilities || !Array.isArray(capabilities))) {
    return res.status(400).json({
      error: 'invalid_request',
      message: 'capabilities array is required for capability_request'
    });
  }

  if (type === 'capability_execute' && !capability) {
    return res.status(400).json({
      error: 'invalid_request',
      message: 'capability key is required for capability_execute'
    });
  }

  next();
}

/**
 * Error handler for capability operations
 */
function capabilityErrorHandler(err, req, res, next) {
  console.error('Capability error:', err);

  if (err.name === 'CapabilityNotFoundError') {
    return res.status(404).json({
      error: 'capability_not_found',
      message: err.message
    });
  }

  if (err.name === 'CapabilityNotGrantedError') {
    return res.status(403).json({
      error: 'capability_not_granted',
      message: err.message
    });
  }

  if (err.name === 'RateLimitError') {
    return res.status(429).json({
      error: 'rate_limit_exceeded',
      message: err.message
    });
  }

  if (err.name === 'InsufficientCreditsError') {
    return res.status(402).json({
      error: 'insufficient_credits',
      message: err.message
    });
  }

  res.status(500).json({
    error: 'internal_error',
    message: 'An unexpected error occurred'
  });
}

module.exports = {
  requireCapability,
  capabilityRateLimit,
  trackCapabilityUsage,
  injectCapabilityContext,
  requireCredits,
  validateCapabilityRequest,
  capabilityErrorHandler
};
