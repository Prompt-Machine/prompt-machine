/**
 * Capability System API Routes
 * Handles all capability-related HTTP endpoints
 */

const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const requireAdmin = authorize(['admin', 'superadmin']);
const capabilityService = require('../services/capabilities');

/**
 * @route GET /api/capabilities
 * @desc Get capability catalog
 */
router.get('/', authenticate, async (req, res) => {
  try {
    const catalog = await capabilityService.getCatalog();
    res.json({
      success: true,
      catalog
    });
  } catch (error) {
    console.error('Error getting capability catalog:', error);
    res.status(500).json({ error: 'Failed to get capability catalog' });
  }
});

/**
 * @route GET /api/capabilities/stats
 * @desc Get capability statistics
 */
router.get('/stats', authenticate, async (req, res) => {
  try {
    const stats = await capabilityService.getStats();
    res.json({
      success: true,
      stats
    });
  } catch (error) {
    console.error('Error getting capability stats:', error);
    res.status(500).json({ error: 'Failed to get capability stats' });
  }
});

/**
 * @route GET /api/capabilities/search
 * @desc Search capabilities
 */
router.get('/search', authenticate, async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) {
      return res.status(400).json({ error: 'Search query is required' });
    }

    const results = await capabilityService.catalog.searchCapabilities(q);
    res.json({
      success: true,
      results
    });
  } catch (error) {
    console.error('Error searching capabilities:', error);
    res.status(500).json({ error: 'Failed to search capabilities' });
  }
});

/**
 * @route GET /api/capabilities/protocol
 * @desc Get protocol documentation
 */
router.get('/protocol', authenticate, async (req, res) => {
  try {
    const docs = capabilityService.getProtocolDocs();
    res.json({
      success: true,
      protocol: docs
    });
  } catch (error) {
    console.error('Error getting protocol docs:', error);
    res.status(500).json({ error: 'Failed to get protocol documentation' });
  }
});

/**
 * @route POST /api/capabilities/request
 * @desc Process a capability request (main AI endpoint)
 */
router.post('/request', authenticate, async (req, res) => {
  try {
    const context = {
      userId: req.user.id,
      userTier: req.user.tier || 'free',
      hasBetaAccess: req.user.beta_access || false
    };

    const result = await capabilityService.processRequest(req.body, context);
    res.json(result);
  } catch (error) {
    console.error('Error processing capability request:', error);
    res.status(500).json({
      success: false,
      error: 'processing_error',
      message: error.message
    });
  }
});

/**
 * @route GET /api/capabilities/tool/:toolId
 * @desc Get capabilities for a specific tool
 */
router.get('/tool/:toolId', authenticate, async (req, res) => {
  try {
    const { toolId } = req.params;
    const capabilities = await capabilityService.getToolCapabilities(toolId);
    const resources = await capabilityService.getToolResources(toolId);

    res.json({
      success: true,
      toolId,
      capabilities,
      resources
    });
  } catch (error) {
    console.error('Error getting tool capabilities:', error);
    res.status(500).json({ error: 'Failed to get tool capabilities' });
  }
});

/**
 * @route POST /api/capabilities/tool/:toolId/request
 * @desc Request capabilities for a tool
 */
router.post('/tool/:toolId/request', authenticate, async (req, res) => {
  try {
    const { toolId } = req.params;
    const { capabilities, justification, configs } = req.body;

    if (!capabilities || !Array.isArray(capabilities)) {
      return res.status(400).json({ error: 'capabilities array is required' });
    }

    const context = {
      userId: req.user.id,
      userTier: req.user.tier || 'free',
      toolId,
      justification
    };

    const request = {
      type: 'capability_request',
      toolId,
      capabilities,
      justification,
      configs
    };

    const result = await capabilityService.processRequest(request, context);
    res.json(result);
  } catch (error) {
    console.error('Error requesting capabilities:', error);
    res.status(500).json({ error: 'Failed to request capabilities' });
  }
});

/**
 * @route POST /api/capabilities/tool/:toolId/execute
 * @desc Execute a capability for a tool
 */
router.post('/tool/:toolId/execute', authenticate, async (req, res) => {
  try {
    const { toolId } = req.params;
    const { capability, params } = req.body;

    if (!capability) {
      return res.status(400).json({ error: 'capability key is required' });
    }

    const context = {
      userId: req.user.id,
      toolId
    };

    const request = {
      type: 'capability_execute',
      toolId,
      capability,
      params
    };

    const result = await capabilityService.processRequest(request, context);
    res.json(result);
  } catch (error) {
    console.error('Error executing capability:', error);
    res.status(500).json({ error: 'Failed to execute capability' });
  }
});

/**
 * @route DELETE /api/capabilities/tool/:toolId/:capabilityKey
 * @desc Revoke a capability from a tool
 */
router.delete('/tool/:toolId/:capabilityKey', authenticate, async (req, res) => {
  try {
    const { toolId, capabilityKey } = req.params;
    const { reason } = req.body;

    const result = await capabilityService.revokeCapability(
      toolId,
      capabilityKey,
      req.user.id,
      reason || 'User revoked'
    );

    res.json({
      success: true,
      message: 'Capability revoked'
    });
  } catch (error) {
    console.error('Error revoking capability:', error);
    res.status(500).json({ error: 'Failed to revoke capability' });
  }
});

/**
 * @route GET /api/capabilities/usage
 * @desc Get usage statistics for current user
 */
router.get('/usage', authenticate, async (req, res) => {
  try {
    const { period, toolId } = req.query;
    const usage = await capabilityService.getUsageBreakdown(
      req.user.id,
      toolId || null,
      period || 'month'
    );

    res.json({
      success: true,
      usage
    });
  } catch (error) {
    console.error('Error getting usage:', error);
    res.status(500).json({ error: 'Failed to get usage statistics' });
  }
});

/**
 * @route POST /api/capabilities/verify-domain
 * @desc Start domain verification
 */
router.post('/verify-domain', authenticate, async (req, res) => {
  try {
    const { domain, toolId } = req.body;

    if (!domain) {
      return res.status(400).json({ error: 'domain is required' });
    }

    const result = await capabilityService.verifyDomain(
      req.user.id,
      domain,
      toolId || null
    );

    res.json({
      success: true,
      verification: result
    });
  } catch (error) {
    console.error('Error starting domain verification:', error);
    res.status(500).json({ error: 'Failed to start domain verification' });
  }
});

/**
 * @route POST /api/capabilities/check-domain
 * @desc Check domain verification status
 */
router.post('/check-domain', authenticate, async (req, res) => {
  try {
    const { domain } = req.body;
    const dns = require('dns').promises;

    if (!domain) {
      return res.status(400).json({ error: 'domain is required' });
    }

    // Get expected token from database
    const pool = require('../config/database');
    const dbResult = await pool.query(`
      SELECT verification_token
      FROM domain_verifications
      WHERE user_id = $1 AND domain = $2 AND status = 'pending'
    `, [req.user.id, domain]);

    if (dbResult.rows.length === 0) {
      return res.status(404).json({ error: 'No pending verification found for this domain' });
    }

    const expectedToken = dbResult.rows[0].verification_token;

    // Check DNS TXT record
    try {
      const records = await dns.resolveTxt(`_prompt-machine-verify.${domain}`);
      const flatRecords = records.map(r => r.join('')).join('');

      if (flatRecords.includes(`pm-verify=${expectedToken}`)) {
        // Mark as verified
        await pool.query(`
          UPDATE domain_verifications
          SET status = 'verified', verified_at = NOW()
          WHERE user_id = $1 AND domain = $2
        `, [req.user.id, domain]);

        res.json({
          success: true,
          verified: true,
          message: 'Domain verified successfully'
        });
      } else {
        // Update check count
        await pool.query(`
          UPDATE domain_verifications
          SET check_count = check_count + 1, last_check_at = NOW()
          WHERE user_id = $1 AND domain = $2
        `, [req.user.id, domain]);

        res.json({
          success: true,
          verified: false,
          message: 'Verification token not found in DNS records'
        });
      }
    } catch (dnsError) {
      res.json({
        success: true,
        verified: false,
        message: 'Could not resolve DNS record. Please ensure the TXT record is set correctly.'
      });
    }
  } catch (error) {
    console.error('Error checking domain:', error);
    res.status(500).json({ error: 'Failed to check domain verification' });
  }
});

// ============== Admin Routes ==============

/**
 * @route GET /api/capabilities/admin/pending
 * @desc Get pending capability approvals (admin only)
 */
router.get('/admin/pending', authenticate, requireAdmin, async (req, res) => {
  try {
    const pending = await capabilityService.getPendingApprovals();
    res.json({
      success: true,
      pending
    });
  } catch (error) {
    console.error('Error getting pending approvals:', error);
    res.status(500).json({ error: 'Failed to get pending approvals' });
  }
});

/**
 * @route POST /api/capabilities/admin/approve
 * @desc Approve a capability request (admin only)
 */
router.post('/admin/approve', authenticate, requireAdmin, async (req, res) => {
  try {
    const { toolId, capabilityKey, notes } = req.body;

    if (!toolId || !capabilityKey) {
      return res.status(400).json({ error: 'toolId and capabilityKey are required' });
    }

    const result = await capabilityService.adminApprove(
      toolId,
      capabilityKey,
      req.user.id,
      notes
    );

    res.json({
      success: true,
      message: 'Capability approved'
    });
  } catch (error) {
    console.error('Error approving capability:', error);
    res.status(500).json({ error: 'Failed to approve capability' });
  }
});

/**
 * @route POST /api/capabilities/admin/deny
 * @desc Deny a capability request (admin only)
 */
router.post('/admin/deny', authenticate, requireAdmin, async (req, res) => {
  try {
    const { toolId, capabilityKey, reason } = req.body;

    if (!toolId || !capabilityKey) {
      return res.status(400).json({ error: 'toolId and capabilityKey are required' });
    }

    const result = await capabilityService.adminDeny(
      toolId,
      capabilityKey,
      req.user.id,
      reason || 'Denied by administrator'
    );

    res.json({
      success: true,
      message: 'Capability denied'
    });
  } catch (error) {
    console.error('Error denying capability:', error);
    res.status(500).json({ error: 'Failed to deny capability' });
  }
});

/**
 * @route GET /api/capabilities/admin/audit
 * @desc Get audit log (admin only)
 */
router.get('/admin/audit', authenticate, requireAdmin, async (req, res) => {
  try {
    const { limit = 100, offset = 0, toolId, userId, action } = req.query;

    const pool = require('../config/database');
    let query = `
      SELECT cal.*, u.email as user_email
      FROM capability_audit_log cal
      LEFT JOIN users u ON cal.user_id = u.id
      WHERE 1=1
    `;
    const params = [];
    let paramIndex = 1;

    if (toolId) {
      query += ` AND cal.tool_id = $${paramIndex++}`;
      params.push(toolId);
    }
    if (userId) {
      query += ` AND cal.user_id = $${paramIndex++}`;
      params.push(userId);
    }
    if (action) {
      query += ` AND cal.action = $${paramIndex++}`;
      params.push(action);
    }

    query += ` ORDER BY cal.created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
    params.push(parseInt(limit), parseInt(offset));

    const result = await pool.query(query, params);

    res.json({
      success: true,
      audit: result.rows
    });
  } catch (error) {
    console.error('Error getting audit log:', error);
    res.status(500).json({ error: 'Failed to get audit log' });
  }
});

module.exports = router;
