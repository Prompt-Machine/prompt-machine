/**
 * API Key Management Service
 * Handles creation, validation, and management of API keys for programmatic access
 * Prompt Machine v1.6.0
 */

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { query, transaction } = require('../config/database');
const { logger } = require('../utils/logger');

class ApiKeyService {
    /**
     * Generate a new API key for a user
     */
    async generateApiKey(userId, keyName, permissions = [], options = {}) {
        try {
            // Generate random API key (64 characters)
            const apiKey = 'pm_' + crypto.randomBytes(32).toString('hex');

            // Generate secret for additional security
            const apiSecret = crypto.randomBytes(32).toString('hex');
            const secretHash = await bcrypt.hash(apiSecret, 10);

            const {
                rateLimitPerHour = 1000,
                rateLimitPerDay = 10000,
                expiresIn = null // null = never expires, or number of days
            } = options;

            const expiresAt = expiresIn
                ? new Date(Date.now() + expiresIn * 24 * 60 * 60 * 1000)
                : null;

            const result = await query(
                `INSERT INTO api_keys
                (user_id, key_name, api_key, api_secret_hash, permissions,
                 rate_limit_per_hour, rate_limit_per_day, expires_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                RETURNING id, api_key, created_at`,
                [userId, keyName, apiKey, secretHash, JSON.stringify(permissions),
                 rateLimitPerHour, rateLimitPerDay, expiresAt]
            );

            logger.info('API key generated', {
                userId,
                keyName,
                keyId: result.rows[0].id
            });

            // Return key and secret ONLY ONCE (never shown again)
            return {
                id: result.rows[0].id,
                apiKey: apiKey,
                apiSecret: apiSecret, // IMPORTANT: Only returned on creation!
                keyName: keyName,
                createdAt: result.rows[0].created_at,
                expiresAt: expiresAt
            };

        } catch (error) {
            logger.error('Failed to generate API key:', error);
            throw error;
        }
    }

    /**
     * Validate an API key and return user info if valid
     */
    async validateApiKey(apiKey) {
        try {
            const result = await query(
                `SELECT ak.*, u.email, u.role, u.status as user_status
                FROM api_keys ak
                JOIN users u ON ak.user_id = u.id
                WHERE ak.api_key = $1 AND ak.is_active = true`,
                [apiKey]
            );

            if (result.rows.length === 0) {
                return { valid: false, reason: 'Invalid API key' };
            }

            const key = result.rows[0];

            // Check if expired
            if (key.expires_at && new Date(key.expires_at) < new Date()) {
                return { valid: false, reason: 'API key expired' };
            }

            // Check user status
            if (key.user_status !== 'active') {
                return { valid: false, reason: 'User account inactive' };
            }

            // Check rate limits
            const rateLimitCheck = await this.checkRateLimit(key.id);
            if (!rateLimitCheck.allowed) {
                return {
                    valid: false,
                    reason: 'Rate limit exceeded',
                    resetIn: rateLimitCheck.resetIn
                };
            }

            // Update last used timestamp
            await query(
                `UPDATE api_keys
                SET last_used_at = CURRENT_TIMESTAMP, usage_count = usage_count + 1
                WHERE id = $1`,
                [key.id]
            );

            return {
                valid: true,
                user: {
                    id: key.user_id,
                    email: key.email,
                    role: key.role
                },
                keyId: key.id,
                permissions: key.permissions,
                rateLimits: {
                    perHour: key.rate_limit_per_hour,
                    perDay: key.rate_limit_per_day
                }
            };

        } catch (error) {
            logger.error('API key validation error:', error);
            return { valid: false, reason: 'Validation error' };
        }
    }

    /**
     * Check if API key is within rate limits
     */
    async checkRateLimit(keyId) {
        try {
            // Get rate limits for this key
            const keyResult = await query(
                `SELECT rate_limit_per_hour, rate_limit_per_day FROM api_keys WHERE id = $1`,
                [keyId]
            );

            if (keyResult.rows.length === 0) {
                return { allowed: false };
            }

            const { rate_limit_per_hour, rate_limit_per_day } = keyResult.rows[0];

            // Check hourly limit
            const hourlyCount = await query(
                `SELECT COUNT(*) as count FROM api_usage_logs
                WHERE api_key_id = $1 AND created_at > NOW() - INTERVAL '1 hour'`,
                [keyId]
            );

            if (parseInt(hourlyCount.rows[0].count) >= rate_limit_per_hour) {
                return {
                    allowed: false,
                    resetIn: '1 hour',
                    limit: 'hourly'
                };
            }

            // Check daily limit
            const dailyCount = await query(
                `SELECT COUNT(*) as count FROM api_usage_logs
                WHERE api_key_id = $1 AND created_at > NOW() - INTERVAL '24 hours'`,
                [keyId]
            );

            if (parseInt(dailyCount.rows[0].count) >= rate_limit_per_day) {
                return {
                    allowed: false,
                    resetIn: '24 hours',
                    limit: 'daily'
                };
            }

            return { allowed: true };

        } catch (error) {
            logger.error('Rate limit check error:', error);
            return { allowed: true }; // Fail open for now
        }
    }

    /**
     * Log API usage
     */
    async logApiUsage(keyId, endpoint, method, statusCode, responseTimeMs, requestSize, responseSize, ipAddress, userAgent) {
        try {
            await query(
                `INSERT INTO api_usage_logs
                (api_key_id, endpoint, method, status_code, response_time_ms,
                 request_size, response_size, ip_address, user_agent)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                [keyId, endpoint, method, statusCode, responseTimeMs,
                 requestSize, responseSize, ipAddress, userAgent]
            );
        } catch (error) {
            logger.error('Failed to log API usage:', error);
            // Don't throw - logging shouldn't break the request
        }
    }

    /**
     * List all API keys for a user
     */
    async listApiKeys(userId) {
        try {
            const result = await query(
                `SELECT id, key_name, api_key, permissions, rate_limit_per_hour,
                        rate_limit_per_day, last_used_at, usage_count, is_active,
                        expires_at, created_at
                FROM api_keys
                WHERE user_id = $1
                ORDER BY created_at DESC`,
                [userId]
            );

            // Mask the API key (show only last 8 characters)
            return result.rows.map(key => ({
                ...key,
                api_key: '...' + key.api_key.slice(-8)
            }));

        } catch (error) {
            logger.error('Failed to list API keys:', error);
            throw error;
        }
    }

    /**
     * Revoke (deactivate) an API key
     */
    async revokeApiKey(keyId, userId) {
        try {
            const result = await query(
                `UPDATE api_keys
                SET is_active = false, updated_at = CURRENT_TIMESTAMP
                WHERE id = $1 AND user_id = $2
                RETURNING id`,
                [keyId, userId]
            );

            if (result.rows.length === 0) {
                throw new Error('API key not found or unauthorized');
            }

            logger.info('API key revoked', { keyId, userId });
            return { success: true };

        } catch (error) {
            logger.error('Failed to revoke API key:', error);
            throw error;
        }
    }

    /**
     * Get API usage statistics for a key
     */
    async getApiKeyStats(keyId, userId) {
        try {
            // Verify ownership
            const keyCheck = await query(
                `SELECT id FROM api_keys WHERE id = $1 AND user_id = $2`,
                [keyId, userId]
            );

            if (keyCheck.rows.length === 0) {
                throw new Error('API key not found or unauthorized');
            }

            // Get statistics
            const stats = await query(
                `SELECT
                    COUNT(*) as total_requests,
                    COUNT(CASE WHEN status_code >= 200 AND status_code < 300 THEN 1 END) as successful_requests,
                    COUNT(CASE WHEN status_code >= 400 THEN 1 END) as failed_requests,
                    AVG(response_time_ms)::INTEGER as avg_response_time_ms,
                    SUM(request_size) as total_request_bytes,
                    SUM(response_size) as total_response_bytes,
                    DATE(created_at) as date,
                    COUNT(*) as requests_count
                FROM api_usage_logs
                WHERE api_key_id = $1
                GROUP BY DATE(created_at)
                ORDER BY date DESC
                LIMIT 30`,
                [keyId]
            );

            return {
                dailyStats: stats.rows,
                summary: {
                    totalRequests: stats.rows.reduce((sum, day) => sum + parseInt(day.requests_count), 0),
                    avgResponseTime: Math.round(stats.rows.reduce((sum, day) => sum + parseInt(day.avg_response_time_ms || 0), 0) / (stats.rows.length || 1))
                }
            };

        } catch (error) {
            logger.error('Failed to get API key stats:', error);
            throw error;
        }
    }

    /**
     * Update API key settings
     */
    async updateApiKey(keyId, userId, updates) {
        try {
            const allowedFields = ['key_name', 'rate_limit_per_hour', 'rate_limit_per_day', 'permissions'];
            const setClauses = [];
            const values = [];
            let paramCount = 1;

            for (const [field, value] of Object.entries(updates)) {
                if (allowedFields.includes(field)) {
                    setClauses.push(`${field} = $${paramCount}`);
                    values.push(field === 'permissions' ? JSON.stringify(value) : value);
                    paramCount++;
                }
            }

            if (setClauses.length === 0) {
                throw new Error('No valid fields to update');
            }

            values.push(keyId, userId);

            const result = await query(
                `UPDATE api_keys
                SET ${setClauses.join(', ')}, updated_at = CURRENT_TIMESTAMP
                WHERE id = $${paramCount} AND user_id = $${paramCount + 1}
                RETURNING id`,
                values
            );

            if (result.rows.length === 0) {
                throw new Error('API key not found or unauthorized');
            }

            logger.info('API key updated', { keyId, userId, updates });
            return { success: true };

        } catch (error) {
            logger.error('Failed to update API key:', error);
            throw error;
        }
    }

    /**
     * Get API key usage logs
     */
    async getApiKeyUsage(keyId, userId, options = {}) {
        try {
            // Verify ownership
            const keyResult = await query(
                'SELECT id FROM api_keys WHERE id = $1 AND user_id = $2',
                [keyId, userId]
            );

            if (keyResult.rows.length === 0) {
                throw new Error('API key not found');
            }

            const { limit = 100, offset = 0 } = options;

            const usageResult = await query(
                `SELECT
                    endpoint,
                    method,
                    status_code,
                    response_time_ms,
                    created_at
                 FROM api_usage_logs
                 WHERE api_key_id = $1
                 ORDER BY created_at DESC
                 LIMIT $2 OFFSET $3`,
                [keyId, limit, offset]
            );

            return usageResult.rows;
        } catch (error) {
            logger.error('Failed to get API key usage:', error);
            throw error;
        }
    }
}

module.exports = new ApiKeyService();
