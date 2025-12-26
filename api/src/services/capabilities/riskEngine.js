/**
 * Risk Assessment Engine
 * Evaluates risk levels and determines approval requirements
 */

const pool = require('../../config/database');
const catalogService = require('./catalogService');

class RiskEngine {
  /**
   * Assess risk for a capability request
   */
  async assessRisk(capabilityKey, context = {}) {
    const capability = await catalogService.getCapability(capabilityKey);

    if (!capability) {
      return {
        allowed: false,
        reason: 'capability_not_found',
        message: `Capability '${capabilityKey}' does not exist or is not active`
      };
    }

    // Check tier requirements
    if (context.userTier) {
      const tierAllowed = this.checkTierAccess(context.userTier, capability.min_tier);
      if (!tierAllowed) {
        return {
          allowed: false,
          reason: 'tier_insufficient',
          message: `This capability requires ${capability.min_tier} tier or higher`,
          requiredTier: capability.min_tier,
          currentTier: context.userTier
        };
      }
    }

    // Check beta access
    if (capability.is_beta && !context.hasBetaAccess) {
      return {
        allowed: false,
        reason: 'beta_access_required',
        message: 'This capability is in beta and requires beta access'
      };
    }

    // Return assessment
    return {
      allowed: true,
      capability: capability,
      riskLevel: capability.risk_level,
      autoApprove: capability.auto_approve,
      conditions: capability.requires_conditions || [],
      rateLimit: capability.default_rate_limit,
      creditsPerCall: capability.credits_per_call,
      assessment: this.buildAssessment(capability, context)
    };
  }

  /**
   * Check if user tier has access to capability tier
   */
  checkTierAccess(userTier, requiredTier) {
    const tierOrder = ['free', 'basic', 'pro', 'enterprise'];
    const userIndex = tierOrder.indexOf(userTier || 'free');
    const requiredIndex = tierOrder.indexOf(requiredTier || 'free');
    return userIndex >= requiredIndex;
  }

  /**
   * Build detailed risk assessment
   */
  buildAssessment(capability, context) {
    const assessment = {
      capabilityKey: capability.capability_key,
      riskFactors: [],
      mitigations: [],
      score: 0
    };

    // Base risk score
    const riskScores = { low: 1, medium: 5, high: 10 };
    assessment.score = riskScores[capability.risk_level] || 5;

    // Analyze risk factors
    if (capability.risk_level === 'high') {
      assessment.riskFactors.push({
        factor: 'high_risk_operation',
        description: 'This operation has significant system impact',
        severity: 'high'
      });
    }

    if (capability.credits_per_call > 10) {
      assessment.riskFactors.push({
        factor: 'high_cost',
        description: `Each call costs ${capability.credits_per_call} credits`,
        severity: 'medium'
      });
      assessment.score += 2;
    }

    // Check for external interactions
    if (capability.category_key === 'smtp' || capability.category_key === 'comm') {
      assessment.riskFactors.push({
        factor: 'external_communication',
        description: 'This capability can send external communications',
        severity: 'medium'
      });
      assessment.score += 3;
    }

    // Check for data access
    if (capability.category_key === 'db' || capability.category_key === 'storage') {
      assessment.riskFactors.push({
        factor: 'data_access',
        description: 'This capability accesses or modifies data',
        severity: 'low'
      });
    }

    // Add mitigations based on conditions
    const conditions = capability.requires_conditions || [];
    for (const condition of conditions) {
      assessment.mitigations.push({
        condition: condition,
        description: this.getConditionDescription(condition)
      });
    }

    // Rate limiting mitigation
    if (capability.default_rate_limit) {
      assessment.mitigations.push({
        condition: 'rate_limit',
        description: `Rate limited to ${capability.default_rate_limit}`
      });
    }

    return assessment;
  }

  /**
   * Get human-readable condition description
   */
  getConditionDescription(condition) {
    const descriptions = {
      'domain_verification': 'Domain ownership must be verified via DNS',
      'rate_limit': 'Request rate is limited',
      'credit_balance': 'Sufficient credit balance required',
      'oauth_connection': 'OAuth connection to external service required',
      'admin_approval': 'Administrator approval required',
      'email_verification': 'Email address must be verified',
      'tool_ownership': 'Must own the target tool',
      'user_consent': 'End-user consent required',
      'payment_method': 'Valid payment method on file required',
      'ssl_domain': 'Domain must have valid SSL certificate',
      'api_key_valid': 'Valid API key for external service required'
    };
    return descriptions[condition] || `Condition: ${condition}`;
  }

  /**
   * Batch assess multiple capabilities
   */
  async assessMultiple(capabilityKeys, context = {}) {
    const results = {};
    for (const key of capabilityKeys) {
      results[key] = await this.assessRisk(key, context);
    }
    return results;
  }

  /**
   * Get overall risk score for a set of capabilities
   */
  async calculateCombinedRisk(capabilityKeys, context = {}) {
    const assessments = await this.assessMultiple(capabilityKeys, context);

    let totalScore = 0;
    let highRiskCount = 0;
    let mediumRiskCount = 0;
    let lowRiskCount = 0;
    const allConditions = new Set();

    for (const [key, assessment] of Object.entries(assessments)) {
      if (assessment.allowed) {
        totalScore += assessment.assessment?.score || 0;

        if (assessment.riskLevel === 'high') highRiskCount++;
        else if (assessment.riskLevel === 'medium') mediumRiskCount++;
        else lowRiskCount++;

        for (const condition of assessment.conditions || []) {
          allConditions.add(condition);
        }
      }
    }

    // Calculate combined risk level
    let combinedLevel = 'low';
    if (highRiskCount > 0 || totalScore > 20) {
      combinedLevel = 'high';
    } else if (mediumRiskCount > 2 || totalScore > 10) {
      combinedLevel = 'medium';
    }

    return {
      totalScore,
      combinedLevel,
      breakdown: {
        high: highRiskCount,
        medium: mediumRiskCount,
        low: lowRiskCount
      },
      requiredConditions: Array.from(allConditions),
      assessments
    };
  }
}

module.exports = new RiskEngine();
