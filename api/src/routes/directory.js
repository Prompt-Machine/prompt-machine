/**
 * Public Directory Routes
 * SEO-friendly index of all deployed tools and content
 */

const express = require('express');
const router = express.Router();
const directoryService = require('../services/directoryService');
const { logger } = require('../utils/logger');

/**
 * GET /api/directory
 * Get all directory items grouped by category
 */
router.get('/', async (req, res) => {
    try {
        const directory = await directoryService.getDirectory();
        res.json({
            success: true,
            categories: directoryService.CATEGORIES,
            directory
        });
    } catch (error) {
        logger.error('Error fetching directory:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch directory' });
    }
});

/**
 * GET /api/directory/stats
 * Get directory statistics
 */
router.get('/stats', async (req, res) => {
    try {
        const stats = await directoryService.getStats();
        res.json({ success: true, stats });
    } catch (error) {
        logger.error('Error fetching directory stats:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch stats' });
    }
});

/**
 * GET /api/directory/search
 * Search the directory
 */
router.get('/search', async (req, res) => {
    try {
        const { q } = req.query;
        if (!q || q.length < 2) {
            return res.status(400).json({ success: false, error: 'Query must be at least 2 characters' });
        }

        const results = await directoryService.search(q);
        res.json({ success: true, results });
    } catch (error) {
        logger.error('Error searching directory:', error);
        res.status(500).json({ success: false, error: 'Search failed' });
    }
});

/**
 * GET /api/directory/sitemap
 * Generate XML sitemap for all directory items
 */
router.get('/sitemap', async (req, res) => {
    try {
        const directory = await directoryService.getDirectory();
        const today = new Date().toISOString().split('T')[0];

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
        <loc>https://prompt-machine.com/directory</loc>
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

module.exports = router;
