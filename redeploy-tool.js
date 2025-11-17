const { deployTool } = require('./api/src/services/deploymentService');
const { query } = require('./api/src/config/database');
const { logger } = require('./api/src/utils/logger');

async function redeployTool(subdomain) {
    try {
        logger.info(`Starting re-deployment for ${subdomain}`);

        // Get project and deployment details
        const result = await query(`
            SELECT p.*, d.id as deployment_id, d.subdomain
            FROM projects p
            JOIN deployments d ON d.project_id = p.id
            WHERE d.subdomain = $1
            AND d.status = 'active'
        `, [subdomain]);

        if (result.rows.length === 0) {
            throw new Error(`Active deployment not found for subdomain: ${subdomain}`);
        }

        const row = result.rows[0];
        const project = {
            id: row.id,
            name: row.name,
            slug: row.slug,
            description: row.description,
            category: row.category,
            enable_public_gallery: row.enable_public_gallery,
            settings: row.settings,
            version: row.version
        };

        logger.info(`Re-deploying: ${project.name}`);
        logger.info(`Gallery enabled: ${project.enable_public_gallery}`);

        // Re-deploy the tool
        const deploymentResult = await deployTool(row.deployment_id, project, row.subdomain);

        logger.info(`Deployment successful: ${deploymentResult.url}`);
        console.log('SUCCESS:', deploymentResult.url);

        process.exit(0);
    } catch (error) {
        logger.error('Deployment error:', error);
        console.error('ERROR:', error.message);
        process.exit(1);
    }
}

// Get subdomain from command line
const subdomain = process.argv[2];
if (!subdomain) {
    console.error('Usage: node redeploy-tool.js <subdomain>');
    process.exit(1);
}

redeployTool(subdomain);
