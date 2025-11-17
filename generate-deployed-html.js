// Generate deployed tool HTML files
const { deployTool } = require('./api/src/services/deploymentService');
const { query } = require('./api/src/config/database');

async function generateDeployedHTML() {
    try {
        console.log('🚀 Generating deployed tool HTML files...\n');

        // Get all demo deployments
        const deployments = await query(`
            SELECT
                d.id,
                d.subdomain,
                d.project_id,
                p.name,
                p.slug
            FROM deployments d
            JOIN projects p ON p.id = d.project_id
            WHERE d.subdomain LIKE '%-demo'
            AND d.status = 'active'
            ORDER BY d.subdomain
        `);

        if (deployments.rows.length === 0) {
            console.log('❌ No demo deployments found!');
            process.exit(1);
        }

        console.log(`Found ${deployments.rows.length} deployments to generate:\n`);

        for (let dep of deployments.rows) {
            console.log(`📝 Generating: ${dep.subdomain} (${dep.name})`);

            // Get full project details
            const projectResult = await query(`
                SELECT * FROM projects WHERE id = $1
            `, [dep.project_id]);

            if (projectResult.rows.length === 0) {
                console.log(`  ✗ Project not found for ${dep.subdomain}`);
                continue;
            }

            const project = projectResult.rows[0];

            try {
                await deployTool(dep.id, project, dep.subdomain);
                console.log(`  ✓ Generated successfully\n`);
            } catch (error) {
                console.log(`  ✗ Error: ${error.message}\n`);
            }
        }

        console.log('✅ Deployment generation complete!');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    }
}

generateDeployedHTML();
