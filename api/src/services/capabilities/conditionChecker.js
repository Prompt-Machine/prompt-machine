/**
 * Condition Checker Service
 * Verifies that required conditions are met for capability grants
 */

const pool = require('../../config/database');

class ConditionChecker {
  /**
   * Check all conditions for a capability request
   */
  async checkConditions(conditions, context) {
    const results = {
      allMet: true,
      conditions: {}
    };

    for (const condition of conditions) {
      const result = await this.checkCondition(condition, context);
      results.conditions[condition] = result;
      if (!result.met) {
        results.allMet = false;
      }
    }

    return results;
  }

  /**
   * Check a single condition
   */
  async checkCondition(condition, context) {
    const checkers = {
      'domain_verification': () => this.checkDomainVerification(context),
      'rate_limit': () => this.checkRateLimit(context),
      'credit_balance': () => this.checkCreditBalance(context),
      'oauth_connection': () => this.checkOAuthConnection(context),
      'admin_approval': () => this.checkAdminApproval(context),
      'email_verification': () => this.checkEmailVerification(context),
      'tool_ownership': () => this.checkToolOwnership(context),
      'user_consent': () => this.checkUserConsent(context),
      'payment_method': () => this.checkPaymentMethod(context),
      'ssl_domain': () => this.checkSSLDomain(context),
      'api_key_valid': () => this.checkAPIKeyValid(context)
    };

    const checker = checkers[condition];
    if (!checker) {
      return {
        met: false,
        reason: 'unknown_condition',
        message: `Unknown condition type: ${condition}`
      };
    }

    try {
      return await checker();
    } catch (error) {
      return {
        met: false,
        reason: 'check_error',
        message: error.message
      };
    }
  }

  /**
   * Check domain verification status
   */
  async checkDomainVerification(context) {
    if (!context.domain) {
      return {
        met: false,
        reason: 'no_domain',
        message: 'No domain specified for verification',
        action: 'specify_domain'
      };
    }

    const result = await pool.query(`
      SELECT status, verified_at
      FROM domain_verifications
      WHERE user_id = $1 AND domain = $2 AND status = 'verified'
    `, [context.userId, context.domain]);

    if (result.rows.length === 0) {
      return {
        met: false,
        reason: 'domain_not_verified',
        message: `Domain ${context.domain} is not verified`,
        action: 'verify_domain',
        verificationUrl: `/api/capabilities/verify-domain?domain=${context.domain}`
      };
    }

    return {
      met: true,
      verifiedAt: result.rows[0].verified_at
    };
  }

  /**
   * Check rate limit availability
   */
  async checkRateLimit(context) {
    if (!context.capabilityKey || !context.toolId) {
      return { met: true }; // No rate limit check without context
    }

    const result = await pool.query(`
      SELECT request_count, limit_exceeded
      FROM capability_usage
      WHERE user_id = $1
        AND tool_id = $2
        AND capability_key = $3
        AND period_type = 'hour'
        AND period_start > NOW() - INTERVAL '1 hour'
      ORDER BY period_start DESC
      LIMIT 1
    `, [context.userId, context.toolId, context.capabilityKey]);

    if (result.rows.length > 0 && result.rows[0].limit_exceeded) {
      return {
        met: false,
        reason: 'rate_limit_exceeded',
        message: 'Rate limit exceeded for this capability',
        currentCount: result.rows[0].request_count,
        action: 'wait'
      };
    }

    return { met: true };
  }

  /**
   * Check credit balance
   */
  async checkCreditBalance(context) {
    if (!context.creditsRequired) {
      return { met: true };
    }

    const result = await pool.query(`
      SELECT credits_balance
      FROM users
      WHERE id = $1
    `, [context.userId]);

    if (result.rows.length === 0) {
      return {
        met: false,
        reason: 'user_not_found',
        message: 'User not found'
      };
    }

    const balance = result.rows[0].credits_balance || 0;
    if (balance < context.creditsRequired) {
      return {
        met: false,
        reason: 'insufficient_credits',
        message: `Insufficient credits. Required: ${context.creditsRequired}, Available: ${balance}`,
        currentBalance: balance,
        required: context.creditsRequired,
        action: 'purchase_credits'
      };
    }

    return {
      met: true,
      currentBalance: balance
    };
  }

  /**
   * Check OAuth connection status
   */
  async checkOAuthConnection(context) {
    if (!context.oauthProvider) {
      return {
        met: false,
        reason: 'no_provider',
        message: 'OAuth provider not specified'
      };
    }

    // Check for OAuth tokens in user settings or dedicated table
    const result = await pool.query(`
      SELECT value
      FROM user_settings
      WHERE user_id = $1 AND key = $2
    `, [context.userId, `oauth_${context.oauthProvider}`]);

    if (result.rows.length === 0 || !result.rows[0].value) {
      return {
        met: false,
        reason: 'not_connected',
        message: `OAuth connection to ${context.oauthProvider} not established`,
        action: 'connect_oauth',
        connectUrl: `/api/oauth/${context.oauthProvider}/connect`
      };
    }

    return { met: true };
  }

  /**
   * Check admin approval status
   */
  async checkAdminApproval(context) {
    if (!context.toolId || !context.capabilityKey) {
      return {
        met: false,
        reason: 'missing_context',
        message: 'Tool ID and capability key required for admin approval check'
      };
    }

    const result = await pool.query(`
      SELECT status, approved_by, approved_at
      FROM tool_capabilities
      WHERE tool_id = $1 AND capability_key = $2
    `, [context.toolId, context.capabilityKey]);

    if (result.rows.length === 0 || result.rows[0].status !== 'approved') {
      return {
        met: false,
        reason: 'awaiting_approval',
        message: 'This capability requires admin approval',
        status: result.rows[0]?.status || 'not_requested',
        action: 'request_approval'
      };
    }

    return {
      met: true,
      approvedBy: result.rows[0].approved_by,
      approvedAt: result.rows[0].approved_at
    };
  }

  /**
   * Check email verification status
   */
  async checkEmailVerification(context) {
    const result = await pool.query(`
      SELECT email_verified, email
      FROM users
      WHERE id = $1
    `, [context.userId]);

    if (result.rows.length === 0) {
      return {
        met: false,
        reason: 'user_not_found',
        message: 'User not found'
      };
    }

    if (!result.rows[0].email_verified) {
      return {
        met: false,
        reason: 'email_not_verified',
        message: 'Email address must be verified',
        email: result.rows[0].email,
        action: 'verify_email'
      };
    }

    return { met: true };
  }

  /**
   * Check tool ownership
   */
  async checkToolOwnership(context) {
    if (!context.targetToolId) {
      return {
        met: false,
        reason: 'no_target_tool',
        message: 'Target tool ID not specified'
      };
    }

    const result = await pool.query(`
      SELECT id FROM tools
      WHERE id = $1 AND user_id = $2
    `, [context.targetToolId, context.userId]);

    if (result.rows.length === 0) {
      return {
        met: false,
        reason: 'not_owner',
        message: 'You do not own this tool'
      };
    }

    return { met: true };
  }

  /**
   * Check user consent
   */
  async checkUserConsent(context) {
    // For now, return true - consent is handled at the UI level
    // In future, could check a consent log
    return { met: true };
  }

  /**
   * Check payment method on file
   */
  async checkPaymentMethod(context) {
    const result = await pool.query(`
      SELECT value
      FROM user_settings
      WHERE user_id = $1 AND key = 'payment_method_id'
    `, [context.userId]);

    if (result.rows.length === 0 || !result.rows[0].value) {
      return {
        met: false,
        reason: 'no_payment_method',
        message: 'No payment method on file',
        action: 'add_payment_method'
      };
    }

    return { met: true };
  }

  /**
   * Check SSL domain status
   */
  async checkSSLDomain(context) {
    if (!context.domain) {
      return {
        met: false,
        reason: 'no_domain',
        message: 'Domain not specified'
      };
    }

    // For now, assume SSL is valid if domain is verified
    // In future, could do actual SSL check
    return await this.checkDomainVerification(context);
  }

  /**
   * Check API key validity for external service
   */
  async checkAPIKeyValid(context) {
    if (!context.serviceKey) {
      return {
        met: false,
        reason: 'no_service_key',
        message: 'External service key not specified'
      };
    }

    const result = await pool.query(`
      SELECT value
      FROM user_settings
      WHERE user_id = $1 AND key = $2
    `, [context.userId, `api_key_${context.serviceKey}`]);

    if (result.rows.length === 0 || !result.rows[0].value) {
      return {
        met: false,
        reason: 'no_api_key',
        message: `API key for ${context.serviceKey} not configured`,
        action: 'configure_api_key'
      };
    }

    return { met: true };
  }

  /**
   * Start domain verification process
   */
  async initiateDomainVerification(userId, domain, toolId = null) {
    const token = this.generateVerificationToken();

    await pool.query(`
      INSERT INTO domain_verifications (user_id, tool_id, domain, verification_token, status, expires_at)
      VALUES ($1, $2, $3, $4, 'pending', NOW() + INTERVAL '7 days')
      ON CONFLICT (user_id, domain) DO UPDATE SET
        verification_token = $4,
        status = 'pending',
        expires_at = NOW() + INTERVAL '7 days',
        check_count = 0
    `, [userId, toolId, domain, token]);

    return {
      domain,
      token,
      instructions: {
        method: 'DNS TXT Record',
        recordType: 'TXT',
        recordName: `_prompt-machine-verify.${domain}`,
        recordValue: `pm-verify=${token}`,
        ttl: 300
      }
    };
  }

  /**
   * Generate verification token
   */
  generateVerificationToken() {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let token = '';
    for (let i = 0; i < 32; i++) {
      token += chars[Math.floor(Math.random() * chars.length)];
    }
    return token;
  }
}

module.exports = new ConditionChecker();
