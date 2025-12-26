/**
 * Usage Tracker Service
 * Tracks capability usage for rate limiting and billing
 */

const pool = require('../../config/database');

class UsageTracker {
  /**
   * Record a capability usage
   */
  async recordUsage(userId, toolId, capabilityKey, credits = 0) {
    const now = new Date();

    // Get current hour start
    const hourStart = new Date(now);
    hourStart.setMinutes(0, 0, 0);

    // Get current day start
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);

    // Get current month start
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    // Update hourly counter
    await this.incrementCounter(userId, toolId, capabilityKey, hourStart, 'hour', credits);

    // Update daily counter
    await this.incrementCounter(userId, toolId, capabilityKey, dayStart, 'day', credits);

    // Update monthly counter
    await this.incrementCounter(userId, toolId, capabilityKey, monthStart, 'month', credits);

    // Deduct credits if applicable
    if (credits > 0) {
      await this.deductCredits(userId, credits);
    }

    return { success: true };
  }

  /**
   * Increment a usage counter
   */
  async incrementCounter(userId, toolId, capabilityKey, periodStart, periodType, credits) {
    await pool.query(`
      INSERT INTO capability_usage (
        user_id, tool_id, capability_key,
        period_start, period_type,
        request_count, credits_used,
        last_request_at
      ) VALUES ($1, $2, $3, $4, $5, 1, $6, NOW())
      ON CONFLICT (user_id, tool_id, capability_key, period_start, period_type)
      DO UPDATE SET
        request_count = capability_usage.request_count + 1,
        credits_used = capability_usage.credits_used + $6,
        last_request_at = NOW()
    `, [userId, toolId, capabilityKey, periodStart, periodType, credits]);
  }

  /**
   * Check if rate limit is exceeded
   */
  async checkRateLimit(userId, toolId, capabilityKey, rateLimit) {
    if (!rateLimit) {
      return { allowed: true };
    }

    // Parse rate limit string (e.g., "100/hour", "1000/day")
    const match = rateLimit.match(/^(\d+)\/(hour|day|month)$/);
    if (!match) {
      return { allowed: true }; // Invalid format, allow
    }

    const limit = parseInt(match[1]);
    const period = match[2];

    // Get period start
    const now = new Date();
    let periodStart;
    switch (period) {
      case 'hour':
        periodStart = new Date(now);
        periodStart.setMinutes(0, 0, 0);
        break;
      case 'day':
        periodStart = new Date(now);
        periodStart.setHours(0, 0, 0, 0);
        break;
      case 'month':
        periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
    }

    // Get current count
    const result = await pool.query(`
      SELECT request_count
      FROM capability_usage
      WHERE user_id = $1 AND tool_id = $2 AND capability_key = $3
        AND period_start = $4 AND period_type = $5
    `, [userId, toolId, capabilityKey, periodStart, period]);

    const currentCount = result.rows[0]?.request_count || 0;

    if (currentCount >= limit) {
      // Mark as exceeded
      await pool.query(`
        UPDATE capability_usage
        SET limit_exceeded = true
        WHERE user_id = $1 AND tool_id = $2 AND capability_key = $3
          AND period_start = $4 AND period_type = $5
      `, [userId, toolId, capabilityKey, periodStart, period]);

      return {
        allowed: false,
        reason: 'rate_limit_exceeded',
        limit,
        period,
        currentCount,
        resetAt: this.getNextPeriodStart(periodStart, period)
      };
    }

    return {
      allowed: true,
      remaining: limit - currentCount - 1,
      limit,
      period
    };
  }

  /**
   * Get next period start time
   */
  getNextPeriodStart(periodStart, period) {
    const next = new Date(periodStart);
    switch (period) {
      case 'hour':
        next.setHours(next.getHours() + 1);
        break;
      case 'day':
        next.setDate(next.getDate() + 1);
        break;
      case 'month':
        next.setMonth(next.getMonth() + 1);
        break;
    }
    return next;
  }

  /**
   * Get usage statistics for a user
   */
  async getUserUsage(userId, period = 'month') {
    const periodStart = this.getPeriodStart(period);

    const result = await pool.query(`
      SELECT
        capability_key,
        SUM(request_count) as total_requests,
        SUM(credits_used) as total_credits,
        MAX(last_request_at) as last_used
      FROM capability_usage
      WHERE user_id = $1 AND period_start >= $2
      GROUP BY capability_key
      ORDER BY total_requests DESC
    `, [userId, periodStart]);

    return result.rows;
  }

  /**
   * Get usage statistics for a tool
   */
  async getToolUsage(toolId, period = 'month') {
    const periodStart = this.getPeriodStart(period);

    const result = await pool.query(`
      SELECT
        capability_key,
        SUM(request_count) as total_requests,
        SUM(credits_used) as total_credits,
        MAX(last_request_at) as last_used
      FROM capability_usage
      WHERE tool_id = $1 AND period_start >= $2
      GROUP BY capability_key
      ORDER BY total_requests DESC
    `, [toolId, periodStart]);

    return result.rows;
  }

  /**
   * Get detailed usage breakdown
   */
  async getUsageBreakdown(userId, toolId = null, period = 'month') {
    const periodStart = this.getPeriodStart(period);

    let query = `
      SELECT
        cu.capability_key,
        c.name as capability_name,
        c.category_key,
        cc.name as category_name,
        SUM(cu.request_count) as total_requests,
        SUM(cu.credits_used) as total_credits,
        MAX(cu.last_request_at) as last_used,
        c.default_rate_limit,
        c.credits_per_call
      FROM capability_usage cu
      JOIN capabilities c ON cu.capability_key = c.capability_key
      JOIN capability_categories cc ON c.category_key = cc.key
      WHERE cu.user_id = $1 AND cu.period_start >= $2
    `;

    const params = [userId, periodStart];

    if (toolId) {
      query += ` AND cu.tool_id = $3`;
      params.push(toolId);
    }

    query += `
      GROUP BY cu.capability_key, c.name, c.category_key, cc.name,
               c.default_rate_limit, c.credits_per_call
      ORDER BY cc.sort_order, total_requests DESC
    `;

    const result = await pool.query(query, params);
    return result.rows;
  }

  /**
   * Get period start date
   */
  getPeriodStart(period) {
    const now = new Date();
    switch (period) {
      case 'hour':
        const hourStart = new Date(now);
        hourStart.setMinutes(0, 0, 0);
        return hourStart;
      case 'day':
        const dayStart = new Date(now);
        dayStart.setHours(0, 0, 0, 0);
        return dayStart;
      case 'week':
        const weekStart = new Date(now);
        weekStart.setDate(weekStart.getDate() - weekStart.getDay());
        weekStart.setHours(0, 0, 0, 0);
        return weekStart;
      case 'month':
        return new Date(now.getFullYear(), now.getMonth(), 1);
      case 'year':
        return new Date(now.getFullYear(), 0, 1);
      default:
        return new Date(now.getFullYear(), now.getMonth(), 1);
    }
  }

  /**
   * Deduct credits from user balance
   */
  async deductCredits(userId, credits) {
    await pool.query(`
      UPDATE users
      SET credits_balance = GREATEST(0, credits_balance - $2)
      WHERE id = $1
    `, [userId, credits]);
  }

  /**
   * Get credit balance for user
   */
  async getCreditBalance(userId) {
    const result = await pool.query(`
      SELECT credits_balance FROM users WHERE id = $1
    `, [userId]);
    return result.rows[0]?.credits_balance || 0;
  }

  /**
   * Add credits to user balance
   */
  async addCredits(userId, credits, source) {
    await pool.query(`
      UPDATE users
      SET credits_balance = credits_balance + $2
      WHERE id = $1
    `, [userId, credits]);

    // Log credit addition
    await pool.query(`
      INSERT INTO capability_audit_log (user_id, action, details)
      VALUES ($1, 'credits_added', $2)
    `, [userId, JSON.stringify({ credits, source })]);

    return { success: true };
  }

  /**
   * Get usage summary for billing
   */
  async getBillingSummary(userId, startDate, endDate) {
    const result = await pool.query(`
      SELECT
        capability_key,
        SUM(request_count) as total_requests,
        SUM(credits_used) as total_credits
      FROM capability_usage
      WHERE user_id = $1
        AND period_start >= $2
        AND period_start < $3
        AND period_type = 'day'
      GROUP BY capability_key
      ORDER BY total_credits DESC
    `, [userId, startDate, endDate]);

    const totalCredits = result.rows.reduce((sum, row) => sum + (row.total_credits || 0), 0);

    return {
      period: { start: startDate, end: endDate },
      breakdown: result.rows,
      totalCredits,
      totalRequests: result.rows.reduce((sum, row) => sum + (row.total_requests || 0), 0)
    };
  }

  /**
   * Clean up old usage records
   */
  async cleanupOldRecords(retentionDays = 90) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - retentionDays);

    const result = await pool.query(`
      DELETE FROM capability_usage
      WHERE period_start < $1
      RETURNING id
    `, [cutoff]);

    return { deleted: result.rowCount };
  }
}

module.exports = new UsageTracker();
