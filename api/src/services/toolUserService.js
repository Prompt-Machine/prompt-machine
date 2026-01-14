/**
 * Tool User Service
 * Handles user management for tool admins
 */

const { query } = require('../config/database');
const { logger } = require('../utils/logger');

class ToolUserService {
    /**
     * List users for a tool with filtering and pagination
     */
    async listUsers(toolId, options = {}) {
        const {
            page = 1,
            limit = 20,
            status = null,
            role = null,
            search = null,
            sortBy = 'created_at',
            sortOrder = 'DESC'
        } = options;

        const offset = (page - 1) * limit;
        const conditions = ['tu.tool_id = $1'];
        const params = [toolId];
        let paramIndex = 2;

        if (status) {
            conditions.push(`tu.status = $${paramIndex++}`);
            params.push(status);
        }

        if (search) {
            conditions.push(`(tu.email ILIKE $${paramIndex} OR tu.display_name ILIKE $${paramIndex})`);
            params.push(`%${search}%`);
            paramIndex++;
        }

        // Build role filter as subquery
        let roleJoin = '';
        if (role) {
            roleJoin = `
                AND tu.id IN (
                    SELECT tur.tool_user_id FROM tool_user_roles tur
                    JOIN tool_roles tr ON tr.id = tur.role_id
                    WHERE tr.name = $${paramIndex}
                )
            `;
            params.push(role);
            paramIndex++;
        }

        // Validate sort column
        const validSortColumns = ['created_at', 'email', 'display_name', 'last_login', 'status'];
        const sortColumn = validSortColumns.includes(sortBy) ? sortBy : 'created_at';
        const order = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

        // Get total count
        const countResult = await query(`
            SELECT COUNT(*) FROM tool_users tu
            WHERE ${conditions.join(' AND ')} ${roleJoin}
        `, params);

        const total = parseInt(countResult.rows[0].count);

        // Get users
        params.push(limit, offset);
        const result = await query(`
            SELECT tu.id, tu.email, tu.display_name, tu.status, tu.email_verified,
                   tu.created_at, tu.last_login, tu.registration_source,
                   array_agg(DISTINCT tr.name) FILTER (WHERE tr.name IS NOT NULL) as roles,
                   array_agg(DISTINCT tr.is_admin) FILTER (WHERE tr.is_admin IS NOT NULL) as is_admin_roles
            FROM tool_users tu
            LEFT JOIN tool_user_roles tur ON tur.tool_user_id = tu.id
                AND (tur.expires_at IS NULL OR tur.expires_at > NOW())
            LEFT JOIN tool_roles tr ON tr.id = tur.role_id
            WHERE ${conditions.join(' AND ')} ${roleJoin}
            GROUP BY tu.id
            ORDER BY tu.${sortColumn} ${order}
            LIMIT $${paramIndex++} OFFSET $${paramIndex}
        `, params);

        return {
            users: result.rows.map(u => ({
                id: u.id,
                email: u.email,
                displayName: u.display_name,
                status: u.status,
                emailVerified: u.email_verified,
                roles: u.roles || [],
                isAdmin: (u.is_admin_roles || []).includes(true),
                registrationSource: u.registration_source,
                createdAt: u.created_at,
                lastLogin: u.last_login
            })),
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        };
    }

    /**
     * Get a specific user by ID
     */
    async getUser(toolId, userId) {
        const result = await query(`
            SELECT tu.*,
                   array_agg(DISTINCT jsonb_build_object(
                       'id', tr.id,
                       'name', tr.name,
                       'isAdmin', tr.is_admin,
                       'expiresAt', tur.expires_at
                   )) FILTER (WHERE tr.id IS NOT NULL) as roles
            FROM tool_users tu
            LEFT JOIN tool_user_roles tur ON tur.tool_user_id = tu.id
                AND (tur.expires_at IS NULL OR tur.expires_at > NOW())
            LEFT JOIN tool_roles tr ON tr.id = tur.role_id
            WHERE tu.id = $1 AND tu.tool_id = $2
            GROUP BY tu.id
        `, [userId, toolId]);

        if (result.rows.length === 0) {
            return null;
        }

        const u = result.rows[0];
        return {
            id: u.id,
            email: u.email,
            displayName: u.display_name,
            status: u.status,
            emailVerified: u.email_verified,
            roles: u.roles || [],
            isAdmin: (u.roles || []).some(r => r.isAdmin),
            registrationSource: u.registration_source,
            profileData: u.profile_data,
            createdAt: u.created_at,
            lastLogin: u.last_login,
            invitedBy: u.invited_by
        };
    }

    /**
     * Update a user
     */
    async updateUser(toolId, userId, updates, updatedBy) {
        const { displayName, status, profileData } = updates;

        const updateFields = [];
        const params = [];
        let paramIndex = 1;

        if (displayName !== undefined) {
            updateFields.push(`display_name = $${paramIndex++}`);
            params.push(displayName);
        }

        if (status !== undefined) {
            const validStatuses = ['active', 'suspended', 'banned'];
            if (!validStatuses.includes(status)) {
                throw new Error(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
            }
            updateFields.push(`status = $${paramIndex++}`);
            params.push(status);
        }

        if (profileData !== undefined) {
            updateFields.push(`profile_data = $${paramIndex++}`);
            params.push(JSON.stringify(profileData));
        }

        if (updateFields.length === 0) {
            throw new Error('No valid fields to update');
        }

        params.push(userId, toolId);
        await query(`
            UPDATE tool_users SET ${updateFields.join(', ')}, updated_at = NOW()
            WHERE id = $${paramIndex++} AND tool_id = $${paramIndex}
        `, params);

        return this.getUser(toolId, userId);
    }

    /**
     * Delete a user
     */
    async deleteUser(toolId, userId) {
        const result = await query(`
            DELETE FROM tool_users WHERE id = $1 AND tool_id = $2 RETURNING id
        `, [userId, toolId]);

        return result.rows.length > 0;
    }

    /**
     * Get pending approval users
     */
    async getPendingApprovals(toolId) {
        const result = await query(`
            SELECT id, email, display_name, created_at, registration_source
            FROM tool_users
            WHERE tool_id = $1 AND status = 'pending_approval'
            ORDER BY created_at ASC
        `, [toolId]);

        return result.rows.map(u => ({
            id: u.id,
            email: u.email,
            displayName: u.display_name,
            createdAt: u.created_at,
            registrationSource: u.registration_source
        }));
    }

    /**
     * Approve a pending user
     */
    async approveUser(toolId, userId, approvedBy) {
        const result = await query(`
            UPDATE tool_users
            SET status = 'active', updated_at = NOW()
            WHERE id = $1 AND tool_id = $2 AND status = 'pending_approval'
            RETURNING id, email
        `, [userId, toolId]);

        if (result.rows.length === 0) {
            throw new Error('User not found or not pending approval');
        }

        return result.rows[0];
    }

    /**
     * Reject a pending user
     */
    async rejectUser(toolId, userId, reason) {
        const result = await query(`
            UPDATE tool_users
            SET status = 'rejected', updated_at = NOW()
            WHERE id = $1 AND tool_id = $2 AND status = 'pending_approval'
            RETURNING id, email
        `, [userId, toolId]);

        if (result.rows.length === 0) {
            throw new Error('User not found or not pending approval');
        }

        return result.rows[0];
    }

    /**
     * Assign roles to a user
     */
    async assignRoles(toolId, userId, roleIds, assignedBy) {
        // Verify user belongs to tool
        const userCheck = await query(
            'SELECT id FROM tool_users WHERE id = $1 AND tool_id = $2',
            [userId, toolId]
        );

        if (userCheck.rows.length === 0) {
            throw new Error('User not found');
        }

        // Remove existing roles
        await query(
            'DELETE FROM tool_user_roles WHERE tool_user_id = $1',
            [userId]
        );

        // Add new roles
        for (const roleId of roleIds) {
            await query(`
                INSERT INTO tool_user_roles (tool_user_id, role_id, assigned_by)
                VALUES ($1, $2, $3)
            `, [userId, roleId, assignedBy]);
        }

        return this.getUser(toolId, userId);
    }

    /**
     * Add a role to a user
     */
    async addRole(toolId, userId, roleId, assignedBy, expiresAt = null) {
        await query(`
            INSERT INTO tool_user_roles (tool_user_id, role_id, assigned_by, expires_at)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (tool_user_id, role_id)
            DO UPDATE SET expires_at = $4, assigned_by = $3
        `, [userId, roleId, assignedBy, expiresAt]);
    }

    /**
     * Remove a role from a user
     */
    async removeRole(toolId, userId, roleId) {
        await query(`
            DELETE FROM tool_user_roles
            WHERE tool_user_id = $1 AND role_id = $2
        `, [userId, roleId]);
    }

    /**
     * Get user statistics for a tool
     */
    async getUserStats(toolId) {
        const result = await query(`
            SELECT
                COUNT(*) as total,
                COUNT(*) FILTER (WHERE status = 'active') as active,
                COUNT(*) FILTER (WHERE status = 'pending') as pending_verification,
                COUNT(*) FILTER (WHERE status = 'pending_approval') as pending_approval,
                COUNT(*) FILTER (WHERE status = 'suspended') as suspended,
                COUNT(*) FILTER (WHERE status = 'banned') as banned,
                COUNT(*) FILTER (WHERE status = 'invited') as invited,
                COUNT(*) FILTER (WHERE last_login > NOW() - INTERVAL '7 days') as active_last_week,
                COUNT(*) FILTER (WHERE last_login > NOW() - INTERVAL '30 days') as active_last_month
            FROM tool_users
            WHERE tool_id = $1
        `, [toolId]);

        return {
            total: parseInt(result.rows[0].total),
            active: parseInt(result.rows[0].active),
            pendingVerification: parseInt(result.rows[0].pending_verification),
            pendingApproval: parseInt(result.rows[0].pending_approval),
            suspended: parseInt(result.rows[0].suspended),
            banned: parseInt(result.rows[0].banned),
            invited: parseInt(result.rows[0].invited),
            activeLastWeek: parseInt(result.rows[0].active_last_week),
            activeLastMonth: parseInt(result.rows[0].active_last_month)
        };
    }

    /**
     * Force logout a user (revoke all sessions)
     */
    async forceLogout(toolId, userId) {
        await query(`
            UPDATE tool_sessions SET revoked = true
            WHERE tool_id = $1 AND tool_user_id = $2
        `, [toolId, userId]);
    }

    /**
     * Resend verification email
     */
    async resendVerification(toolId, userId) {
        const toolAuthService = require('./toolAuthService');
        const token = await toolAuthService.generateEmailVerificationToken(userId);
        return { verificationToken: token };
    }
}

module.exports = new ToolUserService();
