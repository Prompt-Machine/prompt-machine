/**
 * Maintenance Tools API Routes
 * Super Admin only endpoints for system maintenance tasks
 */

const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs').promises;

const requireSuperAdmin = authorize(['superadmin']);
const SCRIPTS_DIR = '/opt/prompt-machine/scripts';
const DEPLOYED_TOOLS_DIR = '/opt/prompt-machine/deployed-tools';

/**
 * GET /api/maintenance/status
 * Get system maintenance status and available tools
 */
router.get('/status', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        // Get counts for various entities
        const [
            pe25Projects,
            pe2Projects,
            instavibeProjects,
            monetizerContent,
            deployedFolders,
            directoryEntries,
            orphanedDeployments
        ] = await Promise.all([
            query('SELECT COUNT(*) FROM pe25_projects'),
            query('SELECT COUNT(*) FROM pe2_projects'),
            query('SELECT COUNT(*) FROM instavibe_projects'),
            query('SELECT COUNT(*) FROM monetizer_content'),
            fs.readdir(DEPLOYED_TOOLS_DIR).then(files => files.filter(f => f !== '.' && f !== '..').length),
            query('SELECT COUNT(*) FROM public_directory'),
            query(`
                SELECT COUNT(*) FROM deployments d
                LEFT JOIN instavibe_projects ip ON ip.deployment_id = d.id
                WHERE ip.id IS NULL
            `)
        ]);

        res.json({
            success: true,
            status: {
                projects: {
                    pe25: parseInt(pe25Projects.rows[0].count),
                    pe2: parseInt(pe2Projects.rows[0].count),
                    instavibe: parseInt(instavibeProjects.rows[0].count),
                    monetizer: parseInt(monetizerContent.rows[0].count)
                },
                deployments: {
                    folders: deployedFolders,
                    directoryEntries: parseInt(directoryEntries.rows[0].count),
                    orphanedDeployments: parseInt(orphanedDeployments.rows[0].count)
                }
            }
        });
    } catch (error) {
        logger.error('Error getting maintenance status:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/maintenance/cleanup-orphans
 * Run the orphan cleanup script
 */
router.post('/cleanup-orphans', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        const scriptPath = path.join(SCRIPTS_DIR, 'cleanup-orphans.js');

        // Check if script exists
        try {
            await fs.access(scriptPath);
        } catch {
            return res.status(404).json({ success: false, error: 'Cleanup script not found' });
        }

        logger.info('Starting orphan cleanup', { userId: req.user.id });

        const output = await runScript(scriptPath);

        logger.info('Orphan cleanup completed', { userId: req.user.id });

        res.json({
            success: true,
            message: 'Orphan cleanup completed',
            output
        });
    } catch (error) {
        logger.error('Error running cleanup:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/maintenance/backfill-directory
 * Run the directory backfill script
 */
router.post('/backfill-directory', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        const scriptPath = path.join(SCRIPTS_DIR, 'backfill-directory.js');

        try {
            await fs.access(scriptPath);
        } catch {
            return res.status(404).json({ success: false, error: 'Backfill script not found' });
        }

        logger.info('Starting directory backfill', { userId: req.user.id });

        const output = await runScript(scriptPath);

        logger.info('Directory backfill completed', { userId: req.user.id });

        res.json({
            success: true,
            message: 'Directory backfill completed',
            output
        });
    } catch (error) {
        logger.error('Error running backfill:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/maintenance/redeploy-all
 * Redeploy all tools with updated headers/footers
 */
router.post('/redeploy-all', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        const scriptPath = path.join(SCRIPTS_DIR, 'redeploy-all.js');

        try {
            await fs.access(scriptPath);
        } catch {
            return res.status(404).json({ success: false, error: 'Redeploy script not found' });
        }

        logger.info('Starting full redeploy', { userId: req.user.id });

        const output = await runScript(scriptPath);

        logger.info('Full redeploy completed', { userId: req.user.id });

        res.json({
            success: true,
            message: 'All tools redeployed',
            output
        });
    } catch (error) {
        logger.error('Error running redeploy:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/maintenance/clear-directory
 * Clear all entries from the public directory
 */
router.post('/clear-directory', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        logger.info('Clearing public directory', { userId: req.user.id });

        const result = await query('DELETE FROM public_directory RETURNING id');

        logger.info('Public directory cleared', {
            userId: req.user.id,
            entriesDeleted: result.rows.length
        });

        res.json({
            success: true,
            message: `Cleared ${result.rows.length} directory entries`
        });
    } catch (error) {
        logger.error('Error clearing directory:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/maintenance/restart-api
 * Restart the API server (via pm2)
 */
router.post('/restart-api', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        logger.info('API restart requested', { userId: req.user.id });

        // Send response first, then restart
        res.json({
            success: true,
            message: 'API restart initiated. Page will reload in 5 seconds.'
        });

        // Give time for response to be sent, then restart
        setTimeout(() => {
            const { exec } = require('child_process');
            exec('pm2 restart prompt-machine-api', (error) => {
                if (error) {
                    logger.error('PM2 restart failed:', error);
                }
            });
        }, 1000);
    } catch (error) {
        logger.error('Error restarting API:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * GET /api/maintenance/logs
 * Get recent API logs
 */
router.get('/logs', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        const lines = parseInt(req.query.lines) || 50;
        const { exec } = require('child_process');

        exec(`pm2 logs prompt-machine-api --lines ${lines} --nostream 2>&1`, (error, stdout, stderr) => {
            res.json({
                success: true,
                logs: stdout || stderr || 'No logs available'
            });
        });
    } catch (error) {
        logger.error('Error getting logs:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * GET /api/maintenance/deployed-tools
 * List all deployed tool folders
 */
router.get('/deployed-tools', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        const folders = await fs.readdir(DEPLOYED_TOOLS_DIR);
        const tools = [];

        for (const folder of folders) {
            if (folder === '.' || folder === '..') continue;

            const folderPath = path.join(DEPLOYED_TOOLS_DIR, folder);
            const stat = await fs.stat(folderPath);

            if (stat.isDirectory()) {
                tools.push({
                    subdomain: folder,
                    url: `https://${folder}.tool.prompt-machine.com`,
                    modifiedAt: stat.mtime
                });
            }
        }

        // Sort by modified date, newest first
        tools.sort((a, b) => b.modifiedAt - a.modifiedAt);

        res.json({
            success: true,
            count: tools.length,
            tools
        });
    } catch (error) {
        logger.error('Error listing deployed tools:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * DELETE /api/maintenance/deployed-tools/:subdomain
 * Delete a specific deployed tool folder
 */
router.delete('/deployed-tools/:subdomain', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        const { subdomain } = req.params;
        const folderPath = path.join(DEPLOYED_TOOLS_DIR, subdomain);

        // Security check - prevent directory traversal
        if (subdomain.includes('..') || subdomain.includes('/')) {
            return res.status(400).json({ success: false, error: 'Invalid subdomain' });
        }

        await fs.rm(folderPath, { recursive: true, force: true });

        logger.info('Deployed tool deleted', { userId: req.user.id, subdomain });

        res.json({
            success: true,
            message: `Deleted deployment: ${subdomain}`
        });
    } catch (error) {
        logger.error('Error deleting deployed tool:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/maintenance/scan-dead-links
 * Scan directory for dead links and remove them
 */
router.post('/scan-dead-links', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        logger.info('Starting dead link scan', { userId: req.user.id });

        // Get all directory entries
        const entries = await query('SELECT id, url, title, source_type, source_id FROM public_directory');

        const results = {
            total: entries.rows.length,
            checked: 0,
            alive: 0,
            dead: [],
            removed: 0
        };

        for (const entry of entries.rows) {
            results.checked++;

            // Extract subdomain from URL
            const urlMatch = entry.url.match(/https?:\/\/([^.]+)\.tool\.prompt-machine\.com/);
            if (!urlMatch) {
                // Non-subdomain URL, skip
                results.alive++;
                continue;
            }

            const subdomain = urlMatch[1];
            const folderPath = path.join(DEPLOYED_TOOLS_DIR, subdomain);

            try {
                await fs.access(folderPath);
                results.alive++;
            } catch {
                // Folder doesn't exist - dead link
                results.dead.push({
                    id: entry.id,
                    url: entry.url,
                    title: entry.title,
                    subdomain
                });

                // Remove from directory if autoRemove is enabled
                if (req.body.autoRemove) {
                    await query('DELETE FROM public_directory WHERE id = $1', [entry.id]);
                    results.removed++;
                    logger.info(`Removed dead link: ${entry.url}`);
                }
            }
        }

        logger.info('Dead link scan completed', {
            userId: req.user.id,
            total: results.total,
            dead: results.dead.length,
            removed: results.removed
        });

        res.json({
            success: true,
            message: `Scanned ${results.total} entries. Found ${results.dead.length} dead links.`,
            results
        });
    } catch (error) {
        logger.error('Error scanning dead links:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * GET /api/maintenance/directory-entries
 * List all directory entries with status
 */
router.get('/directory-entries', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        const entries = await query(`
            SELECT id, url, title, category, subcategory, source_type, source_id, created_at
            FROM public_directory
            ORDER BY created_at DESC
        `);

        // Check each entry's status
        const entriesWithStatus = await Promise.all(entries.rows.map(async (entry) => {
            const urlMatch = entry.url.match(/https?:\/\/([^.]+)\.tool\.prompt-machine\.com/);
            let status = 'unknown';

            if (urlMatch) {
                const subdomain = urlMatch[1];
                const folderPath = path.join(DEPLOYED_TOOLS_DIR, subdomain);
                try {
                    await fs.access(folderPath);
                    status = 'alive';
                } catch {
                    status = 'dead';
                }
            } else {
                status = 'external';
            }

            return { ...entry, status };
        }));

        res.json({
            success: true,
            count: entriesWithStatus.length,
            entries: entriesWithStatus
        });
    } catch (error) {
        logger.error('Error listing directory entries:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * DELETE /api/maintenance/directory-entries/:id
 * Delete a specific directory entry
 */
router.delete('/directory-entries/:id', authenticate, requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;

        const result = await query('DELETE FROM public_directory WHERE id = $1 RETURNING url', [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Entry not found' });
        }

        logger.info('Directory entry deleted', { userId: req.user.id, id, url: result.rows[0].url });

        res.json({
            success: true,
            message: 'Directory entry deleted'
        });
    } catch (error) {
        logger.error('Error deleting directory entry:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * Helper function to run a Node.js script and capture output
 */
function runScript(scriptPath) {
    return new Promise((resolve, reject) => {
        const child = spawn('node', [scriptPath], {
            cwd: '/opt/prompt-machine',
            env: { ...process.env }
        });

        let output = '';
        let errorOutput = '';

        child.stdout.on('data', (data) => {
            output += data.toString();
        });

        child.stderr.on('data', (data) => {
            errorOutput += data.toString();
        });

        child.on('close', (code) => {
            if (code === 0) {
                resolve(output);
            } else {
                reject(new Error(errorOutput || `Script exited with code ${code}`));
            }
        });

        child.on('error', (err) => {
            reject(err);
        });

        // Timeout after 5 minutes
        setTimeout(() => {
            child.kill();
            reject(new Error('Script execution timed out'));
        }, 300000);
    });
}

module.exports = router;
