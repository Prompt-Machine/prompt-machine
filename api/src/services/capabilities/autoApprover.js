/**
 * Auto Approver Service
 * Handles automatic approval of capabilities based on risk level and conditions
 */

const pool = require('../../config/database');
const riskEngine = require('./riskEngine');
const conditionChecker = require('./conditionChecker');
const catalogService = require('./catalogService');

class AutoApprover {
  /**
   * Process a capability grant request
   */
  async processRequest(toolId, capabilityKey, context) {
    const capability = await catalogService.getCapability(capabilityKey);

    if (!capability) {
      return {
        approved: false,
        status: 'rejected',
        reason: 'capability_not_found',
        message: `Capability '${capabilityKey}' does not exist`
      };
    }

    // Assess risk
    const riskAssessment = await riskEngine.assessRisk(capabilityKey, context);

    if (!riskAssessment.allowed) {
      return {
        approved: false,
        status: 'rejected',
        reason: riskAssessment.reason,
        message: riskAssessment.message
      };
    }

    // Check if this capability auto-approves
    if (!capability.auto_approve) {
      return await this.queueForManualReview(toolId, capabilityKey, capability, context);
    }

    // Check conditions
    const conditions = capability.requires_conditions || [];
    if (conditions.length > 0) {
      const conditionContext = {
        ...context,
        toolId,
        capabilityKey,
        creditsRequired: capability.credits_per_call
      };

      const conditionResults = await conditionChecker.checkConditions(conditions, conditionContext);

      if (!conditionResults.allMet) {
        return {
          approved: false,
          status: 'conditions_pending',
          reason: 'conditions_not_met',
          message: 'Some conditions must be met before approval',
          conditions: conditionResults.conditions,
          capability: this.sanitizeCapability(capability)
        };
      }
    }

    // Auto-approve
    const grant = await this.grantCapability(toolId, capabilityKey, capability, context, 'auto');

    return {
      approved: true,
      status: 'approved',
      approvalType: 'auto',
      grant,
      capability: this.sanitizeCapability(capability)
    };
  }

  /**
   * Process multiple capabilities at once
   */
  async processMultiple(toolId, capabilityKeys, context) {
    const results = {
      approved: [],
      pending: [],
      rejected: [],
      conditionsPending: []
    };

    for (const key of capabilityKeys) {
      const result = await this.processRequest(toolId, key, context);

      if (result.approved) {
        results.approved.push({ key, ...result });
      } else if (result.status === 'conditions_pending') {
        results.conditionsPending.push({ key, ...result });
      } else if (result.status === 'pending_review') {
        results.pending.push({ key, ...result });
      } else {
        results.rejected.push({ key, ...result });
      }
    }

    return results;
  }

  /**
   * Grant a capability to a tool
   */
  async grantCapability(toolId, capabilityKey, capability, context, approvalType) {
    const result = await pool.query(`
      INSERT INTO tool_capabilities (
        tool_id,
        capability_id,
        capability_key,
        status,
        approval_type,
        approved_by,
        approved_at,
        conditions_required,
        conditions_met,
        justification
      ) VALUES ($1, $2, $3, 'approved', $4, $5, NOW(), $6, $6, $7)
      ON CONFLICT (tool_id, capability_key) DO UPDATE SET
        status = 'approved',
        approval_type = $4,
        approved_by = $5,
        approved_at = NOW(),
        conditions_met = $6
      RETURNING *
    `, [
      toolId,
      capability.id,
      capabilityKey,
      approvalType,
      approvalType === 'auto' ? null : context.userId,
      JSON.stringify(capability.requires_conditions || []),
      context.justification || null
    ]);

    // Log the grant
    await this.logCapabilityAction(toolId, capabilityKey, 'granted', {
      approvalType,
      userId: context.userId
    });

    return result.rows[0];
  }

  /**
   * Queue a capability for manual review
   */
  async queueForManualReview(toolId, capabilityKey, capability, context) {
    const requestId = this.generateRequestId();

    // Create pending grant
    await pool.query(`
      INSERT INTO tool_capabilities (
        tool_id,
        capability_id,
        capability_key,
        status,
        conditions_required,
        justification
      ) VALUES ($1, $2, $3, 'pending', $4, $5)
      ON CONFLICT (tool_id, capability_key) DO UPDATE SET
        status = 'pending',
        requested_at = NOW(),
        justification = $5
    `, [
      toolId,
      capability.id,
      capabilityKey,
      JSON.stringify(capability.requires_conditions || []),
      context.justification || null
    ]);

    // Create request record
    await pool.query(`
      INSERT INTO capability_requests (
        request_id,
        user_id,
        tool_id,
        tool_name,
        request_payload,
        capabilities_requested,
        status
      ) VALUES ($1, $2, $3, $4, $5, $6, 'pending')
    `, [
      requestId,
      context.userId,
      toolId,
      context.toolName || null,
      JSON.stringify({ capability: capabilityKey, context }),
      JSON.stringify([capabilityKey])
    ]);

    // Log the request
    await this.logCapabilityAction(toolId, capabilityKey, 'requested', {
      requestId,
      userId: context.userId
    });

    return {
      approved: false,
      status: 'pending_review',
      reason: 'manual_review_required',
      message: 'This capability requires manual review by an administrator',
      requestId,
      capability: this.sanitizeCapability(capability)
    };
  }

  /**
   * Admin approve a pending capability
   */
  async adminApprove(toolId, capabilityKey, adminId, notes = null) {
    const capability = await catalogService.getCapability(capabilityKey);

    if (!capability) {
      return { success: false, error: 'Capability not found' };
    }

    await pool.query(`
      UPDATE tool_capabilities
      SET status = 'approved',
          approval_type = 'manual',
          approved_by = $3,
          approved_at = NOW()
      WHERE tool_id = $1 AND capability_key = $2
    `, [toolId, capabilityKey, adminId]);

    // Update request record if exists
    await pool.query(`
      UPDATE capability_requests
      SET status = 'approved',
          processed_by = 'admin',
          processed_at = NOW(),
          processing_notes = $3,
          capabilities_approved = $4
      WHERE tool_id = $1 AND status = 'pending'
        AND capabilities_requested @> $4
    `, [toolId, notes, JSON.stringify([capabilityKey])]);

    await this.logCapabilityAction(toolId, capabilityKey, 'admin_approved', {
      adminId,
      notes
    });

    return { success: true };
  }

  /**
   * Admin deny a pending capability
   */
  async adminDeny(toolId, capabilityKey, adminId, reason) {
    await pool.query(`
      UPDATE tool_capabilities
      SET status = 'denied',
          approval_type = 'manual',
          approved_by = $3,
          approved_at = NOW()
      WHERE tool_id = $1 AND capability_key = $2
    `, [toolId, capabilityKey, adminId]);

    await pool.query(`
      UPDATE capability_requests
      SET status = 'denied',
          processed_by = 'admin',
          processed_at = NOW(),
          processing_notes = $3,
          capabilities_denied = $4
      WHERE tool_id = $1 AND status = 'pending'
        AND capabilities_requested @> $4
    `, [toolId, reason, JSON.stringify([capabilityKey])]);

    await this.logCapabilityAction(toolId, capabilityKey, 'admin_denied', {
      adminId,
      reason
    });

    return { success: true };
  }

  /**
   * Revoke a capability from a tool
   */
  async revokeCapability(toolId, capabilityKey, userId, reason) {
    await pool.query(`
      UPDATE tool_capabilities
      SET status = 'revoked'
      WHERE tool_id = $1 AND capability_key = $2
    `, [toolId, capabilityKey]);

    await this.logCapabilityAction(toolId, capabilityKey, 'revoked', {
      userId,
      reason
    });

    return { success: true };
  }

  /**
   * Get pending approvals for admin
   */
  async getPendingApprovals() {
    const result = await pool.query(`
      SELECT
        tc.*,
        c.name as capability_name,
        c.description as capability_description,
        c.risk_level,
        t.name as tool_name,
        u.email as user_email
      FROM tool_capabilities tc
      JOIN capabilities c ON tc.capability_key = c.capability_key
      JOIN tools t ON tc.tool_id = t.id
      JOIN users u ON t.user_id = u.id
      WHERE tc.status = 'pending'
      ORDER BY tc.requested_at
    `);

    return result.rows;
  }

  /**
   * Get capabilities for a tool
   */
  async getToolCapabilities(toolId) {
    const result = await pool.query(`
      SELECT
        tc.*,
        c.name as capability_name,
        c.description,
        c.risk_level,
        c.category_key,
        c.default_rate_limit,
        c.credits_per_call
      FROM tool_capabilities tc
      JOIN capabilities c ON tc.capability_key = c.capability_key
      WHERE tc.tool_id = $1
      ORDER BY c.category_key, tc.capability_key
    `, [toolId]);

    return result.rows;
  }

  /**
   * Check if a tool has a specific capability
   */
  async hasCapability(toolId, capabilityKey) {
    const result = await pool.query(`
      SELECT id FROM tool_capabilities
      WHERE tool_id = $1 AND capability_key = $2 AND status = 'approved'
    `, [toolId, capabilityKey]);

    return result.rows.length > 0;
  }

  /**
   * Log capability action for audit
   */
  async logCapabilityAction(toolId, capabilityKey, action, details) {
    await pool.query(`
      INSERT INTO capability_audit_log (tool_id, capability_key, action, details)
      VALUES ($1, $2, $3, $4)
    `, [toolId, capabilityKey, action, JSON.stringify(details)]);
  }

  /**
   * Generate unique request ID
   */
  generateRequestId() {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `cap-${timestamp}-${random}`;
  }

  /**
   * Sanitize capability for response (remove internal fields)
   */
  sanitizeCapability(capability) {
    return {
      key: capability.capability_key,
      name: capability.name,
      description: capability.description,
      category: capability.category_key,
      riskLevel: capability.risk_level,
      rateLimit: capability.default_rate_limit,
      creditsPerCall: capability.credits_per_call,
      requiresConditions: capability.requires_conditions || []
    };
  }
}

module.exports = new AutoApprover();
