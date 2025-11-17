const { query } = require('./api/src/config/database');
const deploymentService = require('./api/src/services/deploymentService');
const { logger } = require('./api/src/utils/logger');

async function redeployAll() {
    try {
        console.log('Fetching all active deployments...\n');

        const result = await query(
            `SELECT d.id, d.project_id, d.subdomain, d.custom_domain, d.status,
                    p.name, p.description, p.metadata
             FROM deployments d
             JOIN projects p ON d.project_id = p.id
             WHERE d.status = 'active'
             ORDER BY d.created_at DESC`
        );

        console.log(`Found ${result.rows.length} active deployments\n`);

        let success = 0;
        let failed = 0;

        for (const deployment of result.rows) {
            try {
                console.log(`\n🔄 Redeploying: ${deployment.name}`);
                console.log(`   Subdomain: ${deployment.subdomain}`);

                const publicDesc = deployment.metadata?.publicDescription || deployment.description;
                console.log(`   Description: ${publicDesc.substring(0, 100)}...`);

                // Get full project data
                const projectResult = await query(
                    'SELECT * FROM projects WHERE id = $1',
                    [deployment.project_id]
                );

                if (projectResult.rows.length === 0) {
                    console.log(`   ❌ Project not found`);
                    failed++;
                    continue;
                }

                const project = projectResult.rows[0];

                // Redeploy
                await deploymentService.deployTool(deployment.subdomain, project);

                console.log(`   ✅ Successfully redeployed`);
                success++;

                // Small delay
                await new Promise(resolve => setTimeout(resolve, 500));

            } catch (error) {
                console.error(`   ❌ Error: ${error.message}`);
                failed++;
            }
        }

        console.log('\n========================================');
        console.log('Redeployment Summary:');
        console.log(`✅ Success: ${success}`);
        console.log(`❌ Failed: ${failed}`);
        console.log(`📊 Total: ${result.rows.length}`);
        console.log('========================================');

        process.exit(0);

    } catch (error) {
        console.error('Fatal error:', error);
        process.exit(1);
    }
}

redeployAll();
