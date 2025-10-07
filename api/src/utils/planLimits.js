const { query } = require('../config/database');
const { logger } = require('./logger');

async function getUserPlanLimits(client_id) {
    try {
        const result = await query(`
            SELECT sp.limits 
            FROM clients c
            LEFT JOIN subscriptions s ON s.client_id = c.id AND s.status = 'active'
            LEFT JOIN subscription_plans sp ON sp.id = s.plan_id
            WHERE c.id = $1
            ORDER BY s.created_at DESC
            LIMIT 1
        `, [client_id]);
        
        if (result.rows.length > 0 && result.rows[0].limits) {
            return result.rows[0].limits;
        }
        
        const freePlanResult = await query(`
            SELECT limits FROM subscription_plans WHERE slug = 'free' LIMIT 1
        `);
        
        return freePlanResult.rows[0]?.limits || {
            tools: 3,
            executions: 100,
            team_members: 1,
            storage: '100MB',
            max_expertise_per_tool: 1,
            can_create_custom_expertise: false
        };
    } catch (error) {
        logger.error('Error fetching client plan limits:', error);
        return {
            tools: 3,
            executions: 100,
            team_members: 1,
            storage: '100MB',
            max_expertise_per_tool: 1,
            can_create_custom_expertise: false
        };
    }
}

async function validateExpertiseLimit(client_id, expertiseCount) {
    try {
        const limits = await getUserPlanLimits(client_id);
        const maxExpertise = limits.max_expertise_per_tool || 1;
        
        if (expertiseCount > maxExpertise) {
            return {
                valid: false,
                message: `Your plan allows up to ${maxExpertise} expertise per tool. Please upgrade to add more.`
            };
        }
        
        return {
            valid: true,
            maxExpertise
        };
    } catch (error) {
        logger.error('Error validating expertise limit:', error);
        return {
            valid: false,
            message: 'Failed to validate expertise limit'
        };
    }
}

async function canCreateCustomExpertise(client_id) {
    try {
        const limits = await getUserPlanLimits(client_id);
        const canCreate = limits.can_create_custom_expertise || false;
        
        if (!canCreate) {
            return {
                allowed: false,
                message: 'Your plan does not allow creating custom expertise. Please upgrade to Pro or Enterprise.'
            };
        }
        
        return {
            allowed: true
        };
    } catch (error) {
        logger.error('Error checking custom expertise permission:', error);
        return {
            allowed: false,
            message: 'Failed to check custom expertise permission'
        };
    }
}

async function validateToolsLimit(client_id, currentToolsCount) {
    try {
        const limits = await getUserPlanLimits(client_id);
        const maxTools = limits.tools || 3;
        
        if (maxTools !== -1 && currentToolsCount >= maxTools) {
            return {
                valid: false,
                message: `Your plan allows up to ${maxTools} tools. Please upgrade to create more.`
            };
        }
        
        return {
            valid: true,
            maxTools
        };
    } catch (error) {
        logger.error('Error validating tools limit:', error);
        return {
            valid: false,
            message: 'Failed to validate tools limit'
        };
    }
}

module.exports = {
    getUserPlanLimits,
    validateExpertiseLimit,
    canCreateCustomExpertise,
    validateToolsLimit
};
