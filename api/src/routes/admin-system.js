/**
 * Admin System Operations Routes
 * Super Admin only - system configuration, testing, backup/restore
 *
 * @version 1.0.0
 * @date 2025-11-17
 */

const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const fs = require('fs').promises;
const path = require('path');

// Middleware: Require superadmin role
const requireSuperAdmin = (req, res, next) => {
    if (req.user.role !== 'superadmin') {
        return res.status(403).json({
            error: 'Access denied',
            message: 'This endpoint requires superadmin privileges'
        });
    }
    next();
};

// ============================================================================
// API SERVER TESTING
// ============================================================================

/**
 * POST /api/admin/system/test-api
 * Test API server connection and health
 */
router.post('/test-api', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        const { api_url } = req.body;

        if (!api_url) {
            return res.status(400).json({
                error: 'Validation error',
                message: 'api_url is required'
            });
        }

        const tests = {
            url: api_url,
            timestamp: new Date().toISOString(),
            results: {}
        };

        // Test 1: Health endpoint
        try {
            const healthUrl = `${api_url.replace(/\/api$/, '')}/health`;
            const healthStart = Date.now();
            const healthResponse = await fetch(healthUrl);
            const healthDuration = Date.now() - healthStart;

            tests.results.health = {
                status: healthResponse.ok ? 'success' : 'failed',
                http_code: healthResponse.status,
                duration_ms: healthDuration,
                url: healthUrl
            };

            if (healthResponse.ok) {
                const healthData = await healthResponse.json();
                tests.results.health.data = healthData;
            }
        } catch (error) {
            tests.results.health = {
                status: 'error',
                error: error.message
            };
        }

        // Test 2: Public settings endpoint
        try {
            const settingsUrl = `${api_url}/settings/public`;
            const settingsStart = Date.now();
            const settingsResponse = await fetch(settingsUrl);
            const settingsDuration = Date.now() - settingsStart;

            tests.results.settings = {
                status: settingsResponse.ok ? 'success' : 'failed',
                http_code: settingsResponse.status,
                duration_ms: settingsDuration,
                url: settingsUrl
            };

            if (settingsResponse.ok) {
                const settingsData = await settingsResponse.json();
                tests.results.settings.settings_count = settingsData.settings?.length || 0;
            }
        } catch (error) {
            tests.results.settings = {
                status: 'error',
                error: error.message
            };
        }

        // Test 3: CSRF token endpoint
        try {
            const csrfUrl = `${api_url}/auth/csrf-token`;
            const csrfStart = Date.now();
            const csrfResponse = await fetch(csrfUrl);
            const csrfDuration = Date.now() - csrfStart;

            tests.results.csrf = {
                status: csrfResponse.ok ? 'success' : 'failed',
                http_code: csrfResponse.status,
                duration_ms: csrfDuration,
                url: csrfUrl
            };
        } catch (error) {
            tests.results.csrf = {
                status: 'error',
                error: error.message
            };
        }

        // Calculate overall status
        const allTests = Object.values(tests.results);
        const successCount = allTests.filter(t => t.status === 'success').length;
        const failedCount = allTests.filter(t => t.status === 'failed').length;
        const errorCount = allTests.filter(t => t.status === 'error').length;

        tests.summary = {
            total: allTests.length,
            success: successCount,
            failed: failedCount,
            errors: errorCount,
            overall_status: successCount === allTests.length ? 'healthy' :
                           errorCount > 0 ? 'unreachable' : 'degraded'
        };

        logger.info('API server test completed', { api_url, summary: tests.summary });

        res.json({
            success: true,
            tests
        });

    } catch (error) {
        logger.error('API test error:', error);
        res.status(500).json({
            error: 'API test failed',
            message: error.message
        });
    }
});

// ============================================================================
// DATABASE INFORMATION
// ============================================================================

/**
 * GET /api/admin/system/database-info
 * Get PostgreSQL database information
 */
router.get('/database-info', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        const dbInfo = {
            connection: {
                host: process.env.DB_HOST || 'Not configured',
                port: process.env.DB_PORT || 5432,
                database: process.env.DB_NAME || 'Not configured',
                user: process.env.DB_USER || 'Not configured',
                ssl: process.env.DB_SSL === 'true'
            },
            status: 'unknown',
            statistics: {}
        };

        // Test connection
        try {
            await query('SELECT 1 as test');
            dbInfo.status = 'connected';
        } catch (error) {
            dbInfo.status = 'error';
            dbInfo.error = error.message;
            return res.json({ success: true, database: dbInfo });
        }

        // Get database size
        try {
            const sizeResult = await query(`
                SELECT pg_size_pretty(pg_database_size($1)) as size
            `, [process.env.DB_NAME]);
            dbInfo.statistics.database_size = sizeResult.rows[0]?.size || 'Unknown';
        } catch (error) {
            logger.warn('Could not get database size:', error.message);
        }

        // Get table count
        try {
            const tableResult = await query(`
                SELECT COUNT(*) as count
                FROM information_schema.tables
                WHERE table_schema = 'public'
            `);
            dbInfo.statistics.table_count = parseInt(tableResult.rows[0]?.count || 0);
        } catch (error) {
            logger.warn('Could not get table count:', error.message);
        }

        // Get connection count
        try {
            const connResult = await query(`
                SELECT COUNT(*) as count
                FROM pg_stat_activity
                WHERE datname = $1
            `, [process.env.DB_NAME]);
            dbInfo.statistics.active_connections = parseInt(connResult.rows[0]?.count || 0);
        } catch (error) {
            logger.warn('Could not get connection count:', error.message);
        }

        // Get PostgreSQL version
        try {
            const versionResult = await query('SELECT version()');
            dbInfo.statistics.postgres_version = versionResult.rows[0]?.version || 'Unknown';
        } catch (error) {
            logger.warn('Could not get PostgreSQL version:', error.message);
        }

        // Get largest tables
        try {
            const largestTablesResult = await query(`
                SELECT
                    schemaname,
                    tablename,
                    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size,
                    pg_total_relation_size(schemaname||'.'||tablename) AS size_bytes
                FROM pg_tables
                WHERE schemaname = 'public'
                ORDER BY size_bytes DESC
                LIMIT 10
            `);
            dbInfo.statistics.largest_tables = largestTablesResult.rows;
        } catch (error) {
            logger.warn('Could not get largest tables:', error.message);
        }

        res.json({
            success: true,
            database: dbInfo
        });

    } catch (error) {
        logger.error('Database info error:', error);
        res.status(500).json({
            error: 'Failed to get database information',
            message: error.message
        });
    }
});

// ============================================================================
// DATABASE BACKUP
// ============================================================================

/**
 * POST /api/admin/system/backup-database
 * Create a database backup
 */
router.post('/backup-database', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        const backupDir = path.join(__dirname, '../../../backups');

        // Create backups directory if it doesn't exist
        await fs.mkdir(backupDir, { recursive: true });

        // Generate backup filename with timestamp
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const backupFile = `backup_${process.env.DB_NAME}_${timestamp}.sql`;
        const backupPath = path.join(backupDir, backupFile);

        logger.info('Starting database backup', { backupFile });

        // Build pg_dump command
        const pgDumpCmd = `PGPASSWORD="${process.env.DB_PASSWORD}" pg_dump -h ${process.env.DB_HOST} -p ${process.env.DB_PORT || 5432} -U ${process.env.DB_USER} -d ${process.env.DB_NAME} -F plain -f "${backupPath}"`;

        // Execute backup
        const startTime = Date.now();
        await execAsync(pgDumpCmd);
        const duration = Date.now() - startTime;

        // Get backup file size
        const stats = await fs.stat(backupPath);
        const fileSizeInBytes = stats.size;
        const fileSizeInMB = (fileSizeInBytes / (1024 * 1024)).toFixed(2);

        logger.info('Database backup completed', {
            backupFile,
            size: `${fileSizeInMB} MB`,
            duration: `${duration}ms`
        });

        res.json({
            success: true,
            message: 'Database backup created successfully',
            backup: {
                filename: backupFile,
                path: backupPath,
                size: `${fileSizeInMB} MB`,
                size_bytes: fileSizeInBytes,
                duration_ms: duration,
                created_at: new Date().toISOString()
            }
        });

    } catch (error) {
        logger.error('Database backup error:', error);
        res.status(500).json({
            error: 'Backup failed',
            message: error.message
        });
    }
});

/**
 * GET /api/admin/system/list-backups
 * List available database backups
 */
router.get('/list-backups', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        const backupDir = path.join(__dirname, '../../../backups');

        // Create directory if it doesn't exist
        await fs.mkdir(backupDir, { recursive: true });

        // Read backup files
        const files = await fs.readdir(backupDir);
        const backupFiles = files.filter(f => f.endsWith('.sql'));

        // Get file stats
        const backups = await Promise.all(
            backupFiles.map(async (filename) => {
                const filepath = path.join(backupDir, filename);
                const stats = await fs.stat(filepath);
                return {
                    filename,
                    size: `${(stats.size / (1024 * 1024)).toFixed(2)} MB`,
                    size_bytes: stats.size,
                    created_at: stats.birthtime,
                    modified_at: stats.mtime
                };
            })
        );

        // Sort by creation date (newest first)
        backups.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

        res.json({
            success: true,
            backups,
            total: backups.length
        });

    } catch (error) {
        logger.error('List backups error:', error);
        res.status(500).json({
            error: 'Failed to list backups',
            message: error.message
        });
    }
});

/**
 * GET /api/admin/system/download-backup/:filename
 * Download a specific backup file
 */
router.get('/download-backup/:filename', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        const { filename } = req.params;

        // Validate filename (prevent path traversal)
        if (filename.includes('..') || filename.includes('/') || !filename.endsWith('.sql')) {
            return res.status(400).json({
                error: 'Invalid filename',
                message: 'Filename contains invalid characters'
            });
        }

        const backupDir = path.join(__dirname, '../../../backups');
        const filepath = path.join(backupDir, filename);

        // Check if file exists
        try {
            await fs.access(filepath);
        } catch (error) {
            return res.status(404).json({
                error: 'Backup not found',
                message: 'The requested backup file does not exist'
            });
        }

        logger.info('Downloading backup', { filename, user: req.user.id });

        // Send file
        res.download(filepath, filename);

    } catch (error) {
        logger.error('Download backup error:', error);
        res.status(500).json({
            error: 'Download failed',
            message: error.message
        });
    }
});

/**
 * DELETE /api/admin/system/delete-backup/:filename
 * Delete a specific backup file
 */
router.delete('/delete-backup/:filename', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        const { filename } = req.params;

        // Validate filename (prevent path traversal)
        if (filename.includes('..') || filename.includes('/') || !filename.endsWith('.sql')) {
            return res.status(400).json({
                error: 'Invalid filename',
                message: 'Filename contains invalid characters'
            });
        }

        const backupDir = path.join(__dirname, '../../../backups');
        const filepath = path.join(backupDir, filename);

        // Delete file
        await fs.unlink(filepath);

        logger.info('Backup deleted', { filename, user: req.user.id });

        res.json({
            success: true,
            message: 'Backup deleted successfully'
        });

    } catch (error) {
        logger.error('Delete backup error:', error);
        res.status(500).json({
            error: 'Delete failed',
            message: error.message
        });
    }
});

/**
 * POST /api/admin/system/restore-database/:filename
 * Restore database from a backup file
 */
router.post('/restore-database/:filename', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        const { filename } = req.params;
        const { confirm_restore } = req.body;

        // Validate filename (prevent path traversal)
        if (filename.includes('..') || filename.includes('/') || !filename.endsWith('.sql')) {
            return res.status(400).json({
                error: 'Invalid filename',
                message: 'Filename contains invalid characters'
            });
        }

        // Require explicit confirmation
        if (confirm_restore !== 'YES_RESTORE_DATABASE') {
            return res.status(400).json({
                error: 'Confirmation required',
                message: 'You must confirm the restore operation by sending confirm_restore: "YES_RESTORE_DATABASE"'
            });
        }

        const backupDir = path.join(__dirname, '../../../backups');
        const filepath = path.join(backupDir, filename);

        // Check if file exists
        try {
            await fs.access(filepath);
        } catch (error) {
            return res.status(404).json({
                error: 'Backup not found',
                message: 'The requested backup file does not exist'
            });
        }

        logger.warn('CRITICAL: Database restore initiated', {
            filename,
            user: req.user.id,
            email: req.user.email,
            timestamp: new Date().toISOString()
        });

        // Build psql restore command
        const restoreCmd = `PGPASSWORD="${process.env.DB_PASSWORD}" psql -h ${process.env.DB_HOST} -p ${process.env.DB_PORT || 5432} -U ${process.env.DB_USER} -d ${process.env.DB_NAME} -f "${filepath}"`;

        // Execute restore
        const startTime = Date.now();
        const { stdout, stderr } = await execAsync(restoreCmd);
        const duration = Date.now() - startTime;

        logger.info('Database restore completed', {
            filename,
            duration: `${duration}ms`,
            user: req.user.id,
            warnings: stderr || 'none'
        });

        res.json({
            success: true,
            message: 'Database restored successfully',
            restore: {
                filename,
                duration_ms: duration,
                restored_at: new Date().toISOString(),
                warnings: stderr ? stderr.split('\n').filter(line => line.trim()).length : 0
            }
        });

    } catch (error) {
        logger.error('Database restore error:', error);
        res.status(500).json({
            error: 'Restore failed',
            message: error.message,
            details: 'Check server logs for more information'
        });
    }
});

/**
 * POST /api/admin/system/upload-restore
 * Upload and restore from external backup file
 */
router.post('/upload-restore', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        // This endpoint would handle file upload using multer
        // For now, return a placeholder indicating the feature
        res.status(501).json({
            error: 'Not implemented',
            message: 'Upload restore feature coming soon. Use existing backups for now.'
        });

    } catch (error) {
        logger.error('Upload restore error:', error);
        res.status(500).json({
            error: 'Upload restore failed',
            message: error.message
        });
    }
});

module.exports = router;
