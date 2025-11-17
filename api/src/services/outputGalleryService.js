/**
 * Output Gallery Service
 *
 * Handles all business logic for the public tool output gallery system:
 * - Output persistence and retrieval
 * - Voting and favorites
 * - Trending algorithm
 * - Share tracking
 * - View counting
 * - Moderation
 */

const { query, transaction } = require('../config/database');
const { logger } = require('../utils/logger');
const crypto = require('crypto');

/**
 * Generate a unique share token for an output
 * Format: 12 character alphanumeric string
 */
function generateShareToken() {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let token = '';
    for (let i = 0; i < 12; i++) {
        token += chars[Math.floor(Math.random() * chars.length)];
    }
    return token;
}

/**
 * Generate SEO-friendly slug from output text
 * Takes first 50 chars, removes special characters, converts to lowercase
 */
function generateSlug(outputText) {
    return outputText
        .substring(0, 50)
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');
}

/**
 * Save a tool execution result to the gallery
 *
 * @param {Object} data - Output data
 * @param {string} data.projectId - Tool/project ID
 * @param {string} data.userId - User ID (optional)
 * @param {string} data.sessionId - Session ID (optional)
 * @param {Object} data.inputs - User inputs
 * @param {string} data.output - AI-generated output
 * @param {Object} data.tokensUsed - Token usage stats
 * @param {string} data.modelUsed - AI model name
 * @param {number} data.cost - Generation cost
 * @param {number} data.generationTimeMs - Generation time in milliseconds
 * @param {string} data.ipAddress - User IP address
 * @param {string} data.userAgent - User agent string
 * @param {boolean} data.isPublic - Whether output should be public
 * @returns {Promise<Object>} Created output record
 */
async function saveOutput(data) {
    try {
        const {
            projectId,
            userId = null,
            sessionId = null,
            inputs,
            output,
            tokensUsed = {},
            modelUsed = null,
            cost = 0,
            generationTimeMs = null,
            ipAddress = null,
            userAgent = null,
            isPublic = true
        } = data;

        // DUPLICATE DETECTION: Check if identical output already exists for this tool
        const contentHash = crypto.createHash('sha256').update(output).digest('hex');
        const duplicateCheck = await query(`
            SELECT id, share_token, created_at
            FROM tool_execution_results
            WHERE project_id = $1
            AND encode(digest(output, 'sha256'), 'hex') = $2
            ORDER BY created_at DESC
            LIMIT 1
        `, [projectId, contentHash]);

        if (duplicateCheck.rows.length > 0) {
            const existing = duplicateCheck.rows[0];
            logger.info(`Duplicate output detected for tool ${projectId}. Skipping save. Existing ID: ${existing.id}`);
            return {
                ...existing,
                duplicate: true,
                message: 'Identical output already exists'
            };
        }

        // Generate unique share token (retry if collision)
        let shareToken = generateShareToken();
        let attempts = 0;
        while (attempts < 5) {
            const existing = await query(
                'SELECT id FROM tool_execution_results WHERE share_token = $1',
                [shareToken]
            );
            if (existing.rows.length === 0) break;
            shareToken = generateShareToken();
            attempts++;
        }

        if (attempts === 5) {
            throw new Error('Failed to generate unique share token');
        }

        // Generate slug from output
        const slug = generateSlug(output);

        // Insert output
        const result = await query(`
            INSERT INTO tool_execution_results (
                project_id,
                user_id,
                session_id,
                inputs,
                output,
                tokens_used,
                model_used,
                cost,
                generation_time_ms,
                share_token,
                slug,
                is_public,
                ip_address,
                user_agent,
                moderation_status
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
            RETURNING *
        `, [
            projectId,
            userId,
            sessionId,
            JSON.stringify(inputs),
            output,
            JSON.stringify(tokensUsed),
            modelUsed,
            cost,
            generationTimeMs,
            shareToken,
            slug,
            isPublic,
            ipAddress,
            userAgent,
            'approved' // Default to approved, can add auto-moderation later
        ]);

        logger.info(`Output saved to gallery: ${result.rows[0].id} (share: ${shareToken})`);

        return result.rows[0];
    } catch (error) {
        logger.error('Error saving output to gallery:', error);
        throw error;
    }
}

/**
 * Get output by ID or share token
 *
 * @param {string} identifier - Output ID or share token
 * @param {boolean} incrementView - Whether to increment view count
 * @param {string} ipAddress - IP address for view tracking
 * @returns {Promise<Object|null>} Output with tool details
 */
async function getOutput(identifier, incrementView = false, ipAddress = null) {
    try {
        // Determine if identifier is UUID or share token
        const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identifier);

        const result = await query(`
            SELECT
                ter.*,
                p.name as tool_name,
                p.slug as tool_slug,
                p.description as tool_description,
                p.icon_url as tool_icon,
                p.metadata as tool_metadata,
                u.email as creator_email,
                COALESCE(NULLIF(CONCAT(u.first_name, ' ', u.last_name), ' '), u.email) as creator_name
            FROM tool_execution_results ter
            INNER JOIN projects p ON p.id = ter.project_id
            LEFT JOIN users u ON u.id = ter.user_id
            WHERE ${isUUID ? 'ter.id' : 'ter.share_token'} = $1
        `, [identifier]);

        if (result.rows.length === 0) {
            return null;
        }

        const output = result.rows[0];

        // Extract public description from metadata if available
        if (output.tool_metadata && typeof output.tool_metadata === 'object') {
            output.public_description = output.tool_metadata.publicDescription || output.tool_description;
        } else {
            output.public_description = output.tool_description;
        }

        // Increment view count if requested
        if (incrementView) {
            await query(
                'UPDATE tool_execution_results SET view_count = view_count + 1, last_viewed_at = CURRENT_TIMESTAMP WHERE id = $1',
                [output.id]
            );
            output.view_count++;
        }

        return output;
    } catch (error) {
        logger.error('Error getting output:', error);
        throw error;
    }
}

/**
 * Get gallery feed with pagination and filtering
 *
 * @param {Object} options - Query options
 * @param {string} options.feedType - 'recent', 'trending', 'random'
 * @param {string} options.toolSlug - Filter by tool slug (optional)
 * @param {number} options.limit - Results per page
 * @param {number} options.offset - Pagination offset
 * @param {string} options.search - Full-text search query (optional)
 * @returns {Promise<Object>} { outputs, total, hasMore }
 */
async function getFeed(options = {}) {
    try {
        const {
            feedType = 'recent',
            toolSlug = null,
            limit = 50,
            offset = 0,
            search = null
        } = options;

        let orderBy = 'ter.created_at DESC';
        let whereConditions = [
            'ter.is_public = TRUE',
            'ter.moderation_status = $1',
            'p.enable_public_gallery = TRUE'
        ];
        let queryParams = ['approved'];
        let paramCount = 1;

        // Add tool filter if specified
        if (toolSlug) {
            paramCount++;
            whereConditions.push(`p.slug = $${paramCount}`);
            queryParams.push(toolSlug);
        }

        // Add search filter if specified
        if (search) {
            paramCount++;
            whereConditions.push(`to_tsvector('english', ter.output) @@ plainto_tsquery('english', $${paramCount})`);
            queryParams.push(search);
        }

        // Set order based on feed type
        if (feedType === 'trending') {
            orderBy = `
                calculate_trending_score(ter.vote_count, ter.share_count, ter.view_count, ter.created_at) DESC,
                ter.created_at DESC
            `;
        } else if (feedType === 'random') {
            orderBy = 'RANDOM()';
        }

        // Get total count
        const countResult = await query(`
            SELECT COUNT(*) as total
            FROM tool_execution_results ter
            INNER JOIN projects p ON p.id = ter.project_id
            WHERE ${whereConditions.join(' AND ')}
        `, queryParams);

        const total = parseInt(countResult.rows[0].total);

        // Get outputs
        const result = await query(`
            SELECT
                ter.id,
                ter.project_id,
                ter.output,
                ter.share_token,
                ter.slug,
                ter.vote_count,
                ter.share_count,
                ter.view_count,
                ter.favorite_count,
                ter.created_at,
                ter.tokens_used,
                ter.model_used,
                p.name as tool_name,
                p.slug as tool_slug,
                p.description as tool_description,
                p.metadata as tool_metadata,
                p.icon_url as tool_icon,
                u.email as creator_email,
                COALESCE(NULLIF(CONCAT(u.first_name, ' ', u.last_name), ' '), u.email) as creator_name,
                calculate_trending_score(ter.vote_count, ter.share_count, ter.view_count, ter.created_at) as trending_score
            FROM tool_execution_results ter
            INNER JOIN projects p ON p.id = ter.project_id
            LEFT JOIN users u ON u.id = ter.user_id
            WHERE ${whereConditions.join(' AND ')}
            ORDER BY ${orderBy}
            LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}
        `, [...queryParams, limit, offset]);

        // Extract public descriptions from metadata for each output
        const outputs = result.rows.map(output => {
            if (output.tool_metadata && typeof output.tool_metadata === 'object') {
                output.public_description = output.tool_metadata.publicDescription || output.tool_description;
            } else {
                output.public_description = output.tool_description;
            }
            return output;
        });

        return {
            outputs,
            total,
            hasMore: (offset + limit) < total,
            page: Math.floor(offset / limit) + 1,
            totalPages: Math.ceil(total / limit)
        };
    } catch (error) {
        logger.error('Error getting gallery feed:', error);
        throw error;
    }
}

/**
 * Vote on an output (like/unlike)
 *
 * @param {string} outputId - Output ID
 * @param {string} userId - User ID (optional for anonymous)
 * @param {string} ipAddress - IP address for anonymous voting
 * @returns {Promise<Object>} { success, voted, voteCount }
 */
async function toggleVote(outputId, userId = null, ipAddress = null) {
    try {
        // Check if user/IP already voted
        let existingVote;

        if (userId) {
            existingVote = await query(
                'SELECT id FROM output_votes WHERE output_id = $1 AND user_id = $2',
                [outputId, userId]
            );
        } else if (ipAddress) {
            existingVote = await query(
                'SELECT id FROM output_votes WHERE output_id = $1 AND ip_address = $2',
                [outputId, ipAddress]
            );
        } else {
            throw new Error('Either userId or ipAddress must be provided');
        }

        if (existingVote.rows.length > 0) {
            // Remove vote
            await query('DELETE FROM output_votes WHERE id = $1', [existingVote.rows[0].id]);

            // Get updated vote count
            const result = await query(
                'SELECT vote_count FROM tool_execution_results WHERE id = $1',
                [outputId]
            );

            return {
                success: true,
                voted: false,
                voteCount: result.rows[0].vote_count
            };
        } else {
            // Add vote
            await query(
                'INSERT INTO output_votes (output_id, user_id, ip_address) VALUES ($1, $2, $3)',
                [outputId, userId, ipAddress]
            );

            // Get updated vote count
            const result = await query(
                'SELECT vote_count FROM tool_execution_results WHERE id = $1',
                [outputId]
            );

            return {
                success: true,
                voted: true,
                voteCount: result.rows[0].vote_count
            };
        }
    } catch (error) {
        logger.error('Error toggling vote:', error);
        throw error;
    }
}

/**
 * Check if user/IP has voted on an output
 *
 * @param {string} outputId - Output ID
 * @param {string} userId - User ID (optional)
 * @param {string} ipAddress - IP address
 * @returns {Promise<boolean>} Whether user has voted
 */
async function hasVoted(outputId, userId = null, ipAddress = null) {
    try {
        let result;

        if (userId) {
            result = await query(
                'SELECT id FROM output_votes WHERE output_id = $1 AND user_id = $2',
                [outputId, userId]
            );
        } else if (ipAddress) {
            result = await query(
                'SELECT id FROM output_votes WHERE output_id = $1 AND ip_address = $2',
                [outputId, ipAddress]
            );
        } else {
            return false;
        }

        return result.rows.length > 0;
    } catch (error) {
        logger.error('Error checking vote status:', error);
        return false;
    }
}

/**
 * Toggle favorite status for an output (requires authentication)
 *
 * @param {string} outputId - Output ID
 * @param {string} userId - User ID
 * @param {string} collectionName - Collection name (optional)
 * @returns {Promise<Object>} { success, favorited, favoriteCount }
 */
async function toggleFavorite(outputId, userId, collectionName = null) {
    try {
        // Check if already favorited
        const existing = await query(
            'SELECT id FROM output_favorites WHERE output_id = $1 AND user_id = $2',
            [outputId, userId]
        );

        if (existing.rows.length > 0) {
            // Remove favorite
            await query('DELETE FROM output_favorites WHERE id = $1', [existing.rows[0].id]);

            // Get updated favorite count
            const result = await query(
                'SELECT favorite_count FROM tool_execution_results WHERE id = $1',
                [outputId]
            );

            return {
                success: true,
                favorited: false,
                favoriteCount: result.rows[0].favorite_count
            };
        } else {
            // Add favorite
            await query(
                'INSERT INTO output_favorites (output_id, user_id, collection_name) VALUES ($1, $2, $3)',
                [outputId, userId, collectionName]
            );

            // Get updated favorite count
            const result = await query(
                'SELECT favorite_count FROM tool_execution_results WHERE id = $1',
                [outputId]
            );

            return {
                success: true,
                favorited: true,
                favoriteCount: result.rows[0].favorite_count
            };
        }
    } catch (error) {
        logger.error('Error toggling favorite:', error);
        throw error;
    }
}

/**
 * Get user's favorited outputs
 *
 * @param {string} userId - User ID
 * @param {string} collectionName - Filter by collection (optional)
 * @returns {Promise<Array>} Array of favorited outputs
 */
async function getUserFavorites(userId, collectionName = null) {
    try {
        let whereClause = 'of.user_id = $1';
        let params = [userId];

        if (collectionName) {
            whereClause += ' AND of.collection_name = $2';
            params.push(collectionName);
        }

        const result = await query(`
            SELECT
                ter.*,
                p.name as tool_name,
                p.slug as tool_slug,
                p.icon_url as tool_icon,
                of.collection_name,
                of.notes as favorite_notes,
                of.created_at as favorited_at
            FROM output_favorites of
            INNER JOIN tool_execution_results ter ON ter.id = of.output_id
            INNER JOIN projects p ON p.id = ter.project_id
            WHERE ${whereClause}
            ORDER BY of.created_at DESC
        `, params);

        return result.rows;
    } catch (error) {
        logger.error('Error getting user favorites:', error);
        throw error;
    }
}

/**
 * Track a share event
 *
 * @param {string} outputId - Output ID
 * @param {string} platform - Share platform (twitter, facebook, etc.)
 * @returns {Promise<void>}
 */
async function trackShare(outputId, platform = 'direct') {
    try {
        await query(
            'UPDATE tool_execution_results SET share_count = share_count + 1 WHERE id = $1',
            [outputId]
        );

        logger.info(`Share tracked: output=${outputId}, platform=${platform}`);
    } catch (error) {
        logger.error('Error tracking share:', error);
    }
}

/**
 * Flag an output for moderation
 *
 * @param {string} outputId - Output ID
 * @param {string} reason - Flag reason
 * @param {string} userId - User ID (optional)
 * @param {string} ipAddress - IP address
 * @param {string} description - Additional details
 * @returns {Promise<Object>} { success, message }
 */
async function flagOutput(outputId, reason, userId = null, ipAddress = null, description = null) {
    try {
        await query(`
            INSERT INTO output_flags (output_id, user_id, reason, description, ip_address)
            VALUES ($1, $2, $3, $4, $5)
        `, [outputId, userId, reason, description, ipAddress]);

        return {
            success: true,
            message: 'Output flagged for review'
        };
    } catch (error) {
        logger.error('Error flagging output:', error);
        throw error;
    }
}

/**
 * Get gallery statistics for a tool
 *
 * @param {string} projectId - Tool/project ID
 * @returns {Promise<Object>} Statistics object
 */
async function getToolStats(projectId) {
    try {
        const result = await query(`
            SELECT
                COUNT(*) as total_outputs,
                SUM(view_count) as total_views,
                SUM(vote_count) as total_votes,
                SUM(share_count) as total_shares,
                SUM(favorite_count) as total_favorites,
                AVG(vote_count) as avg_votes,
                MAX(vote_count) as max_votes
            FROM tool_execution_results
            WHERE project_id = $1 AND is_public = TRUE AND moderation_status = 'approved'
        `, [projectId]);

        return result.rows[0];
    } catch (error) {
        logger.error('Error getting tool stats:', error);
        throw error;
    }
}

/**
 * Delete an output result (only by tool creator)
 *
 * @param {string} outputId - Output ID to delete
 * @param {string} userId - User ID (must be tool creator)
 * @returns {Promise<Object>} { success, message }
 */
async function deleteOutput(outputId, userId) {
    try {
        // First, verify the user owns the tool that generated this output
        const verifyResult = await query(`
            SELECT ter.id, ter.project_id, p.user_id as tool_owner_id, p.name as tool_name
            FROM tool_execution_results ter
            INNER JOIN projects p ON p.id = ter.project_id
            WHERE ter.id = $1
        `, [outputId]);

        if (verifyResult.rows.length === 0) {
            return {
                success: false,
                message: 'Output not found'
            };
        }

        const output = verifyResult.rows[0];

        // Check if user is the tool creator
        if (output.tool_owner_id !== userId) {
            return {
                success: false,
                message: 'Unauthorized: Only the tool creator can delete results',
                authorized: false
            };
        }

        // Delete the output (CASCADE will handle related votes, favorites, flags)
        await query('DELETE FROM tool_execution_results WHERE id = $1', [outputId]);

        logger.info(`Output deleted: ${outputId} from tool ${output.tool_name} by user ${userId}`);

        return {
            success: true,
            message: 'Output deleted successfully'
        };
    } catch (error) {
        logger.error('Error deleting output:', error);
        throw error;
    }
}

/**
 * Get all outputs for a tool (for tool creator management)
 *
 * @param {string} projectId - Tool/project ID
 * @param {string} userId - User ID (must be tool creator)
 * @param {number} limit - Results per page
 * @param {number} offset - Pagination offset
 * @returns {Promise<Object>} { outputs, total, hasMore }
 */
async function getToolOutputs(projectId, userId, limit = 50, offset = 0) {
    try {
        // Verify user owns the tool
        const toolCheck = await query(
            'SELECT id, user_id FROM projects WHERE id = $1',
            [projectId]
        );

        if (toolCheck.rows.length === 0) {
            throw new Error('Tool not found');
        }

        if (toolCheck.rows[0].user_id !== userId) {
            throw new Error('Unauthorized: You do not own this tool');
        }

        // Get total count
        const countResult = await query(
            'SELECT COUNT(*) as total FROM tool_execution_results WHERE project_id = $1',
            [projectId]
        );

        const total = parseInt(countResult.rows[0].total);

        // Get outputs
        const result = await query(`
            SELECT
                id,
                output,
                share_token,
                inputs,
                is_public,
                moderation_status,
                vote_count,
                view_count,
                share_count,
                favorite_count,
                created_at,
                tokens_used,
                model_used,
                cost
            FROM tool_execution_results
            WHERE project_id = $1
            ORDER BY created_at DESC
            LIMIT $2 OFFSET $3
        `, [projectId, limit, offset]);

        return {
            outputs: result.rows,
            total,
            hasMore: (offset + limit) < total,
            page: Math.floor(offset / limit) + 1,
            totalPages: Math.ceil(total / limit)
        };
    } catch (error) {
        logger.error('Error getting tool outputs:', error);
        throw error;
    }
}

/**
 * Save a PE2 tool execution result to the gallery
 * This is a wrapper around saveOutput that handles PE2-specific details
 *
 * @param {Object} data - Output data
 * @param {number} data.projectId - PE2 project ID (integer)
 * @param {string} data.projectSlug - PE2 project slug
 * @param {string} data.userId - User ID (optional)
 * @param {string} data.sessionId - Session ID (optional)
 * @param {Object} data.inputs - User inputs
 * @param {string} data.output - AI-generated output
 * @param {Object} data.tokensUsed - Token usage stats
 * @param {string} data.modelUsed - AI model name
 * @param {number} data.cost - Generation cost
 * @param {number} data.generationTimeMs - Generation time in milliseconds
 * @param {string} data.ipAddress - User IP address
 * @param {string} data.userAgent - User agent string
 * @param {boolean} data.isPublic - Whether output should be public
 * @returns {Promise<Object>} Created output record
 */
async function saveOutputForPE2(data) {
    try {
        // PE2 projects use integer IDs, but the gallery uses UUIDs
        // We need to create a mapping or use a special format
        // For now, we'll use a special UUID format for PE2 projects

        const pe2ProjectUUID = `00000000-0000-0000-0000-${String(data.projectId).padStart(12, '0')}`;

        // Save to gallery with PE2 marker
        const result = await saveOutput({
            ...data,
            projectId: pe2ProjectUUID, // Use special UUID format
            metadata: {
                ...data.metadata,
                source: 'pe2',
                pe2_project_id: data.projectId,
                pe2_project_slug: data.projectSlug
            }
        });

        // Also save to PE2-specific analytics if needed
        if (data.projectId) {
            try {
                await query(`
                    UPDATE pe2_projects
                    SET total_executions = total_executions + 1
                    WHERE id = $1
                `, [data.projectId]);
            } catch (err) {
                logger.error('Failed to update PE2 execution count:', err);
            }
        }

        return result;
    } catch (error) {
        logger.error('Error saving PE2 output:', error);
        throw error;
    }
}

/**
 * Get outputs for a PE2 tool
 * @param {number} projectId - PE2 project ID
 * @param {number} limit - Number of outputs to retrieve
 * @param {number} offset - Offset for pagination
 */
async function getPE2ToolOutputs(projectId, limit = 20, offset = 0) {
    try {
        // Convert PE2 project ID to special UUID format
        const pe2ProjectUUID = `00000000-0000-0000-0000-${String(projectId).padStart(12, '0')}`;

        return await getToolOutputs(pe2ProjectUUID, limit, offset);
    } catch (error) {
        logger.error('Error getting PE2 tool outputs:', error);
        throw error;
    }
}

module.exports = {
    saveOutput,
    getOutput,
    getFeed,
    toggleVote,
    hasVoted,
    toggleFavorite,
    getUserFavorites,
    trackShare,
    flagOutput,
    getToolStats,
    deleteOutput,
    getToolOutputs,
    generateShareToken,
    generateSlug,
    saveOutputForPE2,
    getPE2ToolOutputs
};
