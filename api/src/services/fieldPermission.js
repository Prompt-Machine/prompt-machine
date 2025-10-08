// ========================================
// FIELD PERMISSION SERVICE v2.0.0
// Field-Level Access Control & Monetization Engine
// ========================================

const { db, query } = require('../config/database');
const { logger } = require('../utils/logger');
const { getCache, setCache } = require('../config/redis');

class FieldPermissionService {
    constructor() {
        // Define package hierarchy
        this.packageHierarchy = {
            free: 0,
            registered: 1,
            basic: 2,
            premium: 3,
            enterprise: 4
        };

        // Cache configuration
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes
        this.cachePrefix = 'field_permission:';
    }

    /**
     * Check if user has access to a specific field
     */
    async checkFieldAccess(userId, fieldId, userPackageId) {
        try {
            // Try to get from cache first
            const cacheKey = `${this.cachePrefix}${userId}:${fieldId}`;
            const cached = await getCache(cacheKey);
            
            if (cached !== null) {
                return JSON.parse(cached);
            }

            // Get field permission requirements
            const fieldPermResult = await query(
                `SELECT fp.*, sp.name as package_name, sp.features
                 FROM field_permissions fp
                 LEFT JOIN subscription_plans sp ON fp.package_id = sp.id
                 WHERE fp.field_id = $1`,
                [fieldId]
            );

            // If no specific permission set, field is free
            if (fieldPermResult.rows.length === 0) {
                await this.cachePermission(cacheKey, true);
                return true;
            }

            const requiredPackage = fieldPermResult.rows[0];

            // Get user's package
            const userPackage = await this.getUserPackage(userId, userPackageId);
            
            // Check if user's package meets requirements
            const hasAccess = this.comparePackageLevels(
                userPackage?.package_name || 'free',
                requiredPackage.access_level
            );

            // Cache the result
            await this.cachePermission(cacheKey, hasAccess);

            return hasAccess;

        } catch (error) {
            logger.error('Field access check error:', error);
            // Default to no access on error for security
            return false;
        }
    }

    /**
     * Get fields accessible to a user for a project
     */
    async getAccessibleFields(userId, projectId) {
        try {
            // Get user's package
            const userPackage = await this.getUserPackage(userId);
            const userLevel = this.packageHierarchy[userPackage?.package_name || 'free'];

            // Get all fields for the project with permissions
            const fieldsResult = await query(
                `SELECT 
                    pf.*,
                    fp.package_id,
                    fp.access_level,
                    fp.upgrade_prompt,
                    sp.name as required_package_name,
                    sp.name as required_package_display
                 FROM project_fields pf
                 LEFT JOIN field_permissions fp ON pf.id = fp.field_id
                 LEFT JOIN subscription_plans sp ON fp.package_id = sp.id
                 WHERE pf.project_id = $1
                 ORDER BY pf.sort_order`,
                [projectId]
            );

            // Categorize fields by accessibility
            const accessible = [];
            const locked = [];
            const upgradeable = [];

            for (const field of fieldsResult.rows) {
                const fieldData = {
                    ...field,
                    isAccessible: true,
                    isLocked: false,
                    upgradeRequired: null
                };

                if (field.access_level && field.access_level !== 'free') {
                    const requiredLevel = this.packageHierarchy[field.access_level];
                    
                    if (userLevel >= requiredLevel) {
                        accessible.push(fieldData);
                    } else {
                        fieldData.isAccessible = false;
                        fieldData.isLocked = true;
                        fieldData.upgradeRequired = field.required_package_display;
                        fieldData.upgradePrompt = field.upgrade_prompt;
                        
                        // Check if it's the next tier up (upgradeable)
                        if (userLevel === requiredLevel - 1) {
                            upgradeable.push(fieldData);
                        } else {
                            locked.push(fieldData);
                        }
                    }
                } else {
                    // No permission required, field is free
                    accessible.push(fieldData);
                }
            }

            return {
                accessible,
                locked,
                upgradeable,
                summary: {
                    totalFields: fieldsResult.rows.length,
                    accessibleCount: accessible.length,
                    lockedCount: locked.length,
                    upgradeableCount: upgradeable.length,
                    accessPercentage: Math.round((accessible.length / fieldsResult.rows.length) * 100)
                }
            };

        } catch (error) {
            logger.error('Get accessible fields error:', error);
            throw new Error('Failed to determine field accessibility');
        }
    }

    /**
     * Filter responses based on user permissions
     */
    async filterResponsesByPermission({ responses, userId, projectId }) {
        try {
            // Get field permissions for the project
            const fieldsResult = await query(
                `SELECT pf.id, pf.field_label, fp.access_level, fp.package_id
                 FROM project_fields pf
                 LEFT JOIN field_permissions fp ON pf.id = fp.field_id
                 WHERE pf.project_id = $1`,
                [projectId]
            );

            // Get user's package level
            const userPackage = await this.getUserPackage(userId);
            const userLevel = this.packageHierarchy[userPackage?.package_name || 'free'];

            // Filter responses
            const filteredResponses = {};
            const blockedFields = [];

            for (const [fieldId, value] of Object.entries(responses)) {
                const field = fieldsResult.rows.find(f => f.id === fieldId);
                
                if (!field) continue;

                // Check if field has access restrictions
                if (field.access_level && field.access_level !== 'free') {
                    const requiredLevel = this.packageHierarchy[field.access_level];
                    
                    if (userLevel >= requiredLevel) {
                        filteredResponses[fieldId] = value;
                    } else {
                        blockedFields.push({
                            fieldId,
                            fieldName: field.field_label,
                            requiredPackage: field.access_level
                        });
                    }
                } else {
                    // No restriction, include the response
                    filteredResponses[fieldId] = value;
                }
            }

            return {
                accessible: filteredResponses,
                blocked: blockedFields,
                totalFields: Object.keys(responses).length,
                accessibleCount: Object.keys(filteredResponses).length,
                blockedCount: blockedFields.length
            };

        } catch (error) {
            logger.error('Response filtering error:', error);
            // Return original responses on error
            return {
                accessible: responses,
                blocked: [],
                totalFields: Object.keys(responses).length,
                accessibleCount: Object.keys(responses).length,
                blockedCount: 0
            };
        }
    }

    /**
     * Generate upgrade prompts based on locked content
     */
    async generateUpgradePrompts(projectId, userId) {
        try {
            // Get user's current package
            const userPackage = await this.getUserPackage(userId);
            const currentLevel = userPackage?.package_name || 'free';

            // Get locked fields for this user
            const lockedFieldsResult = await query(
                `SELECT 
                    pf.field_label,
                    pf.field_description,
                    fp.access_level,
                    fp.upgrade_prompt,
                    sp.name as required_package,
                    sp.price_monthly,
                    up.title as prompt_title,
                    up.message as prompt_message,
                    up.cta_text,
                    up.cta_url
                 FROM project_fields pf
                 JOIN field_permissions fp ON pf.id = fp.field_id
                 LEFT JOIN subscription_plans sp ON fp.package_id = sp.id
                 LEFT JOIN upgrade_prompts up ON sp.id = up.package_id
                 WHERE pf.project_id = $1
                 AND fp.access_level != 'free'
                 AND fp.access_level != $2
                 ORDER BY sp.price_monthly DESC
                 LIMIT 5`,
                [projectId, currentLevel]
            );

            if (lockedFieldsResult.rows.length === 0) {
                return null;
            }

            // Get the most relevant upgrade prompt
            const topPackage = lockedFieldsResult.rows[0];
            const fieldCount = lockedFieldsResult.rows.length;

            // Check for configured upgrade prompts
            const upgradePromptResult = await query(
                `SELECT * FROM upgrade_prompts 
                 WHERE trigger_type = 'field_locked' 
                 AND is_active = TRUE 
                 ORDER BY priority ASC 
                 LIMIT 1`
            );

            const configuredPrompt = upgradePromptResult.rows[0];

            return {
                title: topPackage.prompt_title || configuredPrompt?.title || `Unlock ${fieldCount} Premium Features`,
                message: topPackage.prompt_message || configuredPrompt?.message || 
                    `Upgrade to ${topPackage.required_package} to access advanced analysis features including: ${lockedFieldsResult.rows.slice(0, 3).map(f => f.field_label).join(', ')}`,
                cta: {
                    text: topPackage.cta_text || configuredPrompt?.cta_text || 'Upgrade Now',
                    url: topPackage.cta_url || configuredPrompt?.cta_url || '/pricing'
                },
                features: lockedFieldsResult.rows.map(f => ({
                    name: f.field_label,
                    description: f.field_description,
                    upgradePrompt: f.upgrade_prompt
                })),
                packageInfo: {
                    name: topPackage.required_package,
                    price: topPackage.price_monthly
                },
                styling: configuredPrompt?.styling || {}
            };

        } catch (error) {
            logger.error('Generate upgrade prompts error:', error);
            return null;
        }
    }

    /**
     * Check project-level access
     */
    async checkProjectAccess(userId, projectId) {
        try {
            // Get project details
            const projectResult = await query(
                `SELECT p.*, sp.name as required_package
                 FROM projects p
                 LEFT JOIN subscription_plans sp ON p.required_package_id = sp.id
                 WHERE p.id = $1`,
                [projectId]
            );

            if (projectResult.rows.length === 0) {
                return { hasAccess: false, reason: 'Project not found' };
            }

            const project = projectResult.rows[0];

            // Check if project is public
            if (project.is_public) {
                return { hasAccess: true, level: 'public' };
            }

            // Check if user owns the project
            if (project.user_id === userId) {
                return { hasAccess: true, level: 'owner' };
            }

            // Check if user has required package for private project
            if (project.required_package) {
                const userPackage = await this.getUserPackage(userId);
                const hasAccess = this.comparePackageLevels(
                    userPackage?.package_name || 'free',
                    project.required_package
                );

                return {
                    hasAccess,
                    level: hasAccess ? 'subscriber' : 'restricted',
                    requiredPackage: project.required_package
                };
            }

            // Default to registered user access
            return { hasAccess: !!userId, level: 'registered' };

        } catch (error) {
            logger.error('Project access check error:', error);
            return { hasAccess: false, reason: 'Error checking access' };
        }
    }

    /**
     * Enforce plan limits
     */
    async enforcePlanLimits(userId, action, resourceType) {
        try {
            const userPackage = await this.getUserPackage(userId);
            
            if (!userPackage) {
                // Free tier limits
                const limits = {
                    projects: 3,
                    fields_per_project: 10,
                    api_calls_per_day: 100,
                    storage_mb: 100
                };
                
                return this.checkLimit(userId, action, resourceType, limits);
            }

            // Get package-specific limits
            const limits = userPackage.limits || {};
            return this.checkLimit(userId, action, resourceType, limits);

        } catch (error) {
            logger.error('Enforce plan limits error:', error);
            // Allow action on error (fail open)
            return { allowed: true };
        }
    }

    /**
     * Get field access analytics
     */
    async getFieldAccessAnalytics(projectId) {
        try {
            const analyticsResult = await query(
                `WITH field_stats AS (
                    SELECT 
                        pf.id,
                        pf.field_label,
                        pf.monetization_tier,
                        fp.access_level,
                        COUNT(DISTINCT ta.session_id) as access_attempts,
                        COUNT(DISTINCT CASE WHEN ta.upgrade_clicked THEN ta.session_id END) as upgrade_clicks
                    FROM project_fields pf
                    LEFT JOIN field_permissions fp ON pf.id = fp.field_id
                    LEFT JOIN tool_analytics_v2 ta ON pf.project_id = ta.project_id
                    WHERE pf.project_id = $1
                    GROUP BY pf.id, pf.field_label, pf.monetization_tier, fp.access_level
                )
                SELECT 
                    COUNT(*) as total_fields,
                    COUNT(CASE WHEN monetization_tier != 'free' THEN 1 END) as premium_fields,
                    COUNT(CASE WHEN monetization_tier = 'free' THEN 1 END) as free_fields,
                    AVG(access_attempts) as avg_access_attempts,
                    SUM(upgrade_clicks) as total_upgrade_clicks,
                    json_agg(json_build_object(
                        'field', field_label,
                        'tier', monetization_tier,
                        'access_level', access_level,
                        'attempts', access_attempts,
                        'upgrades', upgrade_clicks
                    ) ORDER BY access_attempts DESC) as field_details
                FROM field_stats`,
                [projectId]
            );

            return analyticsResult.rows[0];

        } catch (error) {
            logger.error('Field analytics error:', error);
            return null;
        }
    }

    // ========================================
    // HELPER METHODS
    // ========================================

    /**
     * Get user's package information
     */
    async getUserPackage(userId, packageId = null) {
        try {
            let result;
            
            if (packageId) {
                // Get specific package by ID
                result = await query(
                    'SELECT * FROM subscription_plans WHERE id = $1',
                    [packageId]
                );
            } else if (userId) {
                // Get user's active subscription
                result = await query(
                    `SELECT sp.*, s.status as subscription_status
                     FROM subscriptions s
                     JOIN subscription_plans sp ON s.plan_id = sp.id
                     WHERE s.user_id = $1 
                     AND s.status IN ('active', 'trialing')
                     ORDER BY sp.price_monthly DESC
                     LIMIT 1`,
                    [userId]
                );
            } else {
                return null;
            }

            return result.rows[0] || { name: 'free', package_name: 'free', limits: {} };

        } catch (error) {
            logger.error('Get user package error:', error);
            return null;
        }
    }

    /**
     * Compare package levels
     */
    comparePackageLevels(userPackage, requiredPackage) {
        const userLevel = this.packageHierarchy[userPackage] || 0;
        const requiredLevel = this.packageHierarchy[requiredPackage] || 0;
        return userLevel >= requiredLevel;
    }

    /**
     * Cache permission result
     */
    async cachePermission(key, hasAccess) {
        try {
            await setCache(key, JSON.stringify(hasAccess), this.cacheTimeout / 1000);
        } catch (error) {
            logger.error('Cache permission error:', error);
            // Continue without cache
        }
    }

    /**
     * Check resource limit
     */
    async checkLimit(userId, action, resourceType, limits) {
        const limitKey = `${resourceType}_limit`;
        const limit = limits[limitKey];
        
        if (!limit) {
            return { allowed: true };
        }

        // Get current usage
        const usageResult = await query(
            `SELECT COUNT(*) as count 
             FROM ${resourceType} 
             WHERE user_id = $1 
             AND created_at >= CURRENT_DATE`,
            [userId]
        );

        const currentUsage = parseInt(usageResult.rows[0].count);
        const allowed = currentUsage < limit;

        return {
            allowed,
            limit,
            current: currentUsage,
            remaining: Math.max(0, limit - currentUsage),
            message: !allowed ? `You've reached the ${resourceType} limit for your plan` : null
        };
    }

    /**
     * Clear permission cache for a user
     */
    async clearUserCache(userId) {
        try {
            // In production, implement pattern-based cache clearing
            // For now, we'll rely on TTL
            logger.info(`Cache clear requested for user ${userId}`);
        } catch (error) {
            logger.error('Clear user cache error:', error);
        }
    }

    /**
     * Get upgrade path for user
     */
    async getUpgradePath(userId, targetPackage) {
        try {
            // Get user's current package
            const currentPackage = await this.getUserPackage(userId);
            const currentLevel = this.packageHierarchy[currentPackage?.package_name || 'free'];
            const targetLevel = this.packageHierarchy[targetPackage];

            // Get intermediate packages
            const packagesResult = await query(
                `SELECT * FROM subscription_plans 
                 WHERE name IN ($1, $2, $3, $4, $5)
                 ORDER BY price_monthly ASC`,
                ['free', 'registered', 'basic', 'premium', 'enterprise']
            );

            const packages = packagesResult.rows;
            const upgradePath = [];

            for (const pkg of packages) {
                const pkgLevel = this.packageHierarchy[pkg.name];
                if (pkgLevel > currentLevel && pkgLevel <= targetLevel) {
                    upgradePath.push(pkg);
                }
            }

            return {
                current: currentPackage,
                target: packages.find(p => p.name === targetPackage),
                steps: upgradePath,
                directUpgrade: upgradePath.length === 1
            };

        } catch (error) {
            logger.error('Get upgrade path error:', error);
            return null;
        }
    }
}

module.exports = FieldPermissionService;