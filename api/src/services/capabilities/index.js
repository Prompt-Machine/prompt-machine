/**
 * Capability System - Main Entry Point
 * Provides unified access to all capability services
 */

const catalogService = require('./catalogService');
const riskEngine = require('./riskEngine');
const conditionChecker = require('./conditionChecker');
const autoApprover = require('./autoApprover');
const usageTracker = require('./usageTracker');
const provisionerService = require('./provisionerService');
const requestHandler = require('./requestHandler');

/**
 * Main Capability Service
 * Orchestrates all capability operations
 */
class CapabilityService {
  constructor() {
    this.catalog = catalogService;
    this.risk = riskEngine;
    this.conditions = conditionChecker;
    this.approver = autoApprover;
    this.usage = usageTracker;
    this.provisioner = provisionerService;
    this.handler = requestHandler;
  }

  /**
   * Process a capability request from PE 2.5
   * Main entry point for the AI capability protocol
   */
  async processRequest(request, context) {
    return await this.handler.processRequest(request, context);
  }

  /**
   * Quick check: can a tool use a capability
   */
  async canUse(toolId, capabilityKey) {
    return await this.approver.hasCapability(toolId, capabilityKey);
  }

  /**
   * Quick request: request a capability for a tool
   */
  async requestCapability(toolId, capabilityKey, context) {
    return await this.approver.processRequest(toolId, capabilityKey, context);
  }

  /**
   * Get all capabilities for a tool
   */
  async getToolCapabilities(toolId) {
    return await this.approver.getToolCapabilities(toolId);
  }

  /**
   * Get capability catalog
   */
  async getCatalog() {
    return await this.catalog.getCapabilitiesByCategory();
  }

  /**
   * Get catalog statistics
   */
  async getStats() {
    return await this.catalog.getStats();
  }

  /**
   * Get pending admin approvals
   */
  async getPendingApprovals() {
    return await this.approver.getPendingApprovals();
  }

  /**
   * Admin approve a capability
   */
  async adminApprove(toolId, capabilityKey, adminId, notes) {
    return await this.approver.adminApprove(toolId, capabilityKey, adminId, notes);
  }

  /**
   * Admin deny a capability
   */
  async adminDeny(toolId, capabilityKey, adminId, reason) {
    return await this.approver.adminDeny(toolId, capabilityKey, adminId, reason);
  }

  /**
   * Revoke a capability
   */
  async revokeCapability(toolId, capabilityKey, userId, reason) {
    return await this.approver.revokeCapability(toolId, capabilityKey, userId, reason);
  }

  /**
   * Get usage statistics
   */
  async getUsage(userId, toolId, period) {
    if (toolId) {
      return await this.usage.getToolUsage(toolId, period);
    }
    return await this.usage.getUserUsage(userId, period);
  }

  /**
   * Get detailed usage breakdown
   */
  async getUsageBreakdown(userId, toolId, period) {
    return await this.usage.getUsageBreakdown(userId, toolId, period);
  }

  /**
   * Get provisioned resources for a tool
   */
  async getToolResources(toolId) {
    return await this.provisioner.getToolResources(toolId);
  }

  /**
   * Deprovision all resources for a tool
   */
  async deprovisionTool(toolId) {
    return await this.provisioner.deprovision(toolId);
  }

  /**
   * Start domain verification
   */
  async verifyDomain(userId, domain, toolId) {
    return await this.conditions.initiateDomainVerification(userId, domain, toolId);
  }

  /**
   * Get protocol documentation
   */
  getProtocolDocs() {
    return this.handler.getProtocolDocumentation();
  }

  /**
   * Build PE 2.5 system prompt extension for capabilities
   */
  getSystemPromptExtension() {
    return `
## Capability System

You have access to a capability system that allows tools to request server-side functionality.
Use the capability protocol to request and use capabilities.

### Available Capability Categories:
- storage: User data storage, file storage, session storage
- dns: DNS lookups, MX records, domain validation
- smtp: SMTP testing, email validation, sending
- ai: Text generation, image processing, embeddings
- process: PDF generation, image manipulation, file conversion
- comm: Webhooks, notifications, messaging
- schedule: Delayed tasks, cron jobs
- user: User preferences, authentication
- validate: Input validation, format checking
- security: Encryption, hashing, tokens
- reputation: IP/domain reputation, blacklist checking
- payment: Payments (requires admin approval)
- integrate: External service integrations
- realtime: Live updates, WebSockets
- tool: Analytics, sharing, cross-tool features
- db: Custom database tables
- api: Custom API endpoints

### Request Protocol:

To query available capabilities:
\`\`\`json
{
  "type": "capability_query",
  "query": { "type": "catalog" }
}
\`\`\`

To request capabilities for a tool:
\`\`\`json
{
  "type": "capability_request",
  "toolId": "tool-uuid",
  "capabilities": ["dns.lookup.mx", "smtp.test.connection"],
  "justification": "Required for email validation feature",
  "configs": {
    "smtp.test.connection": { "ports": [25, 587, 465] }
  }
}
\`\`\`

To execute an approved capability:
\`\`\`json
{
  "type": "capability_execute",
  "capability": "dns.lookup.mx",
  "params": { "domain": "example.com" }
}
\`\`\`

### Risk Levels:
- Low: Auto-approved immediately (DNS lookups, basic validation, etc.)
- Medium: Auto-approved with conditions (rate limits, domain verification)
- High: Requires admin approval (payments, external integrations)

When building tools that need server-side functionality, use this protocol to request
the necessary capabilities. The system will handle approval and provisioning automatically.
`;
  }
}

// Export singleton instance
module.exports = new CapabilityService();

// Also export individual services for direct access
module.exports.catalogService = catalogService;
module.exports.riskEngine = riskEngine;
module.exports.conditionChecker = conditionChecker;
module.exports.autoApprover = autoApprover;
module.exports.usageTracker = usageTracker;
module.exports.provisionerService = provisionerService;
module.exports.requestHandler = requestHandler;
