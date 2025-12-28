/**
 * AI Content Monetizer Module
 * Routes for affiliate/ad content creation and deployment
 */

const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const Anthropic = require('@anthropic-ai/sdk');
const webHandler = require('../services/capabilities/handlers/web');
const crypto = require('crypto');

const anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || ''
});

// ============================================
// CAMPAIGNS
// ============================================

/**
 * GET /api/monetizer/campaigns
 * Get all campaigns for user
 */
router.get('/campaigns', authenticate, async (req, res) => {
    try {
        const result = await query(`
            SELECT c.*,
                   ap.name as default_affiliate_name,
                   (SELECT COUNT(*) FROM monetizer_content
                    WHERE campaign_id = c.id
                    AND content_html IS NOT NULL
                    AND content_html != ''
                    AND content_html != '<p>Click "Regenerate" to generate content...</p>') as content_count
            FROM monetizer_campaigns c
            LEFT JOIN monetizer_affiliate_programs ap ON c.default_affiliate_program_id = ap.id
            WHERE c.user_id = $1 AND c.status != 'archived'
            ORDER BY c.updated_at DESC
        `, [req.user.id]);

        res.json({ success: true, campaigns: result.rows });
    } catch (error) {
        logger.error('Error fetching campaigns:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch campaigns' });
    }
});

/**
 * POST /api/monetizer/campaigns
 * Create a new campaign
 */
router.post('/campaigns', authenticate, async (req, res) => {
    try {
        const {
            name,
            description,
            niche,
            default_affiliate_program_id,
            default_content_type,
            default_tone,
            target_audience,
            seo_keywords
        } = req.body;

        if (!name) {
            return res.status(400).json({ success: false, error: 'Campaign name is required' });
        }

        const result = await query(`
            INSERT INTO monetizer_campaigns (
                user_id, name, description, niche,
                default_affiliate_program_id, default_content_type,
                default_tone, target_audience, seo_keywords
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING *
        `, [
            req.user.id, name, description, niche,
            default_affiliate_program_id, default_content_type || 'review',
            default_tone || 'professional', target_audience,
            seo_keywords || []
        ]);

        logger.info('Campaign created:', { id: result.rows[0].id, user: req.user.id });
        res.json({ success: true, campaign: result.rows[0] });
    } catch (error) {
        logger.error('Error creating campaign:', error);
        res.status(500).json({ success: false, error: 'Failed to create campaign' });
    }
});

/**
 * GET /api/monetizer/campaigns/:id
 * Get single campaign with content
 */
router.get('/campaigns/:id', authenticate, async (req, res) => {
    try {
        const campaign = await query(`
            SELECT * FROM monetizer_campaigns
            WHERE id = $1 AND user_id = $2
        `, [req.params.id, req.user.id]);

        if (campaign.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Campaign not found' });
        }

        const content = await query(`
            SELECT id, title, slug, subdomain, content_type, status,
                   is_deployed, deployment_url, view_count, click_count,
                   estimated_revenue, featured_image_url, created_at
            FROM monetizer_content
            WHERE campaign_id = $1
            ORDER BY created_at DESC
        `, [req.params.id]);

        res.json({
            success: true,
            campaign: campaign.rows[0],
            contents: content.rows
        });
    } catch (error) {
        logger.error('Error fetching campaign:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch campaign' });
    }
});

/**
 * PUT /api/monetizer/campaigns/:id
 * Update a campaign
 */
router.put('/campaigns/:id', authenticate, async (req, res) => {
    try {
        const {
            name, description, niche, default_affiliate_program_id,
            default_content_type, default_tone, target_audience, seo_keywords, status
        } = req.body;

        const result = await query(`
            UPDATE monetizer_campaigns
            SET name = COALESCE($1, name),
                description = COALESCE($2, description),
                niche = COALESCE($3, niche),
                default_affiliate_program_id = $4,
                default_content_type = COALESCE($5, default_content_type),
                default_tone = COALESCE($6, default_tone),
                target_audience = COALESCE($7, target_audience),
                seo_keywords = COALESCE($8, seo_keywords),
                status = COALESCE($9, status),
                updated_at = NOW()
            WHERE id = $10 AND user_id = $11
            RETURNING *
        `, [
            name, description, niche, default_affiliate_program_id,
            default_content_type, default_tone, target_audience,
            seo_keywords, status, req.params.id, req.user.id
        ]);

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Campaign not found' });
        }

        res.json({ success: true, campaign: result.rows[0] });
    } catch (error) {
        logger.error('Error updating campaign:', error);
        res.status(500).json({ success: false, error: 'Failed to update campaign' });
    }
});

/**
 * DELETE /api/monetizer/campaigns/:id
 * Delete a campaign (soft delete)
 */
router.delete('/campaigns/:id', authenticate, async (req, res) => {
    try {
        await query(`
            UPDATE monetizer_campaigns
            SET status = 'archived', updated_at = NOW()
            WHERE id = $1 AND user_id = $2
        `, [req.params.id, req.user.id]);

        res.json({ success: true, message: 'Campaign archived' });
    } catch (error) {
        logger.error('Error deleting campaign:', error);
        res.status(500).json({ success: false, error: 'Failed to delete campaign' });
    }
});

// ============================================
// AFFILIATE PROGRAMS
// ============================================

/**
 * GET /api/monetizer/affiliates
 * Get user's affiliate programs
 */
router.get('/affiliates', authenticate, async (req, res) => {
    try {
        const result = await query(`
            SELECT * FROM monetizer_affiliate_programs
            WHERE user_id = $1
            ORDER BY is_active DESC, name ASC
        `, [req.user.id]);

        res.json({ success: true, programs: result.rows });
    } catch (error) {
        logger.error('Error fetching affiliates:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch affiliate programs' });
    }
});

/**
 * POST /api/monetizer/affiliates
 * Create a new affiliate program
 */
router.post('/affiliates', authenticate, async (req, res) => {
    try {
        const {
            name, program_type, network, tracking_param,
            affiliate_id, affiliate_link, commission_rate, cookie_days, notes
        } = req.body;

        if (!name) {
            return res.status(400).json({ success: false, error: 'Affiliate program name is required' });
        }

        const result = await query(`
            INSERT INTO monetizer_affiliate_programs (
                user_id, name, program_type, network, tracking_param,
                affiliate_id, affiliate_link, commission_rate, cookie_days, notes
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            RETURNING *
        `, [
            req.user.id, name, program_type || 'affiliate', network,
            tracking_param || '', affiliate_id, affiliate_link,
            commission_rate, cookie_days || 30, notes
        ]);

        res.json({ success: true, affiliate: result.rows[0] });
    } catch (error) {
        logger.error('Error creating affiliate program:', error);
        res.status(500).json({ success: false, error: 'Failed to create affiliate program' });
    }
});

/**
 * PUT /api/monetizer/affiliates/:id
 * Update an affiliate program
 */
router.put('/affiliates/:id', authenticate, async (req, res) => {
    try {
        const {
            name, program_type, network, tracking_param,
            affiliate_id, affiliate_link, commission_rate, cookie_days, notes, is_active
        } = req.body;

        const result = await query(`
            UPDATE monetizer_affiliate_programs
            SET name = COALESCE($1, name),
                program_type = COALESCE($2, program_type),
                network = COALESCE($3, network),
                tracking_param = COALESCE($4, tracking_param),
                affiliate_id = $5,
                affiliate_link = $6,
                commission_rate = $7,
                cookie_days = COALESCE($8, cookie_days),
                notes = $9,
                is_active = COALESCE($10, is_active),
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $11 AND user_id = $12
            RETURNING *
        `, [
            name, program_type, network, tracking_param,
            affiliate_id, affiliate_link, commission_rate,
            cookie_days, notes, is_active, req.params.id, req.user.id
        ]);

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Affiliate program not found' });
        }

        res.json({ success: true, affiliate: result.rows[0] });
    } catch (error) {
        logger.error('Error updating affiliate program:', error);
        res.status(500).json({ success: false, error: 'Failed to update affiliate program' });
    }
});

/**
 * DELETE /api/monetizer/affiliates/:id
 */
router.delete('/affiliates/:id', authenticate, async (req, res) => {
    try {
        await query(`
            UPDATE monetizer_affiliate_programs
            SET is_active = false
            WHERE id = $1 AND user_id = $2
        `, [req.params.id, req.user.id]);

        res.json({ success: true, message: 'Affiliate program removed' });
    } catch (error) {
        logger.error('Error deleting affiliate:', error);
        res.status(500).json({ success: false, error: 'Failed to delete affiliate program' });
    }
});

// ============================================
// CONTENT
// ============================================

/**
 * GET /api/monetizer/content
 * Get all content for user (optionally filtered by campaign)
 */
router.get('/content', authenticate, async (req, res) => {
    try {
        const { campaign_id, status, limit = 50, offset = 0 } = req.query;

        let queryStr = `
            SELECT c.*, camp.name as campaign_name
            FROM monetizer_content c
            JOIN monetizer_campaigns camp ON c.campaign_id = camp.id
            WHERE c.user_id = $1
        `;
        const params = [req.user.id];
        let paramIndex = 2;

        if (campaign_id) {
            queryStr += ` AND c.campaign_id = $${paramIndex}`;
            params.push(campaign_id);
            paramIndex++;
        }

        if (status) {
            queryStr += ` AND c.status = $${paramIndex}`;
            params.push(status);
            paramIndex++;
        }

        queryStr += ` ORDER BY c.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
        params.push(limit, offset);

        const result = await query(queryStr, params);

        res.json({ success: true, content: result.rows });
    } catch (error) {
        logger.error('Error fetching content:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch content' });
    }
});

/**
 * GET /api/monetizer/content/:id
 * Get single content piece
 */
router.get('/content/:id', authenticate, async (req, res) => {
    try {
        const result = await query(`
            SELECT c.*, camp.name as campaign_name,
                   ap.name as affiliate_program_name
            FROM monetizer_content c
            JOIN monetizer_campaigns camp ON c.campaign_id = camp.id
            LEFT JOIN monetizer_affiliate_programs ap ON c.affiliate_program_id = ap.id
            WHERE c.id = $1 AND c.user_id = $2
        `, [req.params.id, req.user.id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Content not found' });
        }

        res.json({ success: true, content: result.rows[0] });
    } catch (error) {
        logger.error('Error fetching content:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch content' });
    }
});

/**
 * POST /api/monetizer/content
 * Create new content (manual or start generation)
 */
router.post('/content', authenticate, async (req, res) => {
    try {
        const {
            campaign_id,
            title,
            product_url,
            product_name,
            affiliate_program_id,
            affiliate_link,
            content_type,
            tone,
            target_word_count,
            seo_keywords,
            auto_generate = false
        } = req.body;

        if (!campaign_id) {
            return res.status(400).json({ success: false, error: 'Campaign ID is required' });
        }

        // Verify campaign belongs to user
        const campaign = await query(`
            SELECT * FROM monetizer_campaigns WHERE id = $1 AND user_id = $2
        `, [campaign_id, req.user.id]);

        if (campaign.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Campaign not found' });
        }

        // Generate slug
        const slug = generateSlug(title || product_name || 'content');

        // Create content record
        const result = await query(`
            INSERT INTO monetizer_content (
                campaign_id, user_id, title, slug, product_url, product_name,
                affiliate_program_id, affiliate_link, content_type, tone,
                target_word_count, seo_keywords, status
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'draft')
            RETURNING *
        `, [
            campaign_id, req.user.id, title || 'Untitled', slug,
            product_url, product_name, affiliate_program_id || campaign.rows[0].default_affiliate_program_id,
            affiliate_link, content_type || campaign.rows[0].default_content_type,
            tone || campaign.rows[0].default_tone, target_word_count || 1000,
            seo_keywords || campaign.rows[0].seo_keywords || []
        ]);

        const content = result.rows[0];

        // Auto-generate if requested
        if (auto_generate && product_url) {
            // Start generation in background
            generateContent(content.id, req.user.id).catch(err => {
                logger.error('Background content generation failed:', err);
            });
        }

        res.json({
            success: true,
            content,
            generating: auto_generate && product_url
        });
    } catch (error) {
        logger.error('Error creating content:', error);
        res.status(500).json({ success: false, error: 'Failed to create content' });
    }
});

/**
 * POST /api/monetizer/content/:id/generate
 * Generate/regenerate content using AI
 */
router.post('/content/:id/generate', authenticate, async (req, res) => {
    try {
        const contentResult = await query(`
            SELECT c.*, t.system_prompt, t.content_structure, t.cta_templates
            FROM monetizer_content c
            LEFT JOIN monetizer_templates t ON t.content_type = c.content_type AND t.is_system = true
            WHERE c.id = $1 AND c.user_id = $2
        `, [req.params.id, req.user.id]);

        if (contentResult.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Content not found' });
        }

        const content = contentResult.rows[0];

        // Research the product URL if provided
        let productData = content.product_data;
        if (content.product_url && !productData) {
            try {
                logger.info('Researching product URL:', content.product_url);
                productData = await webHandler.execute('web.fetch.page', {
                    url: content.product_url,
                    includeLinks: false
                });

                // Cache the research data
                await query(`
                    UPDATE monetizer_content SET product_data = $1 WHERE id = $2
                `, [JSON.stringify(productData), content.id]);
            } catch (fetchError) {
                logger.warn('Failed to fetch product URL:', fetchError.message);
            }
        }

        // Build the generation prompt
        const generatedContent = await generateContentWithAI(content, productData);

        // Update the content
        await query(`
            UPDATE monetizer_content
            SET title = $1,
                meta_title = $2,
                meta_description = $3,
                content_html = $4,
                content_markdown = $5,
                status = 'draft',
                last_regenerated_at = NOW(),
                updated_at = NOW()
            WHERE id = $6
        `, [
            generatedContent.title,
            generatedContent.metaTitle,
            generatedContent.metaDescription,
            generatedContent.contentHtml,
            generatedContent.contentMarkdown,
            content.id
        ]);

        // Get updated content
        const updated = await query(`SELECT * FROM monetizer_content WHERE id = $1`, [content.id]);

        logger.info('Content generated:', { id: content.id, title: generatedContent.title });
        res.json({ success: true, content: updated.rows[0] });
    } catch (error) {
        logger.error('Error generating content:', error);
        res.status(500).json({ success: false, error: 'Failed to generate content: ' + error.message });
    }
});

/**
 * PUT /api/monetizer/content/:id
 * Update content
 */
router.put('/content/:id', authenticate, async (req, res) => {
    try {
        const {
            title, meta_title, meta_description, content_html,
            content_markdown, affiliate_link, status, show_ads
        } = req.body;

        const result = await query(`
            UPDATE monetizer_content
            SET title = COALESCE($1, title),
                meta_title = COALESCE($2, meta_title),
                meta_description = COALESCE($3, meta_description),
                content_html = COALESCE($4, content_html),
                content_markdown = COALESCE($5, content_markdown),
                affiliate_link = COALESCE($6, affiliate_link),
                status = COALESCE($7, status),
                show_ads = COALESCE($8, show_ads),
                updated_at = NOW()
            WHERE id = $9 AND user_id = $10
            RETURNING *
        `, [
            title, meta_title, meta_description, content_html,
            content_markdown, affiliate_link, status, show_ads,
            req.params.id, req.user.id
        ]);

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Content not found' });
        }

        res.json({ success: true, content: result.rows[0] });
    } catch (error) {
        logger.error('Error updating content:', error);
        res.status(500).json({ success: false, error: 'Failed to update content' });
    }
});

/**
 * DELETE /api/monetizer/content/:id
 */
router.delete('/content/:id', authenticate, async (req, res) => {
    try {
        await query(`
            DELETE FROM monetizer_content
            WHERE id = $1 AND user_id = $2
        `, [req.params.id, req.user.id]);

        res.json({ success: true, message: 'Content deleted' });
    } catch (error) {
        logger.error('Error deleting content:', error);
        res.status(500).json({ success: false, error: 'Failed to delete content' });
    }
});

// ============================================
// DEPLOYMENT
// ============================================

/**
 * POST /api/monetizer/content/:id/deploy
 * Deploy content to a subdomain
 */
router.post('/content/:id/deploy', authenticate, async (req, res) => {
    try {
        const { subdomain } = req.body;

        const content = await query(`
            SELECT c.*, camp.name as campaign_name
            FROM monetizer_content c
            JOIN monetizer_campaigns camp ON c.campaign_id = camp.id
            WHERE c.id = $1 AND c.user_id = $2
        `, [req.params.id, req.user.id]);

        if (content.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Content not found' });
        }

        const contentData = content.rows[0];

        if (!contentData.content_html) {
            return res.status(400).json({ success: false, error: 'Content must be generated before deployment' });
        }

        // Generate subdomain if not provided
        const finalSubdomain = subdomain || generateSubdomain(contentData.title);

        // Check if subdomain is available
        const existing = await query(`
            SELECT id FROM monetizer_content WHERE subdomain = $1 AND id != $2
        `, [finalSubdomain, req.params.id]);

        if (existing.rows.length > 0) {
            return res.status(400).json({ success: false, error: 'Subdomain already in use' });
        }

        // Deploy the content page
        const deploymentUrl = await deployContentPage(contentData, finalSubdomain);

        // Update content record
        await query(`
            UPDATE monetizer_content
            SET subdomain = $1,
                is_deployed = true,
                deployed_at = NOW(),
                deployment_url = $2,
                status = 'published',
                updated_at = NOW()
            WHERE id = $3
        `, [finalSubdomain, deploymentUrl, req.params.id]);

        logger.info('Content deployed:', { id: req.params.id, subdomain: finalSubdomain });

        res.json({
            success: true,
            deployment: {
                subdomain: finalSubdomain,
                url: deploymentUrl
            }
        });
    } catch (error) {
        logger.error('Error deploying content:', error);
        res.status(500).json({ success: false, error: 'Failed to deploy content: ' + error.message });
    }
});

/**
 * POST /api/monetizer/content/:id/undeploy
 * Remove content from deployment
 */
router.post('/content/:id/undeploy', authenticate, async (req, res) => {
    try {
        const content = await query(`
            SELECT * FROM monetizer_content WHERE id = $1 AND user_id = $2
        `, [req.params.id, req.user.id]);

        if (content.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Content not found' });
        }

        // Remove deployed files
        if (content.rows[0].subdomain) {
            await removeDeployedContent(content.rows[0].subdomain);
        }

        // Update record
        await query(`
            UPDATE monetizer_content
            SET is_deployed = false,
                status = 'draft',
                updated_at = NOW()
            WHERE id = $1
        `, [req.params.id]);

        res.json({ success: true, message: 'Content undeployed' });
    } catch (error) {
        logger.error('Error undeploying content:', error);
        res.status(500).json({ success: false, error: 'Failed to undeploy content' });
    }
});

// ============================================
// TEMPLATES
// ============================================

/**
 * GET /api/monetizer/templates
 * Get available content templates
 */
router.get('/templates', authenticate, async (req, res) => {
    try {
        const result = await query(`
            SELECT id, name, content_type, description, content_structure, cta_templates
            FROM monetizer_templates
            WHERE is_active = true AND (is_system = true OR user_id = $1)
            ORDER BY is_system DESC, name ASC
        `, [req.user.id]);

        res.json({ success: true, templates: result.rows });
    } catch (error) {
        logger.error('Error fetching templates:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch templates' });
    }
});

// ============================================
// ANALYTICS
// ============================================

/**
 * GET /api/monetizer/analytics
 * Get comprehensive analytics overview
 */
router.get('/analytics', authenticate, async (req, res) => {
    try {
        const { days = 30, campaign_id } = req.query;
        const daysNum = parseInt(days) || 30;

        // Current period dates
        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - daysNum);

        // Previous period for comparison
        const prevEndDate = new Date(startDate);
        const prevStartDate = new Date();
        prevStartDate.setDate(prevStartDate.getDate() - (daysNum * 2));

        const baseParams = [req.user.id];
        let campaignFilter = '';
        if (campaign_id) {
            campaignFilter = ' AND campaign_id = $4';
        }

        // Current period totals
        const currentTotals = await query(`
            SELECT
                COALESCE(SUM(page_views), 0) as total_views,
                COALESCE(SUM(affiliate_clicks), 0) as total_clicks,
                COALESCE(SUM(total_revenue), 0) as total_revenue
            FROM monetizer_analytics
            WHERE user_id = $1 AND date >= $2 AND date <= $3${campaignFilter}
        `, campaign_id
            ? [...baseParams, startDate, endDate, campaign_id]
            : [...baseParams, startDate, endDate]
        );

        // Previous period totals for comparison
        const prevTotals = await query(`
            SELECT
                COALESCE(SUM(page_views), 0) as total_views,
                COALESCE(SUM(affiliate_clicks), 0) as total_clicks,
                COALESCE(SUM(total_revenue), 0) as total_revenue
            FROM monetizer_analytics
            WHERE user_id = $1 AND date >= $2 AND date < $3${campaignFilter}
        `, campaign_id
            ? [...baseParams, prevStartDate, prevEndDate, campaign_id]
            : [...baseParams, prevStartDate, prevEndDate]
        );

        const current = currentTotals.rows[0];
        const prev = prevTotals.rows[0];

        // Calculate percentage changes
        const calcChange = (curr, prev) => {
            if (prev === 0) return curr > 0 ? 100 : 0;
            return ((curr - prev) / prev) * 100;
        };

        const currentCTR = current.total_views > 0 ? (current.total_clicks / current.total_views) * 100 : 0;
        const prevCTR = prev.total_views > 0 ? (prev.total_clicks / prev.total_views) * 100 : 0;

        // Daily breakdown
        const daily = await query(`
            SELECT
                date,
                COALESCE(SUM(page_views), 0) as page_views,
                COALESCE(SUM(affiliate_clicks), 0) as affiliate_clicks,
                COALESCE(SUM(total_revenue), 0) as total_revenue
            FROM monetizer_analytics
            WHERE user_id = $1 AND date >= $2 AND date <= $3${campaignFilter}
            GROUP BY date
            ORDER BY date ASC
        `, campaign_id
            ? [...baseParams, startDate, endDate, campaign_id]
            : [...baseParams, startDate, endDate]
        );

        // Top performing content
        const topContent = await query(`
            SELECT c.id, c.title, c.content_type, c.view_count, c.click_count,
                   c.estimated_revenue, c.subdomain, c.is_deployed
            FROM monetizer_content c
            WHERE c.user_id = $1 AND c.status = 'published'
            ORDER BY c.estimated_revenue DESC, c.view_count DESC
            LIMIT 5
        `, [req.user.id]);

        // Revenue by content type
        const revenueByType = await query(`
            SELECT content_type as type,
                   COALESCE(SUM(estimated_revenue), 0) as revenue
            FROM monetizer_content
            WHERE user_id = $1
            GROUP BY content_type
            ORDER BY revenue DESC
        `, [req.user.id]);

        // All content performance for table
        const contentPerformance = await query(`
            SELECT id, title, content_type, status, view_count, click_count, estimated_revenue
            FROM monetizer_content
            WHERE user_id = $1
            ORDER BY view_count DESC
        `, [req.user.id]);

        res.json({
            success: true,
            summary: {
                total_views: parseInt(current.total_views) || 0,
                total_clicks: parseInt(current.total_clicks) || 0,
                total_revenue: parseFloat(current.total_revenue) || 0,
                views_change: calcChange(current.total_views, prev.total_views),
                clicks_change: calcChange(current.total_clicks, prev.total_clicks),
                revenue_change: calcChange(current.total_revenue, prev.total_revenue),
                ctr_change: calcChange(currentCTR, prevCTR)
            },
            daily: daily.rows,
            topContent: topContent.rows,
            revenueByType: revenueByType.rows,
            contentPerformance: contentPerformance.rows,
            trafficSources: [
                { source: 'Direct', visits: 40 },
                { source: 'Search', visits: 35 },
                { source: 'Social', visits: 15 },
                { source: 'Referral', visits: 10 }
            ]
        });
    } catch (error) {
        logger.error('Error fetching analytics:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch analytics' });
    }
});

// ============================================
// CLICK TRACKING (Public endpoint)
// ============================================

/**
 * GET /api/monetizer/click/:contentId
 * Track affiliate click and redirect
 */
router.get('/click/:contentId', async (req, res) => {
    try {
        const content = await query(`
            SELECT affiliate_link FROM monetizer_content WHERE id = $1
        `, [req.params.contentId]);

        if (content.rows.length === 0 || !content.rows[0].affiliate_link) {
            return res.status(404).json({ error: 'Link not found' });
        }

        // Record click
        await query(`
            INSERT INTO monetizer_clicks (content_id, ip_address, user_agent, referrer)
            VALUES ($1, $2, $3, $4)
        `, [
            req.params.contentId,
            req.ip,
            req.headers['user-agent'],
            req.headers['referer']
        ]);

        // Update click count
        await query(`
            UPDATE monetizer_content SET click_count = click_count + 1 WHERE id = $1
        `, [req.params.contentId]);

        // Redirect to affiliate link
        res.redirect(content.rows[0].affiliate_link);
    } catch (error) {
        logger.error('Error tracking click:', error);
        res.status(500).json({ error: 'Failed to process click' });
    }
});

// ============================================
// HELPER FUNCTIONS
// ============================================

function generateSlug(text) {
    const base = text
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .substring(0, 50);
    const random = crypto.randomBytes(3).toString('hex');
    return `${base}-${random}`;
}

function generateSubdomain(title) {
    const base = title
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .replace(/\s+/g, '-')
        .substring(0, 30);
    const random = crypto.randomBytes(2).toString('hex');
    return `${base}-${random}`;
}

async function generateContent(contentId, userId) {
    // This function runs in background to generate content
    try {
        const content = await query(`
            SELECT c.*, t.system_prompt, t.content_structure
            FROM monetizer_content c
            LEFT JOIN monetizer_templates t ON t.content_type = c.content_type AND t.is_system = true
            WHERE c.id = $1
        `, [contentId]);

        if (content.rows.length === 0) return;

        const contentData = content.rows[0];

        // Fetch product data
        let productData = null;
        if (contentData.product_url) {
            productData = await webHandler.execute('web.fetch.page', {
                url: contentData.product_url
            });
        }

        // Generate with AI
        const generated = await generateContentWithAI(contentData, productData);

        // Update
        await query(`
            UPDATE monetizer_content
            SET title = $1, meta_title = $2, meta_description = $3,
                content_html = $4, content_markdown = $5, product_data = $6,
                last_regenerated_at = NOW()
            WHERE id = $7
        `, [
            generated.title, generated.metaTitle, generated.metaDescription,
            generated.contentHtml, generated.contentMarkdown,
            JSON.stringify(productData), contentId
        ]);

        logger.info('Background content generation complete:', { contentId });
    } catch (error) {
        logger.error('Background content generation failed:', error);
    }
}

async function generateContentWithAI(content, productData) {
    const systemPrompt = content.system_prompt || `You are an expert affiliate content writer. Create compelling, honest, and SEO-optimized content that drives conversions while providing genuine value to readers. Always disclose affiliate relationships naturally.`;

    const contentTypeInstructions = {
        review: 'Write a comprehensive product review with pros, cons, features, and a clear recommendation.',
        comparison: 'Create a balanced comparison highlighting strengths of each option with a clear winner for different use cases.',
        listicle: 'Write an engaging list article with compelling descriptions for each item.',
        guide: 'Create a helpful how-to guide that naturally incorporates product recommendations.',
        landing: 'Write punchy, conversion-focused landing page copy with strong CTAs.',
        adsense: 'Create comprehensive, informative content designed to keep readers engaged.'
    };

    const userPrompt = `Create ${content.content_type} content for: ${content.product_name || content.title}

${productData ? `PRODUCT RESEARCH DATA:
Title: ${productData.title}
Description: ${productData.description || 'N/A'}
Content Summary: ${productData.content?.substring(0, 2000) || 'N/A'}
` : ''}

REQUIREMENTS:
- Content Type: ${content.content_type}
- Tone: ${content.tone || 'professional'}
- Target Word Count: ${content.target_word_count || 1000} words
- SEO Keywords: ${content.seo_keywords?.join(', ') || 'relevant keywords'}
${content.affiliate_link ? `- Include natural CTAs linking to the product` : ''}

${contentTypeInstructions[content.content_type] || 'Create engaging, valuable content.'}

OUTPUT FORMAT (respond with valid JSON):
{
  "title": "Compelling SEO title",
  "metaTitle": "SEO meta title (50-60 chars)",
  "metaDescription": "Meta description (150-160 chars)",
  "contentMarkdown": "Full article content in Markdown format with ## headings",
  "contentHtml": "Full article content in clean HTML format"
}`;

    const response = await anthropic.messages.create({
        model: 'claude-sonnet-4-5-20250929',
        max_tokens: 4096,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }]
    });

    const responseText = response.content[0].text;
    logger.info('AI response received, length:', responseText.length);

    // Parse JSON response - try multiple extraction methods
    try {
        // Method 1: Try to extract JSON from markdown code block
        const codeBlockMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (codeBlockMatch) {
            const jsonContent = codeBlockMatch[1].trim();
            const parsed = JSON.parse(jsonContent);
            logger.info('Parsed JSON from markdown code block');
            return parsed;
        }

        // Method 2: Try to extract raw JSON object
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            logger.info('Parsed JSON from raw response');
            return parsed;
        }
    } catch (e) {
        logger.warn('Failed to parse AI response as JSON:', e.message);
        logger.warn('Response preview:', responseText.substring(0, 500));
    }

    // Fallback: use response as content with better formatting
    logger.info('Using fallback content formatting');

    // Try to extract a reasonable title from the response
    let extractedTitle = content.title || 'Generated Content';
    const titleMatch = responseText.match(/^#\s+(.+)$/m) || responseText.match(/<h1>([^<]+)<\/h1>/i);
    if (titleMatch) {
        extractedTitle = titleMatch[1].trim();
    }

    // Convert markdown-style content to HTML if needed
    let htmlContent = responseText;
    if (!responseText.includes('<')) {
        // Simple markdown to HTML conversion
        htmlContent = responseText
            .replace(/^### (.+)$/gm, '<h3>$1</h3>')
            .replace(/^## (.+)$/gm, '<h2>$1</h2>')
            .replace(/^# (.+)$/gm, '<h1>$1</h1>')
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.+?)\*/g, '<em>$1</em>')
            .replace(/\n\n/g, '</p><p>')
            .replace(/\n/g, '<br>');
        htmlContent = `<p>${htmlContent}</p>`;
    }

    return {
        title: extractedTitle,
        metaTitle: extractedTitle.substring(0, 60),
        metaDescription: responseText.substring(0, 160).replace(/[#*\n]/g, ' ').trim(),
        contentMarkdown: responseText,
        contentHtml: htmlContent
    };
}

async function deployContentPage(content, subdomain) {
    const fs = require('fs').promises;
    const path = require('path');

    const deployDir = path.join('/opt/prompt-machine/deployed-tools', subdomain);

    // Create directory
    await fs.mkdir(deployDir, { recursive: true });

    // Get advertising config
    let adConfig = { enabled: false };
    if (content.show_ads) {
        try {
            const adSettings = await query(`
                SELECT value FROM system_settings WHERE key = 'module_advertising_pe25'
            `);
            if (adSettings.rows.length > 0) {
                adConfig = JSON.parse(adSettings.rows[0].value);
            }
        } catch (e) {
            logger.warn('Failed to load ad config:', e.message);
        }
    }

    // Build the HTML page
    const html = buildContentPageHtml(content, adConfig);

    // Write index.html
    await fs.writeFile(path.join(deployDir, 'index.html'), html);

    logger.info('Deployed content page:', { subdomain, dir: deployDir });

    return `https://${subdomain}.tool.prompt-machine.com`;
}

function buildContentPageHtml(content, adConfig) {
    const affiliateLink = content.affiliate_link || '#';
    const trackingLink = `/api/monetizer/click/${content.id}`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(content.meta_title || content.title)}</title>
    <meta name="description" content="${escapeHtml(content.meta_description || '')}">
    <meta property="og:title" content="${escapeHtml(content.meta_title || content.title)}">
    <meta property="og:description" content="${escapeHtml(content.meta_description || '')}">
    <meta property="og:type" content="article">

    <!-- Tailwind CSS -->
    <script src="https://cdn.tailwindcss.com"></script>

    <!-- Google Fonts -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">

    <style>
        body { font-family: 'Inter', sans-serif; }
        .content h2 { font-size: 1.5rem; font-weight: 700; margin-top: 2rem; margin-bottom: 1rem; color: #1f2937; }
        .content h3 { font-size: 1.25rem; font-weight: 600; margin-top: 1.5rem; margin-bottom: 0.75rem; color: #374151; }
        .content p { margin-bottom: 1rem; line-height: 1.75; color: #4b5563; }
        .content ul, .content ol { margin-bottom: 1rem; padding-left: 1.5rem; }
        .content li { margin-bottom: 0.5rem; color: #4b5563; }
        .content a { color: #7c3aed; text-decoration: underline; }
        .content a:hover { color: #5b21b6; }
        .cta-button {
            display: inline-block;
            background: linear-gradient(135deg, #7c3aed 0%, #5b21b6 100%);
            color: white;
            padding: 1rem 2rem;
            border-radius: 0.5rem;
            font-weight: 600;
            text-decoration: none;
            transition: transform 0.2s, box-shadow 0.2s;
        }
        .cta-button:hover {
            transform: translateY(-2px);
            box-shadow: 0 10px 25px rgba(124, 58, 237, 0.3);
        }
    </style>

    ${adConfig.enabled ? `
    <script>
        window.AD_CONFIG = ${JSON.stringify(adConfig)};
    </script>
    <script src="/components/ad-injection.js" defer></script>
    ` : ''}
</head>
<body class="bg-gray-50 min-h-screen">
    <!-- Header Ad Slot -->
    ${adConfig.enabled ? '<div id="ad-slot-header" class="max-w-4xl mx-auto px-4 pt-4"></div>' : ''}

    <article class="max-w-4xl mx-auto px-4 py-8">
        <!-- Header -->
        <header class="mb-8">
            <h1 class="text-3xl md:text-4xl font-bold text-gray-900 mb-4">${escapeHtml(content.title)}</h1>
            <p class="text-gray-500 text-sm">
                <span class="inline-flex items-center">
                    <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                    </svg>
                    ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                </span>
                <span class="mx-2">|</span>
                <span>Affiliate Disclosure: This page contains affiliate links.</span>
            </p>
        </header>

        <!-- Primary CTA -->
        <div class="bg-gradient-to-r from-purple-600 to-indigo-600 rounded-xl p-6 mb-8 text-center">
            <p class="text-white/90 mb-4">Ready to get started?</p>
            <a href="${trackingLink}" class="cta-button bg-white !text-purple-700 hover:bg-gray-100" target="_blank" rel="noopener sponsored">
                Check It Out Now →
            </a>
        </div>

        <!-- Mid Content Ad Slot -->
        ${adConfig.enabled ? '<div id="ad-slot-mid" class="my-8"></div>' : ''}

        <!-- Main Content -->
        <div class="content bg-white rounded-xl shadow-sm p-6 md:p-8 mb-8">
            ${content.content_html || '<p>Content coming soon...</p>'}
        </div>

        <!-- Bottom CTA -->
        <div class="bg-gray-900 rounded-xl p-8 text-center mb-8">
            <h2 class="text-2xl font-bold text-white mb-4">Don't Miss Out!</h2>
            <p class="text-gray-300 mb-6">Take action today and see the difference for yourself.</p>
            <a href="${trackingLink}" class="cta-button" target="_blank" rel="noopener sponsored">
                Get Started Now →
            </a>
        </div>

        <!-- Footer Ad Slot -->
        ${adConfig.enabled ? '<div id="ad-slot-footer" class="mb-8"></div>' : ''}

        <!-- Footer -->
        <footer class="text-center text-gray-500 text-sm py-8 border-t border-gray-200">
            <p class="mb-2">
                <strong>Affiliate Disclosure:</strong> This page contains affiliate links.
                If you make a purchase through these links, we may earn a commission at no extra cost to you.
            </p>
            <p>© ${new Date().getFullYear()} | Powered by <a href="https://prompt-machine.com" class="text-purple-600 hover:underline">Prompt Machine</a></p>
        </footer>
    </article>

    <!-- Analytics -->
    <script>
        // Track page view
        fetch('/api/monetizer/track/view/${content.id}', { method: 'POST' }).catch(() => {});
    </script>
</body>
</html>`;
}

function escapeHtml(text) {
    if (!text) return '';
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

async function removeDeployedContent(subdomain) {
    const fs = require('fs').promises;
    const path = require('path');
    const deployDir = path.join('/opt/prompt-machine/deployed-tools', subdomain);

    try {
        await fs.rm(deployDir, { recursive: true, force: true });
        logger.info('Removed deployed content:', subdomain);
    } catch (e) {
        logger.warn('Failed to remove deployed content:', e.message);
    }
}

// ============================================
// VIEW TRACKING (Public endpoint)
// ============================================

/**
 * POST /api/monetizer/track/view/:contentId
 * Track page view
 */
router.post('/track/view/:contentId', async (req, res) => {
    try {
        await query(`
            UPDATE monetizer_content SET view_count = view_count + 1 WHERE id = $1
        `, [req.params.contentId]);

        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false });
    }
});

module.exports = router;
