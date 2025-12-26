/**
 * Capability Catalog Service
 * Manages the catalog of available capabilities
 */

const pool = require('../../config/database');

class CatalogService {
  /**
   * Get all capability categories
   */
  async getCategories() {
    const result = await pool.query(`
      SELECT key, name, description, icon, sort_order
      FROM capability_categories
      ORDER BY sort_order
    `);
    return result.rows;
  }

  /**
   * Get all capabilities, optionally filtered
   */
  async getCapabilities(filters = {}) {
    let query = `
      SELECT
        c.*,
        cc.name as category_name,
        cc.icon as category_icon
      FROM capabilities c
      JOIN capability_categories cc ON c.category_key = cc.key
      WHERE c.is_active = true
    `;
    const params = [];
    let paramIndex = 1;

    if (filters.category) {
      query += ` AND c.category_key = $${paramIndex++}`;
      params.push(filters.category);
    }

    if (filters.riskLevel) {
      query += ` AND c.risk_level = $${paramIndex++}`;
      params.push(filters.riskLevel);
    }

    if (filters.autoApprove !== undefined) {
      query += ` AND c.auto_approve = $${paramIndex++}`;
      params.push(filters.autoApprove);
    }

    if (filters.minTier) {
      const tierOrder = ['free', 'basic', 'pro', 'enterprise'];
      const minIndex = tierOrder.indexOf(filters.minTier);
      const allowedTiers = tierOrder.slice(0, minIndex + 1);
      query += ` AND c.min_tier = ANY($${paramIndex++})`;
      params.push(allowedTiers);
    }

    query += ' ORDER BY cc.sort_order, c.capability_key';

    const result = await pool.query(query, params);
    return result.rows;
  }

  /**
   * Get a single capability by key
   */
  async getCapability(capabilityKey) {
    const result = await pool.query(`
      SELECT
        c.*,
        cc.name as category_name,
        cc.icon as category_icon
      FROM capabilities c
      JOIN capability_categories cc ON c.category_key = cc.key
      WHERE c.capability_key = $1 AND c.is_active = true
    `, [capabilityKey]);

    return result.rows[0] || null;
  }

  /**
   * Get capabilities grouped by category
   */
  async getCapabilitiesByCategory() {
    const categories = await this.getCategories();
    const capabilities = await this.getCapabilities();

    const grouped = {};
    for (const cat of categories) {
      grouped[cat.key] = {
        ...cat,
        capabilities: capabilities.filter(c => c.category_key === cat.key)
      };
    }

    return grouped;
  }

  /**
   * Check if a capability exists and is active
   */
  async capabilityExists(capabilityKey) {
    const result = await pool.query(`
      SELECT id FROM capabilities
      WHERE capability_key = $1 AND is_active = true
    `, [capabilityKey]);
    return result.rows.length > 0;
  }

  /**
   * Get capabilities that require specific conditions
   */
  async getCapabilitiesWithConditions() {
    const result = await pool.query(`
      SELECT capability_key, name, requires_conditions, risk_level
      FROM capabilities
      WHERE is_active = true
        AND jsonb_array_length(requires_conditions) > 0
      ORDER BY capability_key
    `);
    return result.rows;
  }

  /**
   * Get capabilities available for a specific tier
   */
  async getCapabilitiesForTier(tier) {
    const tierOrder = ['free', 'basic', 'pro', 'enterprise'];
    const tierIndex = tierOrder.indexOf(tier);
    const allowedTiers = tierOrder.slice(0, tierIndex + 1);

    const result = await pool.query(`
      SELECT
        c.*,
        cc.name as category_name
      FROM capabilities c
      JOIN capability_categories cc ON c.category_key = cc.key
      WHERE c.is_active = true
        AND c.min_tier = ANY($1)
      ORDER BY cc.sort_order, c.capability_key
    `, [allowedTiers]);

    return result.rows;
  }

  /**
   * Get capability statistics
   */
  async getStats() {
    const result = await pool.query(`
      SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE risk_level = 'low') as low_risk,
        COUNT(*) FILTER (WHERE risk_level = 'medium') as medium_risk,
        COUNT(*) FILTER (WHERE risk_level = 'high') as high_risk,
        COUNT(*) FILTER (WHERE auto_approve = true) as auto_approve,
        COUNT(*) FILTER (WHERE auto_approve = false) as manual_approve,
        COUNT(DISTINCT category_key) as categories
      FROM capabilities
      WHERE is_active = true
    `);
    return result.rows[0];
  }

  /**
   * Search capabilities by name or description
   */
  async searchCapabilities(searchTerm) {
    const result = await pool.query(`
      SELECT
        c.*,
        cc.name as category_name,
        cc.icon as category_icon
      FROM capabilities c
      JOIN capability_categories cc ON c.category_key = cc.key
      WHERE c.is_active = true
        AND (
          c.name ILIKE $1
          OR c.description ILIKE $1
          OR c.capability_key ILIKE $1
        )
      ORDER BY
        CASE WHEN c.name ILIKE $1 THEN 0 ELSE 1 END,
        c.capability_key
    `, [`%${searchTerm}%`]);

    return result.rows;
  }
}

module.exports = new CatalogService();
