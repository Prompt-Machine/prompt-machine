// ========================================
// VERSION TRACKER SERVICE
// Automatic Change Detection & Tracking
// ========================================

const VersionManager = require('./versionManager');
const { logger } = require('../utils/logger');

class VersionTracker {
    constructor() {
        this.versionManager = new VersionManager();
        this.trackedModules = new Set(['prompt-engineer-v2']);
    }

    /**
     * Track a PE2 tool creation
     * @param {object} toolData - Tool creation data
     * @param {string} userId - User ID who created the tool
     */
    async trackToolCreation(toolData, userId) {
        try {
            const change = {
                changeType: 'new_feature',
                category: 'tool',
                description: `Created new ${toolData.toolType || 'AI'} tool: ${toolData.name}`,
                technicalDetails: {
                    toolId: toolData.id,
                    toolType: toolData.toolType,
                    complexity: toolData.complexity,
                    fieldsCount: toolData.fields?.length || 0,
                    hasCalculations: !!toolData.calculationRules
                },
                userId
            };

            await this.versionManager.recordChange('prompt-engineer-v2', change);
            logger.info(`Tracked tool creation: ${toolData.name}`);
        } catch (error) {
            logger.error('Failed to track tool creation:', error);
        }
    }

    /**
     * Track a PE2 tool optimization
     * @param {object} optimizationData - Optimization data
     * @param {string} userId - User ID who performed optimization
     */
    async trackToolOptimization(optimizationData, userId) {
        try {
            const change = {
                changeType: 'enhancement',
                category: 'optimization',
                description: `Optimized tool ${optimizationData.toolName}: ${optimizationData.optimizationType}`,
                technicalDetails: {
                    toolId: optimizationData.toolId,
                    optimizationType: optimizationData.optimizationType,
                    beforeScore: optimizationData.beforeScore,
                    afterScore: optimizationData.afterScore,
                    improvement: optimizationData.improvementPercentage
                },
                userId
            };

            await this.versionManager.recordChange('prompt-engineer-v2', change);
            logger.info(`Tracked tool optimization: ${optimizationData.toolName}`);
        } catch (error) {
            logger.error('Failed to track tool optimization:', error);
        }
    }

    /**
     * Track a database schema change
     * @param {object} schemaChange - Schema change data
     * @param {string} userId - User ID who made the change
     */
    async trackDatabaseChange(schemaChange, userId) {
        try {
            // Analyze SQL to determine impact
            const sqlContent = schemaChange.sql || '';
            const isBreaking = /ALTER TABLE.*DROP|DROP TABLE|ALTER.*TYPE/i.test(sqlContent);
            const isAdditive = /CREATE TABLE|ALTER TABLE.*ADD/i.test(sqlContent);

            const changeType = isBreaking ? 'breaking_database' : (isAdditive ? 'new_table' : 'database_change');

            const change = {
                changeType,
                category: 'database',
                filePath: schemaChange.filePath,
                description: schemaChange.description || 'Database schema modification',
                content: sqlContent,
                technicalDetails: {
                    tables: schemaChange.affectedTables,
                    operation: schemaChange.operation
                },
                userId
            };

            await this.versionManager.recordChange('prompt-engineer-v2', change);
            logger.info(`Tracked database change: ${schemaChange.description}`);
        } catch (error) {
            logger.error('Failed to track database change:', error);
        }
    }

    /**
     * Track an API endpoint change
     * @param {object} apiChange - API change data
     * @param {string} userId - User ID who made the change
     */
    async trackAPIChange(apiChange, userId) {
        try {
            const isNewEndpoint = apiChange.operation === 'added';
            const isRemoved = apiChange.operation === 'removed';

            const changeType = isRemoved ? 'breaking_api' : (isNewEndpoint ? 'new_endpoint' : 'api_change');

            const change = {
                changeType,
                category: 'api',
                filePath: apiChange.filePath,
                description: `${apiChange.operation} API endpoint: ${apiChange.method} ${apiChange.path}`,
                technicalDetails: {
                    method: apiChange.method,
                    path: apiChange.path,
                    operation: apiChange.operation,
                    authentication: apiChange.requiresAuth
                },
                userId
            };

            await this.versionManager.recordChange('prompt-engineer-v2', change);
            logger.info(`Tracked API change: ${apiChange.method} ${apiChange.path}`);
        } catch (error) {
            logger.error('Failed to track API change:', error);
        }
    }

    /**
     * Track a bug fix
     * @param {object} bugFix - Bug fix data
     * @param {string} userId - User ID who fixed the bug
     */
    async trackBugFix(bugFix, userId) {
        try {
            const change = {
                changeType: 'bugfix',
                category: bugFix.category || 'general',
                filePath: bugFix.filePath,
                description: bugFix.description,
                technicalDetails: {
                    issueId: bugFix.issueId,
                    severity: bugFix.severity,
                    affectedComponent: bugFix.component
                },
                userId
            };

            await this.versionManager.recordChange('prompt-engineer-v2', change);
            logger.info(`Tracked bug fix: ${bugFix.description}`);
        } catch (error) {
            logger.error('Failed to track bug fix:', error);
        }
    }

    /**
     * Track a performance improvement
     * @param {object} perfData - Performance improvement data
     * @param {string} userId - User ID who made the improvement
     */
    async trackPerformanceImprovement(perfData, userId) {
        try {
            const change = {
                changeType: 'performance',
                category: 'optimization',
                description: `Performance improvement: ${perfData.description}`,
                technicalDetails: {
                    metric: perfData.metric,
                    before: perfData.beforeValue,
                    after: perfData.afterValue,
                    improvement: perfData.improvementPercentage,
                    component: perfData.component
                },
                userId
            };

            await this.versionManager.recordChange('prompt-engineer-v2', change);
            logger.info(`Tracked performance improvement: ${perfData.description}`);
        } catch (error) {
            logger.error('Failed to track performance improvement:', error);
        }
    }

    /**
     * Auto-detect changes from file modifications
     * @param {string} filePath - Path to the modified file
     * @param {string} content - File content or diff
     * @param {string} userId - User ID who made the change
     */
    async autoDetectChange(filePath, content, userId) {
        try {
            // Determine category based on file path
            let category = 'general';
            if (filePath.includes('/routes/')) category = 'api';
            else if (filePath.includes('/services/')) category = 'service';
            else if (filePath.includes('/database/') || filePath.endsWith('.sql')) category = 'database';
            else if (filePath.includes('/frontend/')) category = 'ui';

            // Let VersionManager analyze the content
            const changeData = {
                changeType: 'auto-detected',
                category,
                filePath,
                description: `Modified ${filePath}`,
                content,
                autoDetected: true,
                userId
            };

            const result = await this.versionManager.recordChange('prompt-engineer-v2', changeData);

            if (result.versionUpdated) {
                logger.info(`Auto-detected change triggered version update to ${result.newVersion}`);
            }

            return result;
        } catch (error) {
            logger.error('Failed to auto-detect change:', error);
            throw error;
        }
    }

    /**
     * Get version status for a module
     * @param {string} moduleName - Module name
     * @returns {object} Version status
     */
    async getVersionStatus(moduleName = 'prompt-engineer-v2') {
        try {
            const current = await this.versionManager.getCurrentVersion(moduleName);
            const { query } = require('../config/database');

            // Get pending changes count by type
            const pendingResult = await query(
                `SELECT
                    version_impact,
                    COUNT(*) as count
                FROM version_changes
                WHERE module_name = $1
                  AND included_in_version IS NULL
                GROUP BY version_impact`,
                [moduleName]
            );

            const pendingChanges = {};
            pendingResult.rows.forEach(row => {
                pendingChanges[row.version_impact] = parseInt(row.count);
            });

            // Get recent changes
            const recentResult = await query(
                `SELECT * FROM version_changes
                WHERE module_name = $1
                ORDER BY created_at DESC
                LIMIT 10`,
                [moduleName]
            );

            return {
                module: moduleName,
                currentVersion: current.current_version,
                stage: current.stage,
                lastUpdated: current.updated_at,
                pendingChanges: {
                    major: pendingChanges.major || 0,
                    minor: pendingChanges.minor || 0,
                    patch: pendingChanges.patch || 0,
                    total: Object.values(pendingChanges).reduce((a, b) => a + b, 0)
                },
                recentChanges: recentResult.rows,
                nextVersion: this.predictNextVersion(current, pendingChanges)
            };
        } catch (error) {
            logger.error('Failed to get version status:', error);
            throw error;
        }
    }

    /**
     * Predict next version based on pending changes
     * @param {object} current - Current version info
     * @param {object} pendingChanges - Pending changes by type
     * @returns {string} Predicted next version
     */
    predictNextVersion(current, pendingChanges) {
        const parts = this.versionManager.parseVersion(current.current_version);
        let { major, minor, patch, stage, stageNumber } = parts;

        if (pendingChanges.major > 0) {
            major++;
            minor = 0;
            patch = 0;
        } else if (pendingChanges.minor > 0) {
            minor++;
            patch = 0;
        } else if (pendingChanges.patch >= 3) {
            patch++;
        } else {
            return null; // No version change needed yet
        }

        let version = `${major}.${minor}.${patch}`;
        if (stage && stage !== 'stable') {
            version += `-${stage}.${stageNumber}`;
        }

        return version;
    }

    /**
     * Trigger version update if thresholds are met
     * @param {string} moduleName - Module name
     * @returns {object} Update result or null
     */
    async checkAndUpdateVersion(moduleName = 'prompt-engineer-v2') {
        try {
            const status = await this.getVersionStatus(moduleName);

            // Determine if we should update
            let shouldUpdate = false;
            let impact = null;

            if (status.pendingChanges.major > 0) {
                shouldUpdate = true;
                impact = 'major';
            } else if (status.pendingChanges.minor >= 1) {
                shouldUpdate = true;
                impact = 'minor';
            } else if (status.pendingChanges.patch >= 3) {
                shouldUpdate = true;
                impact = 'patch';
            }

            if (shouldUpdate && impact) {
                // Get pending changes for this impact level
                const { query } = require('../config/database');
                const changesResult = await query(
                    `SELECT * FROM version_changes
                    WHERE module_name = $1
                      AND included_in_version IS NULL
                      AND version_impact = $2`,
                    [moduleName, impact]
                );

                const result = await this.versionManager.updateVersion(
                    moduleName,
                    impact,
                    changesResult.rows
                );

                logger.info(`Auto-updated ${moduleName} to version ${result.newVersion}`);
                return result;
            }

            return null;
        } catch (error) {
            logger.error('Failed to check and update version:', error);
            throw error;
        }
    }
}

module.exports = VersionTracker;