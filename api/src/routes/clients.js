// Client Routes
// Handles B2B client organization management with enhanced security

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db, query, transaction } = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { validateRequest, schemas, validateUUID } = require('../middleware/validation');
const { invalidateCache } = require('../config/redis');
const { sendEmail } = require('../services/emailService');
const { logger } = require('../utils/logger');
const { 
    validateSortField, 
    validateOrderDirection,
    sanitizeInput
} = require('../utils/security');

const router = express.Router();

// GET /api/clients
router.get('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role;
        const isAdmin = ['admin', 'superadmin'].includes(userRole);
        const { 
            page = 1, 
            limit = 20, 
            search, 
            status = 'active',
            sort = 'created_at',
            order = 'desc' 
        } = req.query;
        
        const offset = (page - 1) * limit;
        
        let clientsQuery = `
            SELECT 
                c.*,
                u.email as owner_email,
                u.first_name || ' ' || u.last_name as owner_name,
                COUNT(DISTINCT ctm.id) as team_member_count,
                COUNT(DISTINCT p.id) as project_count
            FROM clients c
            JOIN users u ON u.id = c.owner_id
            LEFT JOIN client_team_members ctm ON ctm.client_id = c.id
            LEFT JOIN projects p ON p.client_id = c.id
        `;
        
        const conditions = [];
        const queryParams = [];
        let paramCount = 1;
        
        // Filter by owner if not admin
        if (!isAdmin) {
            // Get clients where user is owner or team member
            conditions.push(`(c.owner_id = $${paramCount} OR EXISTS (
                SELECT 1 FROM client_team_members 
                WHERE client_id = c.id AND user_id = $${paramCount}
            ))`);
            queryParams.push(userId);
            paramCount++;
        }
        
        // Search filter
        if (search) {
            conditions.push(`(c.name ILIKE $${paramCount} OR c.description ILIKE $${paramCount})`);
            queryParams.push(`%${search}%`);
            paramCount++;
        }
        
        // Status filter
        if (status) {
            conditions.push(`c.status = $${paramCount}`);
            queryParams.push(status);
            paramCount++;
        }
        
        // Add WHERE clause
        if (conditions.length > 0) {
            clientsQuery += ' WHERE ' + conditions.join(' AND ');
        }
        
        // Add GROUP BY and ORDER BY with secure validation
        const safeSortField = validateSortField('clients', sort);
        const safeOrderDirection = validateOrderDirection(order);
        
        clientsQuery += ` 
            GROUP BY c.id, u.email, u.first_name, u.last_name
            ORDER BY c.${safeSortField} ${safeOrderDirection}
            LIMIT $${paramCount} OFFSET $${paramCount + 1}
        `;
        
        queryParams.push(limit, offset);
        
        const result = await query(clientsQuery, queryParams);
        
        // Get total count
        let countQuery = 'SELECT COUNT(DISTINCT c.id) FROM clients c';
        if (conditions.length > 0) {
            countQuery += ' WHERE ' + conditions.join(' AND ');
        }
        const countResult = await query(countQuery, queryParams.slice(0, -2));
        const totalCount = parseInt(countResult.rows[0].count);
        
        res.json({
            success: true,
            clients: result.rows,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: totalCount,
                pages: Math.ceil(totalCount / limit)
            }
        });
        
    } catch (error) {
        logger.error('Get clients error:', error);
        res.status(500).json({
            error: 'Failed to retrieve clients',
            message: 'Could not load clients list'
        });
    }
});

// GET /api/clients/:id
router.get('/:id', validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const userRole = req.user.role;
        const isAdmin = ['admin', 'superadmin'].includes(userRole);
        
        // Get client details
        const clientResult = await query(`
            SELECT c.*, 
                   u.email as owner_email,
                   u.first_name || ' ' || u.last_name as owner_name
            FROM clients c
            JOIN users u ON u.id = c.owner_id
            WHERE c.id = $1
        `, [id]);
        
        if (clientResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Client not found',
                message: 'The requested client does not exist'
            });
        }
        
        const client = clientResult.rows[0];
        
        // Check access
        if (!isAdmin) {
            // Check if user is owner or team member
            const accessCheck = await query(`
                SELECT 1 FROM clients 
                WHERE id = $1 AND (owner_id = $2 OR EXISTS (
                    SELECT 1 FROM client_team_members 
                    WHERE client_id = $1 AND user_id = $2
                ))
            `, [id, userId]);
            
            if (accessCheck.rows.length === 0) {
                return res.status(403).json({
                    error: 'Access denied',
                    message: 'You do not have access to this client'
                });
            }
        }
        
        // Get team members
        const teamMembers = await query(`
            SELECT ctm.*, 
                   u.email, 
                   u.first_name, 
                   u.last_name,
                   u.avatar_url
            FROM client_team_members ctm
            JOIN users u ON u.id = ctm.user_id
            WHERE ctm.client_id = $1
            ORDER BY ctm.created_at
        `, [id]);
        
        // Get projects
        const projects = await query(`
            SELECT p.*, 
                   COUNT(DISTINCT d.id) as deployment_count
            FROM projects p
            LEFT JOIN deployments d ON d.project_id = p.id AND d.status = 'active'
            WHERE p.client_id = $1
            GROUP BY p.id
            ORDER BY p.created_at DESC
        `, [id]);
        
        // Get usage statistics
        const usageStats = await query(`
            SELECT 
                COUNT(DISTINCT ae.id) as total_events,
                COUNT(DISTINCT ae.session_id) as total_sessions,
                COUNT(DISTINCT DATE(ae.created_at)) as active_days
            FROM analytics_events ae
            JOIN projects p ON p.id = ae.project_id
            WHERE p.client_id = $1
        `, [id]);
        
        res.json({
            success: true,
            client: {
                ...client,
                team_members: teamMembers.rows,
                projects: projects.rows,
                usage_stats: usageStats.rows[0]
            }
        });
        
    } catch (error) {
        logger.error('Get client error:', error);
        res.status(500).json({
            error: 'Failed to retrieve client',
            message: 'Could not load client details'
        });
    }
});

// POST /api/clients
router.post('/', validateRequest(schemas.clientCreate), invalidateCache(['clients:*']), async (req, res) => {
    try {
        const userId = req.user.id;
        const {
            name,
            slug,
            description,
            website,
            logo_url,
            primary_color,
            secondary_color,
            custom_domain,
            usage_quota
        } = req.body;
        
        // Check if slug is unique
        const slugCheck = await query(
            'SELECT id FROM clients WHERE slug = $1',
            [slug]
        );
        
        if (slugCheck.rows.length > 0) {
            return res.status(409).json({
                error: 'Slug exists',
                message: 'A client with this slug already exists'
            });
        }
        
        // Check client limit based on subscription
        const subscription = await db.findActiveSubscription(userId);
        const clientLimit = subscription?.limits?.clients || 1;
        
        if (clientLimit !== -1) {
            const clientCount = await query(
                'SELECT COUNT(*) FROM clients WHERE owner_id = $1',
                [userId]
            );
            
            if (parseInt(clientCount.rows[0].count) >= clientLimit) {
                return res.status(403).json({
                    error: 'Client limit reached',
                    message: `Your plan allows only ${clientLimit} client organizations. Please upgrade.`
                });
            }
        }
        
        // Create client
        const result = await query(`
            INSERT INTO clients (
                owner_id, name, slug, description, website,
                logo_url, primary_color, secondary_color,
                custom_domain, usage_quota
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            RETURNING *
        `, [userId, name, slug, description, website, logo_url,
            primary_color, secondary_color, custom_domain, usage_quota || 1000]);
        
        const client = result.rows[0];
        
        // Add owner as team member
        await query(`
            INSERT INTO client_team_members (
                client_id, user_id, role, joined_at
            ) VALUES ($1, $2, $3, NOW())
        `, [client.id, userId, 'owner']);
        
        // Track event
        await db.trackEvent({
            user_id: userId,
            event_type: 'client_created',
            event_category: 'clients',
            event_action: 'create',
            metadata: { client_id: client.id, client_name: name }
        });
        
        logger.info(`Client created: ${name} by user ${req.user.email}`);
        
        res.status(201).json({
            success: true,
            message: 'Client organization created successfully',
            client
        });
        
    } catch (error) {
        logger.error('Create client error:', error);
        res.status(500).json({
            error: 'Failed to create client',
            message: 'Could not create client organization'
        });
    }
});

// PUT /api/clients/:id
router.put('/:id', validateUUID('id'), invalidateCache(['clients:*']), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const updates = req.body;
        
        // Check ownership
        const ownerCheck = await query(
            'SELECT * FROM clients WHERE id = $1 AND owner_id = $2',
            [id, userId]
        );
        
        if (ownerCheck.rows.length === 0) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'Only the owner can update client settings'
            });
        }
        
        // Don't allow changing owner or slug
        delete updates.owner_id;
        delete updates.slug;
        
        // Update client
        const fields = Object.keys(updates);
        const values = Object.values(updates);
        
        if (fields.length === 0) {
            return res.status(400).json({
                error: 'No updates',
                message: 'No valid fields to update'
            });
        }
        
        const updateQuery = `
            UPDATE clients
            SET ${fields.map((f, i) => `${f} = $${i + 2}`).join(', ')},
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $1
            RETURNING *
        `;
        
        const result = await query(updateQuery, [id, ...values]);
        
        logger.info(`Client ${id} updated by user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Client updated successfully',
            client: result.rows[0]
        });
        
    } catch (error) {
        logger.error('Update client error:', error);
        res.status(500).json({
            error: 'Failed to update client',
            message: 'Could not update client organization'
        });
    }
});

// DELETE /api/clients/:id
router.delete('/:id', validateUUID('id'), invalidateCache(['clients:*']), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        
        // Check ownership
        const ownerCheck = await query(
            'SELECT * FROM clients WHERE id = $1 AND owner_id = $2',
            [id, userId]
        );
        
        if (ownerCheck.rows.length === 0) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'Only the owner can delete a client organization'
            });
        }
        
        // Check if client has projects
        const projectCheck = await query(
            'SELECT COUNT(*) FROM projects WHERE client_id = $1',
            [id]
        );
        
        if (parseInt(projectCheck.rows[0].count) > 0) {
            return res.status(400).json({
                error: 'Cannot delete',
                message: 'Client has existing projects. Delete or reassign them first.'
            });
        }
        
        // Delete client (cascades to team members)
        await query('DELETE FROM clients WHERE id = $1', [id]);
        
        logger.info(`Client ${id} deleted by user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Client organization deleted successfully'
        });
        
    } catch (error) {
        logger.error('Delete client error:', error);
        res.status(500).json({
            error: 'Failed to delete client',
            message: 'Could not delete client organization'
        });
    }
});

// POST /api/clients/:id/invite
router.post('/:id/invite', validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { email, role = 'member', permissions = [] } = req.body;
        
        // Check if user is owner or admin of the client
        const accessCheck = await query(`
            SELECT ctm.role 
            FROM client_team_members ctm
            WHERE ctm.client_id = $1 AND ctm.user_id = $2
            AND ctm.role IN ('owner', 'admin')
        `, [id, userId]);
        
        if (accessCheck.rows.length === 0) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'Only owners and admins can invite team members'
            });
        }
        
        // Check if user already exists
        let invitedUser = await db.findUserByEmail(email);
        
        // Check if already a member
        if (invitedUser) {
            const memberCheck = await query(
                'SELECT * FROM client_team_members WHERE client_id = $1 AND user_id = $2',
                [id, invitedUser.id]
            );
            
            if (memberCheck.rows.length > 0) {
                return res.status(409).json({
                    error: 'Already member',
                    message: 'This user is already a team member'
                });
            }
        }
        
        // Get client details
        const client = await query('SELECT * FROM clients WHERE id = $1', [id]);
        const inviter = await db.findUserById(userId);
        
        // Generate invitation token
        const invitationToken = require('crypto').randomBytes(32).toString('hex');
        const invitationExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
        
        // Create invitation
        const result = await query(`
            INSERT INTO client_team_members (
                client_id, user_id, role, permissions,
                invited_by, invitation_token, invitation_expires
            ) VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING *
        `, [id, invitedUser?.id || null, role, permissions,
            userId, invitationToken, invitationExpires]);
        
        // Send invitation email
        await sendEmail({
            to: email,
            subject: `Invitation to join ${client.rows[0].name}`,
            template: 'team_invitation',
            data: {
                inviterName: `${inviter.first_name} ${inviter.last_name}`,
                clientName: client.rows[0].name,
                invitationUrl: `${process.env.APP_URL}/accept-invitation/${invitationToken}`,
                role
            }
        });
        
        logger.info(`Team invitation sent to ${email} for client ${id}`);
        
        res.json({
            success: true,
            message: 'Invitation sent successfully',
            invitation: result.rows[0]
        });
        
    } catch (error) {
        logger.error('Invite team member error:', error);
        res.status(500).json({
            error: 'Failed to send invitation',
            message: 'Could not invite team member'
        });
    }
});

// DELETE /api/clients/:id/members/:memberId
router.delete('/:id/members/:memberId', validateUUID('id'), validateUUID('memberId'), async (req, res) => {
    try {
        const { id, memberId } = req.params;
        const userId = req.user.id;
        
        // Check if user is owner or admin
        const accessCheck = await query(`
            SELECT ctm.role 
            FROM client_team_members ctm
            WHERE ctm.client_id = $1 AND ctm.user_id = $2
            AND ctm.role IN ('owner', 'admin')
        `, [id, userId]);
        
        if (accessCheck.rows.length === 0) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'Only owners and admins can remove team members'
            });
        }
        
        // Don't allow removing the owner
        const memberCheck = await query(
            'SELECT role FROM client_team_members WHERE id = $1',
            [memberId]
        );
        
        if (memberCheck.rows[0]?.role === 'owner') {
            return res.status(400).json({
                error: 'Cannot remove',
                message: 'Cannot remove the owner from the team'
            });
        }
        
        // Remove team member
        await query(
            'DELETE FROM client_team_members WHERE id = $1 AND client_id = $2',
            [memberId, id]
        );
        
        logger.info(`Team member ${memberId} removed from client ${id}`);
        
        res.json({
            success: true,
            message: 'Team member removed successfully'
        });
        
    } catch (error) {
        logger.error('Remove team member error:', error);
        res.status(500).json({
            error: 'Failed to remove member',
            message: 'Could not remove team member'
        });
    }
});

// GET /api/clients/:id/usage
router.get('/:id/usage', validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { period = '30d' } = req.query;
        
        // Check access
        const accessCheck = await query(`
            SELECT 1 FROM clients 
            WHERE id = $1 AND (owner_id = $2 OR EXISTS (
                SELECT 1 FROM client_team_members 
                WHERE client_id = $1 AND user_id = $2
            ))
        `, [id, userId]);
        
        if (accessCheck.rows.length === 0 && !['admin', 'superadmin'].includes(req.user.role)) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have access to this client'
            });
        }
        
        // Get usage data
        const interval = period === '7d' ? '7 days' : 
                        period === '30d' ? '30 days' : '90 days';
        
        const usageData = await query(`
            SELECT 
                DATE(ae.created_at) as date,
                COUNT(*) as events,
                COUNT(DISTINCT ae.session_id) as sessions,
                COUNT(DISTINCT ae.user_id) as unique_users
            FROM analytics_events ae
            JOIN projects p ON p.id = ae.project_id
            WHERE p.client_id = $1
            AND ae.created_at >= CURRENT_DATE - INTERVAL '${interval}'
            GROUP BY DATE(ae.created_at)
            ORDER BY date ASC
        `, [id]);
        
        // Get current usage vs quota
        const currentUsage = await query(
            'SELECT usage_current, usage_quota FROM clients WHERE id = $1',
            [id]
        );
        
        res.json({
            success: true,
            usage: {
                data: usageData.rows,
                current: currentUsage.rows[0].usage_current,
                quota: currentUsage.rows[0].usage_quota,
                percentage: Math.round((currentUsage.rows[0].usage_current / currentUsage.rows[0].usage_quota) * 100)
            }
        });
        
    } catch (error) {
        logger.error('Get client usage error:', error);
        res.status(500).json({
            error: 'Failed to retrieve usage',
            message: 'Could not load usage data'
        });
    }
});

module.exports = router;
