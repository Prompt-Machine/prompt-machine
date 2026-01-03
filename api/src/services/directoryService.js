// Directory Service - AI-powered SEO index for all deployed content
const pool = require('../config/database');
const Anthropic = require('@anthropic-ai/sdk');

const anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY
});

// Predefined categories for the directory
const CATEGORIES = [
    'Business & Finance',
    'Health & Wellness',
    'Technology & Software',
    'Education & Learning',
    'Entertainment & Media',
    'Travel & Lifestyle',
    'Food & Cooking',
    'Home & Garden',
    'Sports & Fitness',
    'Shopping & Deals',
    'Legal & Government',
    'Automotive',
    'Real Estate',
    'Jobs & Careers',
    'Utilities & Tools'
];

/**
 * Use AI to categorize content and generate SEO-friendly description
 */
async function categorizeContent(title, description, contentHtml = '') {
    try {
        const prompt = `Analyze this content and categorize it.

Title: ${title}
Description: ${description || 'No description provided'}
Content Preview: ${contentHtml ? contentHtml.substring(0, 1000).replace(/<[^>]*>/g, ' ').substring(0, 500) : 'No content'}

Available categories:
${CATEGORIES.map((c, i) => `${i + 1}. ${c}`).join('\n')}

Respond with ONLY a JSON object (no markdown, no explanation):
{
    "category": "exact category name from the list above",
    "subcategory": "more specific subcategory (2-3 words)",
    "seoDescription": "compelling 150-160 character meta description for SEO",
    "keywords": ["keyword1", "keyword2", "keyword3", "keyword4", "keyword5"]
}`;

        const response = await anthropic.messages.create({
            model: 'claude-sonnet-4-20250514',
            max_tokens: 500,
            messages: [{ role: 'user', content: prompt }]
        });

        const responseText = response.content[0].text.trim();

        // Parse JSON response
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);

            // Validate category is in our list
            if (!CATEGORIES.includes(parsed.category)) {
                parsed.category = 'Utilities & Tools'; // Default fallback
            }

            return parsed;
        }

        // Fallback if parsing fails
        return {
            category: 'Utilities & Tools',
            subcategory: 'General',
            seoDescription: description ? description.substring(0, 160) : title,
            keywords: [title.toLowerCase().split(' ')[0]]
        };
    } catch (error) {
        console.error('AI categorization error:', error);
        return {
            category: 'Utilities & Tools',
            subcategory: 'General',
            seoDescription: description ? description.substring(0, 160) : title,
            keywords: []
        };
    }
}

/**
 * Add or update an item in the public directory
 * @param {Object} params - Directory entry parameters
 * @param {string} params.url - The URL of the deployed tool/content
 * @param {string} params.title - Title of the tool/content
 * @param {string} params.description - Description
 * @param {string} params.contentHtml - HTML content for AI categorization
 * @param {string} params.sourceType - 'tool' or 'content'
 * @param {string} params.sourceId - ID of the source record
 * @param {string} params.featuredImage - Featured image URL
 * @param {string} params.module - Module identifier: 'pe2', 'pe25', 'instavibe', 'monetizer'
 */
async function addToDirectory({ url, title, description, contentHtml, sourceType, sourceId, featuredImage, module }) {
    try {
        console.log(`[Directory] Adding to directory: ${title} (${url}) [module: ${module}]`);

        // Get AI categorization
        const categorization = await categorizeContent(title, description, contentHtml);

        console.log(`[Directory] Categorized as: ${categorization.category} > ${categorization.subcategory}`);

        // Upsert into directory
        const result = await pool.query(`
            INSERT INTO public_directory (
                url, title, description, category, subcategory,
                source_type, source_id, featured_image, keywords, module
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            ON CONFLICT (url) DO UPDATE SET
                title = EXCLUDED.title,
                description = EXCLUDED.description,
                category = EXCLUDED.category,
                subcategory = EXCLUDED.subcategory,
                featured_image = EXCLUDED.featured_image,
                keywords = EXCLUDED.keywords,
                module = EXCLUDED.module,
                updated_at = NOW()
            RETURNING *
        `, [
            url,
            title,
            categorization.seoDescription || description,
            categorization.category,
            categorization.subcategory,
            sourceType,
            sourceId,
            featuredImage,
            categorization.keywords,
            module
        ]);

        console.log(`[Directory] Successfully added: ${result.rows[0].id}`);
        return result.rows[0];
    } catch (error) {
        console.error('[Directory] Error adding to directory:', error);
        throw error;
    }
}

/**
 * Remove an item from the directory
 */
async function removeFromDirectory(sourceType, sourceId) {
    try {
        const result = await pool.query(
            'DELETE FROM public_directory WHERE source_type = $1 AND source_id = $2 RETURNING *',
            [sourceType, sourceId]
        );
        return result.rows[0];
    } catch (error) {
        console.error('[Directory] Error removing from directory:', error);
        throw error;
    }
}

/**
 * Get all directory items grouped by category
 * @param {string|null} module - Optional module filter: 'pe2', 'pe25', 'instavibe', 'monetizer'
 */
async function getDirectory(module = null) {
    try {
        let query = 'SELECT * FROM public_directory';
        const params = [];

        if (module) {
            query += ' WHERE module = $1';
            params.push(module);
        }
        query += ' ORDER BY category, subcategory, title';

        const result = await pool.query(query, params);

        // Group by category
        const grouped = {};
        for (const item of result.rows) {
            if (!grouped[item.category]) {
                grouped[item.category] = [];
            }
            grouped[item.category].push(item);
        }

        return grouped;
    } catch (error) {
        console.error('[Directory] Error getting directory:', error);
        throw error;
    }
}

/**
 * Get directory stats
 * @param {string|null} module - Optional module filter: 'pe2', 'pe25', 'instavibe', 'monetizer'
 */
async function getStats(module = null) {
    try {
        let whereClause = '';
        const params = [];

        if (module) {
            whereClause = 'WHERE module = $1';
            params.push(module);
        }

        const result = await pool.query(`
            SELECT
                category,
                COUNT(*) as count
            FROM public_directory
            ${whereClause}
            GROUP BY category
            ORDER BY count DESC
        `, params);

        const total = await pool.query(
            `SELECT COUNT(*) FROM public_directory ${whereClause}`,
            params
        );

        return {
            total: parseInt(total.rows[0].count),
            byCategory: result.rows,
            module: module
        };
    } catch (error) {
        console.error('[Directory] Error getting stats:', error);
        throw error;
    }
}

/**
 * Search the directory
 * @param {string} query - Search query
 * @param {string|null} module - Optional module filter: 'pe2', 'pe25', 'instavibe', 'monetizer'
 */
async function search(query, module = null) {
    try {
        let sql = `
            SELECT * FROM public_directory
            WHERE (
                title ILIKE $1 OR
                description ILIKE $1 OR
                category ILIKE $1 OR
                subcategory ILIKE $1 OR
                $2 = ANY(keywords)
            )
        `;
        const params = [`%${query}%`, query.toLowerCase()];

        if (module) {
            sql += ' AND module = $3';
            params.push(module);
        }

        sql += `
            ORDER BY
                CASE WHEN title ILIKE $1 THEN 0 ELSE 1 END,
                title
            LIMIT 50
        `;

        const result = await pool.query(sql, params);
        return result.rows;
    } catch (error) {
        console.error('[Directory] Error searching:', error);
        throw error;
    }
}

module.exports = {
    CATEGORIES,
    addToDirectory,
    removeFromDirectory,
    getDirectory,
    getStats,
    search,
    categorizeContent
};
