/**
 * Tool Role Service
 * Handles role and permission management for tools
 */

const { query } = require('../config/database');
const { logger } = require('../utils/logger');

class ToolRoleService {
    /**
     * List all roles for a tool
     */
    async listRoles(toolId) {
        const result = await query(`
            SELECT tr.*,
                   COUNT(DISTINCT tur.tool_user_id) as user_count,
                   array_agg(DISTINCT tp.permission_key) FILTER (WHERE tp.permission_key IS NOT NULL) as permissions
            FROM tool_roles tr
            LEFT JOIN tool_user_roles tur ON tur.role_id = tr.id
                AND (tur.expires_at IS NULL OR tur.expires_at > NOW())
            LEFT JOIN tool_role_permissions trp ON trp.role_id = tr.id
            LEFT JOIN tool_permissions tp ON tp.id = trp.permission_id
            WHERE tr.tool_id = $1
            GROUP BY tr.id
            ORDER BY tr.priority DESC, tr.name
        `, [toolId]);

        return result.rows.map(r => ({
            id: r.id,
            name: r.name,
            description: r.description,
            isAdmin: r.is_admin,
            isDefault: r.is_default,
            isSystem: r.is_system,
            priority: r.priority,
            color: r.color,
            permissions: r.permissions || [],
            userCount: parseInt(r.user_count),
            createdAt: r.created_at
        }));
    }

    /**
     * Get a specific role
     */
    async getRole(toolId, roleId) {
        const result = await query(`
            SELECT tr.*,
                   array_agg(DISTINCT jsonb_build_object(
                       'id', tp.id,
                       'key', tp.permission_key,
                       'name', tp.name,
                       'category', tp.category
                   )) FILTER (WHERE tp.id IS NOT NULL) as permissions
            FROM tool_roles tr
            LEFT JOIN tool_role_permissions trp ON trp.role_id = tr.id
            LEFT JOIN tool_permissions tp ON tp.id = trp.permission_id
            WHERE tr.id = $1 AND tr.tool_id = $2
            GROUP BY tr.id
        `, [roleId, toolId]);

        if (result.rows.length === 0) {
            return null;
        }

        const r = result.rows[0];
        return {
            id: r.id,
            name: r.name,
            description: r.description,
            isAdmin: r.is_admin,
            isDefault: r.is_default,
            isSystem: r.is_system,
            priority: r.priority,
            color: r.color,
            permissions: r.permissions || [],
            createdAt: r.created_at
        };
    }

    /**
     * Create a new role
     */
    async createRole(toolId, roleData, createdBy) {
        const { name, description, isAdmin, isDefault, priority, color, permissions } = roleData;

        // Check if name is unique
        const existing = await query(
            'SELECT id FROM tool_roles WHERE tool_id = $1 AND name = $2',
            [toolId, name]
        );

        if (existing.rows.length > 0) {
            throw new Error('A role with this name already exists');
        }

        // If setting as default, unset other defaults
        if (isDefault) {
            await query(
                'UPDATE tool_roles SET is_default = false WHERE tool_id = $1',
                [toolId]
            );
        }

        // Create role
        const result = await query(`
            INSERT INTO tool_roles (tool_id, name, description, is_admin, is_default, priority, color)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING id
        `, [toolId, name, description, isAdmin || false, isDefault || false, priority || 10, color]);

        const roleId = result.rows[0].id;

        // Assign permissions if provided
        if (permissions && permissions.length > 0) {
            await this.setRolePermissions(toolId, roleId, permissions);
        }

        return this.getRole(toolId, roleId);
    }

    /**
     * Update a role
     */
    async updateRole(toolId, roleId, updates) {
        const { name, description, isAdmin, isDefault, priority, color } = updates;

        // Check if role is system role
        const roleCheck = await query(
            'SELECT is_system FROM tool_roles WHERE id = $1 AND tool_id = $2',
            [roleId, toolId]
        );

        if (roleCheck.rows.length === 0) {
            throw new Error('Role not found');
        }

        if (roleCheck.rows[0].is_system) {
            throw new Error('Cannot modify system roles');
        }

        // Check name uniqueness if changing
        if (name) {
            const existing = await query(
                'SELECT id FROM tool_roles WHERE tool_id = $1 AND name = $2 AND id != $3',
                [toolId, name, roleId]
            );

            if (existing.rows.length > 0) {
                throw new Error('A role with this name already exists');
            }
        }

        // If setting as default, unset other defaults
        if (isDefault === true) {
            await query(
                'UPDATE tool_roles SET is_default = false WHERE tool_id = $1 AND id != $2',
                [toolId, roleId]
            );
        }

        const updateFields = [];
        const params = [];
        let paramIndex = 1;

        if (name !== undefined) {
            updateFields.push(`name = $${paramIndex++}`);
            params.push(name);
        }
        if (description !== undefined) {
            updateFields.push(`description = $${paramIndex++}`);
            params.push(description);
        }
        if (isAdmin !== undefined) {
            updateFields.push(`is_admin = $${paramIndex++}`);
            params.push(isAdmin);
        }
        if (isDefault !== undefined) {
            updateFields.push(`is_default = $${paramIndex++}`);
            params.push(isDefault);
        }
        if (priority !== undefined) {
            updateFields.push(`priority = $${paramIndex++}`);
            params.push(priority);
        }
        if (color !== undefined) {
            updateFields.push(`color = $${paramIndex++}`);
            params.push(color);
        }

        if (updateFields.length > 0) {
            params.push(roleId, toolId);
            await query(`
                UPDATE tool_roles SET ${updateFields.join(', ')}, updated_at = NOW()
                WHERE id = $${paramIndex++} AND tool_id = $${paramIndex}
            `, params);
        }

        return this.getRole(toolId, roleId);
    }

    /**
     * Delete a role
     */
    async deleteRole(toolId, roleId) {
        // Check if role is system or has users
        const roleCheck = await query(`
            SELECT tr.is_system, COUNT(tur.id) as user_count
            FROM tool_roles tr
            LEFT JOIN tool_user_roles tur ON tur.role_id = tr.id
            WHERE tr.id = $1 AND tr.tool_id = $2
            GROUP BY tr.id
        `, [roleId, toolId]);

        if (roleCheck.rows.length === 0) {
            throw new Error('Role not found');
        }

        if (roleCheck.rows[0].is_system) {
            throw new Error('Cannot delete system roles');
        }

        if (parseInt(roleCheck.rows[0].user_count) > 0) {
            throw new Error('Cannot delete role that has users assigned. Reassign users first.');
        }

        await query('DELETE FROM tool_roles WHERE id = $1 AND tool_id = $2', [roleId, toolId]);
        return true;
    }

    /**
     * Get all available permissions
     */
    async getAllPermissions() {
        const result = await query(`
            SELECT id, permission_key, name, description, category
            FROM tool_permissions
            ORDER BY category, permission_key
        `);

        // Group by category
        const grouped = {};
        for (const p of result.rows) {
            if (!grouped[p.category]) {
                grouped[p.category] = [];
            }
            grouped[p.category].push({
                id: p.id,
                key: p.permission_key,
                name: p.name,
                description: p.description
            });
        }

        return grouped;
    }

    /**
     * Set permissions for a role (replace all)
     */
    async setRolePermissions(toolId, roleId, permissionKeys) {
        // Verify role belongs to tool
        const roleCheck = await query(
            'SELECT id, is_system FROM tool_roles WHERE id = $1 AND tool_id = $2',
            [roleId, toolId]
        );

        if (roleCheck.rows.length === 0) {
            throw new Error('Role not found');
        }

        // System admin role cannot have permissions modified
        if (roleCheck.rows[0].is_system && roleCheck.rows[0].is_admin) {
            throw new Error('Cannot modify admin role permissions');
        }

        // Remove existing permissions
        await query('DELETE FROM tool_role_permissions WHERE role_id = $1', [roleId]);

        // Add new permissions
        if (permissionKeys && permissionKeys.length > 0) {
            for (const key of permissionKeys) {
                await query(`
                    INSERT INTO tool_role_permissions (role_id, permission_id)
                    SELECT $1, id FROM tool_permissions WHERE permission_key = $2
                    ON CONFLICT DO NOTHING
                `, [roleId, key]);
            }
        }

        return this.getRole(toolId, roleId);
    }

    /**
     * Add a permission to a role
     */
    async addRolePermission(toolId, roleId, permissionKey) {
        await query(`
            INSERT INTO tool_role_permissions (role_id, permission_id)
            SELECT $1, id FROM tool_permissions WHERE permission_key = $2
            ON CONFLICT DO NOTHING
        `, [roleId, permissionKey]);
    }

    /**
     * Remove a permission from a role
     */
    async removeRolePermission(toolId, roleId, permissionKey) {
        await query(`
            DELETE FROM tool_role_permissions
            WHERE role_id = $1 AND permission_id = (
                SELECT id FROM tool_permissions WHERE permission_key = $2
            )
        `, [roleId, permissionKey]);
    }

    /**
     * Get effective permissions for a user
     */
    async getUserPermissions(toolUserId) {
        const result = await query(
            'SELECT * FROM get_tool_user_permissions($1)',
            [toolUserId]
        );

        return result.rows.map(r => ({
            key: r.permission_key,
            name: r.permission_name,
            category: r.category,
            fromRole: r.role_name
        }));
    }

    /**
     * Check if user has a specific permission
     */
    async userHasPermission(toolUserId, permissionKey) {
        const result = await query(
            'SELECT tool_user_has_permission($1, $2) as has_permission',
            [toolUserId, permissionKey]
        );

        return result.rows[0]?.has_permission || false;
    }

    /**
     * Get role statistics
     */
    async getRoleStats(toolId) {
        const result = await query(`
            SELECT
                tr.id,
                tr.name,
                COUNT(DISTINCT tur.tool_user_id) as user_count,
                COUNT(DISTINCT trp.permission_id) as permission_count
            FROM tool_roles tr
            LEFT JOIN tool_user_roles tur ON tur.role_id = tr.id
            LEFT JOIN tool_role_permissions trp ON trp.role_id = tr.id
            WHERE tr.tool_id = $1
            GROUP BY tr.id
            ORDER BY user_count DESC
        `, [toolId]);

        return result.rows.map(r => ({
            id: r.id,
            name: r.name,
            userCount: parseInt(r.user_count),
            permissionCount: parseInt(r.permission_count)
        }));
    }

    /**
     * Clone a role
     */
    async cloneRole(toolId, sourceRoleId, newName) {
        // Get source role
        const source = await this.getRole(toolId, sourceRoleId);
        if (!source) {
            throw new Error('Source role not found');
        }

        // Create new role with same permissions
        return this.createRole(toolId, {
            name: newName,
            description: `Copy of ${source.name}`,
            isAdmin: false, // Never copy admin status
            isDefault: false,
            priority: source.priority,
            color: source.color,
            permissions: source.permissions.map(p => p.key)
        });
    }
}

module.exports = new ToolRoleService();
