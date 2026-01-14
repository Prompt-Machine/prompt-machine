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

// Capability handlers
const dnsHandler = require('./handlers/dns');
const smtpHandler = require('./handlers/smtp');
const storageHandler = require('./handlers/storage');
const aiHandler = require('./handlers/ai');
const dbHandler = require('./handlers/db');
const validateHandler = require('./handlers/validate');
const securityHandler = require('./handlers/security');
const processHandler = require('./handlers/process');
const commHandler = require('./handlers/comm');
const webHandler = require('./handlers/web');
const subtoolHandler = require('./handlers/subtool');
const textHandler = require('./handlers/text');
const mathHandler = require('./handlers/math');
const formatHandler = require('./handlers/format');
const chartHandler = require('./handlers/chart');
const timeHandler = require('./handlers/time');
const geoHandler = require('./handlers/geo');
const docHandler = require('./handlers/doc');
const seoHandler = require('./handlers/seo');
const ecommerceHandler = require('./handlers/ecommerce');
const socialHandler = require('./handlers/social');
const legalHandler = require('./handlers/legal');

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
   * Execute a capability directly
   * Used by PE 2.5 runtime to execute capability placeholders
   * @param {string} capabilityKey - e.g., 'dns.lookup.mx', 'smtp.test.connection'
   * @param {object} params - Parameters for the capability
   * @param {object} context - Context (toolId, userId, etc.)
   * @returns {Promise<object>} - Result from the capability handler
   */
  async executeCapability(capabilityKey, params, context = {}) {
    // Determine which handler to use based on capability category
    const category = capabilityKey.split('.')[0];

    const handlerMap = {
      'dns': dnsHandler,
      'smtp': smtpHandler,
      'storage': storageHandler,
      'ai': aiHandler,
      'db': dbHandler,
      'validate': validateHandler,
      'security': securityHandler,
      'process': processHandler,
      'comm': commHandler,
      'web': webHandler,
      'subtool': subtoolHandler,
      'text': textHandler,
      'math': mathHandler,
      'format': formatHandler,
      'chart': chartHandler,
      'time': timeHandler,
      'geo': geoHandler,
      'doc': docHandler,
      'seo': seoHandler,
      'ecommerce': ecommerceHandler,
      'social': socialHandler,
      'legal': legalHandler
    };

    const handler = handlerMap[category];
    if (!handler) {
      throw new Error(`No handler found for capability category: ${category}`);
    }

    // Log capability usage for analytics
    try {
      if (context.toolId) {
        await this.usage.recordUsage(
          context.userId || null,
          context.toolId,
          capabilityKey,
          0 // credits consumed
        );
      }
    } catch (trackError) {
      console.warn('Failed to track capability usage:', trackError.message);
    }

    // Execute the capability
    try {
      const result = await handler.execute(capabilityKey, params, context);
      return {
        success: true,
        capability: capabilityKey,
        result
      };
    } catch (error) {
      console.error(`Capability execution error [${capabilityKey}]:`, error);
      return {
        success: false,
        capability: capabilityKey,
        error: error.message
      };
    }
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
- web: Web page fetching, content extraction
- subtool: Nested tool deployments (sub-tools with isolated storage)
- text: Text processing (case transform, slugify, count, extract, search/replace)
- math: Math operations (arithmetic, stats, conversions, financial calculations)
- format: Data formatting (numbers, currency, dates, phone, bytes, masks)
- chart: Chart data preparation (line, bar, pie, scatter, histogram, trends)
- time: Date/time operations (parse, format, diff, add, timezone, business days)
- geo: Geographic calculations (distance, bearing, bounds, center, nearby)
- doc: Document generation (markdown, HTML, tables, templates, TOC)
- seo: SEO utilities (meta tags, keywords, readability, schema.org, OpenGraph)
- ecommerce: E-commerce (cart, pricing, tax, shipping, inventory, coupons)
- social: Social media (share URLs, post formatting, hashtags, engagement)
- legal: Legal documents (disclaimers, privacy, terms, GDPR, cookies)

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
