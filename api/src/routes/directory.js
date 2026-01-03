/**
 * Public Directory Routes
 * SEO-friendly index of all deployed tools and content
 * Supports filtering by module: pe2, pe25, instavibe, monetizer
 */

const express = require('express');
const router = express.Router();
const directoryService = require('../services/directoryService');
const { logger } = require('../utils/logger');

// Valid module identifiers
const VALID_MODULES = ['pe2', 'pe25', 'instavibe', 'monetizer'];

// Module display names for SEO
const MODULE_NAMES = {
    pe2: 'Prompt Engineer 2',
    pe25: 'Prompt Engineer 2.5',
    instavibe: 'InstaVibe',
    monetizer: 'AI Content Monetizer'
};

/**
 * Validate module parameter
 */
function validateModule(module) {
    if (module && !VALID_MODULES.includes(module)) {
        return false;
    }
    return true;
}

/**
 * GET /api/directory
 * Get all directory items grouped by category
 * Query params:
 *   - module: Filter by module (pe2, pe25, instavibe, monetizer)
 */
router.get('/', async (req, res) => {
    try {
        const { module } = req.query;

        if (!validateModule(module)) {
            return res.status(400).json({
                success: false,
                error: `Invalid module. Valid modules are: ${VALID_MODULES.join(', ')}`
            });
        }

        const directory = await directoryService.getDirectory(module || null);
        res.json({
            success: true,
            categories: directoryService.CATEGORIES,
            directory,
            module: module || null,
            moduleName: module ? MODULE_NAMES[module] : null
        });
    } catch (error) {
        logger.error('Error fetching directory:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch directory' });
    }
});

/**
 * GET /api/directory/stats
 * Get directory statistics
 * Query params:
 *   - module: Filter by module (pe2, pe25, instavibe, monetizer)
 */
router.get('/stats', async (req, res) => {
    try {
        const { module } = req.query;

        if (!validateModule(module)) {
            return res.status(400).json({
                success: false,
                error: `Invalid module. Valid modules are: ${VALID_MODULES.join(', ')}`
            });
        }

        const stats = await directoryService.getStats(module || null);
        res.json({
            success: true,
            stats,
            module: module || null,
            moduleName: module ? MODULE_NAMES[module] : null
        });
    } catch (error) {
        logger.error('Error fetching directory stats:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch stats' });
    }
});

/**
 * GET /api/directory/search
 * Search the directory
 * Query params:
 *   - q: Search query (required, min 2 chars)
 *   - module: Filter by module (pe2, pe25, instavibe, monetizer)
 */
router.get('/search', async (req, res) => {
    try {
        const { q, module } = req.query;

        if (!q || q.length < 2) {
            return res.status(400).json({ success: false, error: 'Query must be at least 2 characters' });
        }

        if (!validateModule(module)) {
            return res.status(400).json({
                success: false,
                error: `Invalid module. Valid modules are: ${VALID_MODULES.join(', ')}`
            });
        }

        const results = await directoryService.search(q, module || null);
        res.json({
            success: true,
            results,
            query: q,
            module: module || null
        });
    } catch (error) {
        logger.error('Error searching directory:', error);
        res.status(500).json({ success: false, error: 'Search failed' });
    }
});

/**
 * GET /api/directory/sitemap
 * Generate XML sitemap for directory items
 * Query params:
 *   - module: Filter by module (pe2, pe25, instavibe, monetizer)
 */
router.get('/sitemap', async (req, res) => {
    try {
        const { module } = req.query;

        if (!validateModule(module)) {
            return res.status(400).json({
                success: false,
                error: `Invalid module. Valid modules are: ${VALID_MODULES.join(', ')}`
            });
        }

        const directory = await directoryService.getDirectory(module || null);
        const today = new Date().toISOString().split('T')[0];

        // Determine base directory URL
        const directoryUrl = module
            ? `https://prompt-machine.com/directory/${module}/`
            : 'https://prompt-machine.com/directory/';

        let urls = [];
        for (const category of Object.keys(directory)) {
            for (const item of directory[category]) {
                urls.push(`
    <url>
        <loc>${item.url}</loc>
        <lastmod>${item.updated_at ? new Date(item.updated_at).toISOString().split('T')[0] : today}</lastmod>
        <changefreq>weekly</changefreq>
        <priority>0.8</priority>
    </url>`);
            }
        }

        const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    <url>
        <loc>${directoryUrl}</loc>
        <lastmod>${today}</lastmod>
        <changefreq>daily</changefreq>
        <priority>1.0</priority>
    </url>${urls.join('')}
</urlset>`;

        res.set('Content-Type', 'application/xml');
        res.send(sitemap);
    } catch (error) {
        logger.error('Error generating sitemap:', error);
        res.status(500).send('Error generating sitemap');
    }
});

/**
 * GET /api/directory/modules
 * Get list of available modules and their stats
 */
router.get('/modules', async (req, res) => {
    try {
        const modules = [];

        for (const moduleId of VALID_MODULES) {
            const stats = await directoryService.getStats(moduleId);
            modules.push({
                id: moduleId,
                name: MODULE_NAMES[moduleId],
                count: stats.total,
                url: `/directory/${moduleId}/`
            });
        }

        res.json({
            success: true,
            modules
        });
    } catch (error) {
        logger.error('Error fetching module stats:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch modules' });
    }
});

module.exports = router;
