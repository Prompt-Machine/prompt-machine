// ========================================
// VERSION MANAGER SERVICE v1.0.0
// Semantic Versioning with Auto-Detection
// ========================================

const { query, transaction } = require('../config/database');
const { logger } = require('../utils/logger');
const semver = require('semver');
const crypto = require('crypto');

class VersionManager {
    constructor() {
        // Version stages and their progression
        this.STAGES = {
            BETA: 'beta',
            RC: 'rc',
            STABLE: 'stable'
        };

        // Change types and their version impact
        this.CHANGE_IMPACTS = {
            // MAJOR changes (X.0.0) - Breaking changes
            'breaking_api': 'major',
            'breaking_database': 'major',
            'removed_feature': 'major',
            'incompatible_change': 'major',

            // MINOR changes (0.X.0) - New features
            'new_feature': 'minor',
            'new_endpoint': 'minor',
            'new_table': 'minor',
            'enhancement': 'minor',
            'new_service': 'minor',

            // PATCH changes (0.0.X) - Bug fixes
            'bugfix': 'patch',
            'security_fix': 'patch',
            'performance': 'patch',
            'documentation': 'patch',
            'typo': 'patch'
        };

        // Auto-detection patterns
        this.DETECTION_PATTERNS = {
            database: {
                breaking: [
                    /ALTER TABLE.*DROP/i,
                    /DROP TABLE/i,
                    /ALTER.*TYPE/i,
                    /RENAME COLUMN/i
                ],
                minor: [
                    /CREATE TABLE/i,
                    /ALTER TABLE.*ADD/i,
                    /CREATE INDEX/i
                ],
                patch: [
                    /UPDATE.*SET/i,
                    /INSERT INTO/i,
                    /CREATE OR REPLACE FUNCTION/i
                ]
            },
            api: {
                breaking: [
                    /removed.*endpoint/i,
                    /breaking.*change/i,
                    /deprecated.*removed/i
                ],
                minor: [
                    /router\.(post|get|put|delete)/i,
                    /new.*endpoint/i,
                    /added.*route/i
                ],
                patch: [
                    /fix/i,
                    /patch/i,
                    /bugfix/i
                ]
            },
            code: {
                breaking: [
                    /BREAKING CHANGE/,
                    /removed.*export/i,
                    /changed.*signature/i
                ],
                minor: [
                    /feat:/i,
                    /feature:/i,
                    /added.*function/i,
                    /new.*class/i
                ],
                patch: [
                    /fix:/i,
                    /fixed/i,
                    /resolved/i,
                    /patch/i
                ]
            }
        };
    }

    /**
     * Get current version of a module
     * @param {string} moduleName - Name of the module
     * @returns {object} Current version info
     */
    async getCurrentVersion(moduleName) {
        try {
            const result = await query(
                `SELECT * FROM module_versions WHERE module_name = $1`,
                [moduleName]
            );

            if (result.rows.length === 0) {
                // Module doesn't exist, create initial version
                return await this.initializeModule(moduleName);
            }

            return result.rows[0];
        } catch (error) {
            logger.error(`Failed to get current version for ${moduleName}:`, error);
            throw error;
        }
    }

    /**
     * Initialize a new module with version 1.0.0-beta.1
     * @param {string} moduleName - Name of the module
     * @param {string} description - Module description
     */
    async initializeModule(moduleName, description = '') {
        try {
            const initialVersion = '1.0.0-beta.1';

            const result = await query(
                `INSERT INTO module_versions
                (module_name, current_version, stage, stage_number,
                 major_version, minor_version, patch_version, description)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                RETURNING *`,
                [moduleName, initialVersion, this.STAGES.BETA, 1, 1, 0, 0, description]
            );

            // Add to version history
            await this.addVersionHistory(moduleName, initialVersion, 'major',
                this.STAGES.BETA, 1, 'Initial module creation', [], true);

            logger.info(`Initialized module ${moduleName} with version ${initialVersion}`);
            return result.rows[0];
        } catch (error) {
            logger.error(`Failed to initialize module ${moduleName}:`, error);
            throw error;
        }
    }

    /**
     * Analyze a change and determine its version impact
     * @param {object} change - Change details
     * @returns {string} Version impact (major, minor, patch)
     */
    analyzeChange(change) {
        const { type, category, content, filePath } = change;

        // Check explicit change type
        if (this.CHANGE_IMPACTS[type]) {
            return this.CHANGE_IMPACTS[type];
        }

        // Auto-detect from content patterns
        if (content) {
            // Check database changes
            if (category === 'database' || filePath?.includes('.sql')) {
                for (const pattern of this.DETECTION_PATTERNS.database.breaking) {
                    if (pattern.test(content)) return 'major';
                }
                for (const pattern of this.DETECTION_PATTERNS.database.minor) {
                    if (pattern.test(content)) return 'minor';
                }
                for (const pattern of this.DETECTION_PATTERNS.database.patch) {
                    if (pattern.test(content)) return 'patch';
                }
            }

            // Check API changes
            if (category === 'api' || filePath?.includes('/routes/')) {
                for (const pattern of this.DETECTION_PATTERNS.api.breaking) {
                    if (pattern.test(content)) return 'major';
                }
                for (const pattern of this.DETECTION_PATTERNS.api.minor) {
                    if (pattern.test(content)) return 'minor';
                }
                for (const pattern of this.DETECTION_PATTERNS.api.patch) {
                    if (pattern.test(content)) return 'patch';
                }
            }

            // Check code changes
            for (const pattern of this.DETECTION_PATTERNS.code.breaking) {
                if (pattern.test(content)) return 'major';
            }
            for (const pattern of this.DETECTION_PATTERNS.code.minor) {
                if (pattern.test(content)) return 'minor';
            }
            for (const pattern of this.DETECTION_PATTERNS.code.patch) {
                if (pattern.test(content)) return 'patch';
            }
        }

        // Default to patch for unknown changes
        return 'patch';
    }

    /**
     * Record a change and potentially update version
     * @param {string} moduleName - Module name
     * @param {object} changeData - Change details
     * @returns {object} Version update result
     */
    async recordChange(moduleName, changeData) {
        try {
            const {
                changeType,
                category,
                filePath,
                description,
                content,
                technicalDetails,
                autoDetected = true,
                userId = null
            } = changeData;

            // Analyze the change impact
            const versionImpact = this.analyzeChange({
                type: changeType,
                category,
                content,
                filePath
            });

            // Calculate detection confidence
            const confidence = autoDetected ? this.calculateConfidence(changeData) : 1.0;

            // Record the change
            const changeResult = await query(
                `INSERT INTO version_changes
                (module_name, change_type, severity, category, file_path,
                 description, technical_details, version_impact,
                 auto_detected, detection_confidence, created_by)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
                RETURNING *`,
                [
                    moduleName,
                    changeType,
                    this.getSeverity(versionImpact),
                    category,
                    filePath,
                    description,
                    JSON.stringify(technicalDetails || {}),
                    versionImpact,
                    autoDetected,
                    confidence,
                    userId
                ]
            );

            // Check if we should update version
            const shouldUpdate = await this.shouldUpdateVersion(moduleName, versionImpact);

            if (shouldUpdate) {
                return await this.updateVersion(moduleName, versionImpact, [changeResult.rows[0]]);
            }

            return {
                change: changeResult.rows[0],
                versionUpdated: false
            };
        } catch (error) {
            logger.error(`Failed to record change for ${moduleName}:`, error);
            throw error;
        }
    }

    /**
     * Update module version based on impact
     * @param {string} moduleName - Module name
     * @param {string} impact - Version impact (major, minor, patch)
     * @param {array} changes - Array of changes included
     * @returns {object} New version info
     */
    async updateVersion(moduleName, impact, changes = []) {
        try {
            const current = await this.getCurrentVersion(moduleName);
            const currentVersion = current.current_version;

            // Parse current version
            const versionParts = this.parseVersion(currentVersion);
            let { major, minor, patch, stage, stageNumber } = versionParts;

            // Increment based on impact
            switch (impact) {
                case 'major':
                    major++;
                    minor = 0;
                    patch = 0;
                    break;
                case 'minor':
                    minor++;
                    patch = 0;
                    break;
                case 'patch':
                    patch++;
                    break;
            }

            // Build new version string
            let newVersion = `${major}.${minor}.${patch}`;
            if (stage && stage !== this.STAGES.STABLE) {
                newVersion += `-${stage}.${stageNumber}`;
            }

            // Update module version
            await transaction(async (client) => {
                // Update module_versions table
                await client.query(
                    `UPDATE module_versions
                    SET current_version = $1,
                        previous_version = $2,
                        major_version = $3,
                        minor_version = $4,
                        patch_version = $5,
                        updated_at = NOW()
                    WHERE module_name = $6`,
                    [newVersion, currentVersion, major, minor, patch, moduleName]
                );

                // Mark old version as not current
                await client.query(
                    `UPDATE version_history
                    SET is_current = FALSE
                    WHERE module_name = $1`,
                    [moduleName]
                );

                // Add to version history
                await client.query(
                    `INSERT INTO version_history
                    (module_name, version, version_type, stage, stage_number,
                     summary, detailed_changes, is_current, auto_generated)
                    VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, TRUE)`,
                    [
                        moduleName,
                        newVersion,
                        impact,
                        stage || this.STAGES.STABLE,
                        stageNumber || null,
                        `Auto-generated ${impact} version update`,
                        JSON.stringify(changes.map(c => ({
                            type: c.change_type,
                            description: c.description
                        })))
                    ]
                );

                // Update changes with included version
                for (const change of changes) {
                    await client.query(
                        `UPDATE version_changes
                        SET included_in_version = $1
                        WHERE id = $2`,
                        [newVersion, change.id]
                    );
                }
            });

            logger.info(`Updated ${moduleName} from ${currentVersion} to ${newVersion}`);

            return {
                moduleName,
                previousVersion: currentVersion,
                newVersion,
                impact,
                changes: changes.length
            };
        } catch (error) {
            logger.error(`Failed to update version for ${moduleName}:`, error);
            throw error;
        }
    }

    /**
     * Promote module to next stage (beta -> rc -> stable)
     * @param {string} moduleName - Module name
     * @returns {object} New version info
     */
    async promoteStage(moduleName) {
        try {
            const current = await this.getCurrentVersion(moduleName);
            const versionParts = this.parseVersion(current.current_version);
            let { major, minor, patch, stage, stageNumber } = versionParts;

            let newStage, newStageNumber;

            if (stage === this.STAGES.BETA) {
                // Beta -> RC
                newStage = this.STAGES.RC;
                newStageNumber = 1;
            } else if (stage === this.STAGES.RC) {
                // RC -> Stable
                newStage = this.STAGES.STABLE;
                newStageNumber = null;
            } else {
                throw new Error(`Module ${moduleName} is already at stable stage`);
            }

            // Build new version
            let newVersion = `${major}.${minor}.${patch}`;
            if (newStage !== this.STAGES.STABLE) {
                newVersion += `-${newStage}.${newStageNumber}`;
            }

            // Update database
            await transaction(async (client) => {
                await client.query(
                    `UPDATE module_versions
                    SET current_version = $1,
                        previous_version = $2,
                        stage = $3,
                        stage_number = $4,
                        updated_at = NOW()
                    WHERE module_name = $5`,
                    [newVersion, current.current_version, newStage, newStageNumber, moduleName]
                );

                await this.addVersionHistory(
                    moduleName,
                    newVersion,
                    'stage',
                    newStage,
                    newStageNumber,
                    `Promoted from ${stage} to ${newStage}`,
                    [],
                    true
                );
            });

            logger.info(`Promoted ${moduleName} from ${current.current_version} to ${newVersion}`);

            return {
                moduleName,
                previousVersion: current.current_version,
                newVersion,
                previousStage: stage,
                newStage
            };
        } catch (error) {
            logger.error(`Failed to promote stage for ${moduleName}:`, error);
            throw error;
        }
    }

    /**
     * Get version history for a module
     * @param {string} moduleName - Module name
     * @param {number} limit - Number of entries to return
     * @returns {array} Version history
     */
    async getVersionHistory(moduleName, limit = 50) {
        try {
            const result = await query(
                `SELECT * FROM version_history
                WHERE module_name = $1
                ORDER BY created_at DESC
                LIMIT $2`,
                [moduleName, limit]
            );

            return result.rows;
        } catch (error) {
            logger.error(`Failed to get version history for ${moduleName}:`, error);
            throw error;
        }
    }

    /**
     * Compare two versions
     * @param {string} version1 - First version
     * @param {string} version2 - Second version
     * @returns {number} -1 if v1 < v2, 0 if equal, 1 if v1 > v2
     */
    compareVersions(version1, version2) {
        // Remove stage suffixes for comparison
        const v1Clean = version1.replace(/-.*$/, '');
        const v2Clean = version2.replace(/-.*$/, '');

        return semver.compare(v1Clean, v2Clean);
    }

    /**
     * Check if version is compatible
     * @param {string} requiredVersion - Required version
     * @param {string} currentVersion - Current version
     * @returns {boolean} True if compatible
     */
    isCompatible(requiredVersion, currentVersion) {
        // Remove stage suffixes
        const reqClean = requiredVersion.replace(/-.*$/, '');
        const currClean = currentVersion.replace(/-.*$/, '');

        return semver.satisfies(currClean, `>=${reqClean}`);
    }

    /**
     * Get migration path between versions
     * @param {string} moduleName - Module name
     * @param {string} fromVersion - Starting version
     * @param {string} toVersion - Target version
     * @returns {array} Migration steps
     */
    async getMigrationPath(moduleName, fromVersion, toVersion) {
        try {
            const result = await query(
                `SELECT * FROM version_compatibility
                WHERE module_name = $1
                  AND version_from >= $2
                  AND version_to <= $3
                ORDER BY version_from`,
                [moduleName, fromVersion, toVersion]
            );

            return result.rows.map(row => ({
                from: row.version_from,
                to: row.version_to,
                requiresMigration: row.requires_migration,
                migrationScript: row.migration_script,
                notes: row.compatibility_notes
            }));
        } catch (error) {
            logger.error(`Failed to get migration path for ${moduleName}:`, error);
            throw error;
        }
    }

    // ========================================
    // HELPER METHODS
    // ========================================

    /**
     * Parse version string into components
     * @param {string} version - Version string
     * @returns {object} Version components
     */
    parseVersion(version) {
        const match = version.match(/^(\d+)\.(\d+)\.(\d+)(?:-(\w+)\.(\d+))?$/);

        if (!match) {
            throw new Error(`Invalid version format: ${version}`);
        }

        return {
            major: parseInt(match[1]),
            minor: parseInt(match[2]),
            patch: parseInt(match[3]),
            stage: match[4] || this.STAGES.STABLE,
            stageNumber: match[5] ? parseInt(match[5]) : null
        };
    }

    /**
     * Calculate confidence score for auto-detection
     * @param {object} changeData - Change data
     * @returns {number} Confidence score (0-1)
     */
    calculateConfidence(changeData) {
        let confidence = 0.5; // Base confidence

        // Increase confidence for explicit patterns
        if (changeData.changeType && this.CHANGE_IMPACTS[changeData.changeType]) {
            confidence += 0.3;
        }

        // Increase for clear category
        if (changeData.category) {
            confidence += 0.1;
        }

        // Increase for detailed description
        if (changeData.description && changeData.description.length > 50) {
            confidence += 0.1;
        }

        return Math.min(confidence, 1.0);
    }

    /**
     * Get severity based on version impact
     * @param {string} impact - Version impact
     * @returns {string} Severity level
     */
    getSeverity(impact) {
        switch (impact) {
            case 'major':
                return 'critical';
            case 'minor':
                return 'major';
            case 'patch':
                return 'minor';
            default:
                return 'trivial';
        }
    }

    /**
     * Check if version should be updated
     * @param {string} moduleName - Module name
     * @param {string} impact - Version impact
     * @returns {boolean} True if should update
     */
    async shouldUpdateVersion(moduleName, impact) {
        // Get pending changes count
        const result = await query(
            `SELECT COUNT(*) as count
            FROM version_changes
            WHERE module_name = $1
              AND included_in_version IS NULL
              AND version_impact = $2`,
            [moduleName, impact]
        );

        const pendingCount = parseInt(result.rows[0].count);

        // Auto-update rules
        if (impact === 'major') return true; // Always update for breaking changes
        if (impact === 'minor' && pendingCount >= 1) return true; // Update for new features
        if (impact === 'patch' && pendingCount >= 3) return true; // Batch patches

        return false;
    }

    /**
     * Add entry to version history
     * @param {string} moduleName - Module name
     * @param {string} version - Version
     * @param {string} versionType - Type of version change
     * @param {string} stage - Version stage
     * @param {number} stageNumber - Stage number
     * @param {string} summary - Summary
     * @param {array} changes - Detailed changes
     * @param {boolean} isCurrent - Is current version
     */
    async addVersionHistory(moduleName, version, versionType, stage, stageNumber,
                           summary, changes, isCurrent = false) {
        try {
            await query(
                `INSERT INTO version_history
                (module_name, version, version_type, stage, stage_number,
                 summary, detailed_changes, is_current, auto_generated)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE)`,
                [
                    moduleName,
                    version,
                    versionType,
                    stage,
                    stageNumber,
                    summary,
                    JSON.stringify(changes),
                    isCurrent
                ]
            );
        } catch (error) {
            logger.error('Failed to add version history:', error);
            throw error;
        }
    }

    /**
     * Get version metrics for a module
     * @param {string} moduleName - Module name
     * @param {string} version - Version (optional)
     * @returns {object} Version metrics
     */
    async getVersionMetrics(moduleName, version = null) {
        try {
            let queryStr = `
                SELECT
                    vm.*,
                    (SELECT COUNT(*) FROM version_changes
                     WHERE module_name = $1
                     AND included_in_version = COALESCE($2, vm.version)) as total_changes,
                    (SELECT COUNT(*) FROM version_changes
                     WHERE module_name = $1
                     AND included_in_version = COALESCE($2, vm.version)
                     AND change_type = 'bugfix') as bug_fixes,
                    (SELECT COUNT(*) FROM version_changes
                     WHERE module_name = $1
                     AND included_in_version = COALESCE($2, vm.version)
                     AND change_type LIKE '%feature%') as new_features
                FROM version_metrics vm
                WHERE vm.module_name = $1
            `;

            const params = [moduleName, version];

            if (version) {
                queryStr += ` AND vm.version = $2`;
            } else {
                queryStr += ` ORDER BY vm.created_at DESC LIMIT 1`;
            }

            const result = await query(queryStr, params);
            return result.rows[0] || null;
        } catch (error) {
            logger.error(`Failed to get version metrics for ${moduleName}:`, error);
            throw error;
        }
    }
}

module.exports = VersionManager;