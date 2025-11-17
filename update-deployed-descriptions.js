const fs = require('fs');
const path = require('path');
const { query } = require('./api/src/config/database');

async function updateDeployedDescriptions() {
    try {
        console.log('Fetching projects with public descriptions...\n');

        const result = await query(
            `SELECT p.id, p.name, p.description, p.metadata, d.subdomain
             FROM projects p
             JOIN deployments d ON p.id = d.project_id
             WHERE d.status = 'active' AND p.metadata IS NOT NULL
             ORDER BY p.name`
        );

        console.log(`Found ${result.rows.length} deployed tools\n`);

        let updated = 0;
        let skipped = 0;

        for (const project of result.rows) {
            try {
                const metadata = project.metadata || {};
                const publicDescription = metadata.publicDescription;

                if (!publicDescription || publicDescription === project.description) {
                    console.log(`⏭️  Skipping "${project.name}" - no custom public description`);
                    skipped++;
                    continue;
                }

                const deployedPath = `/opt/prompt-machine/api/deployed-tools/${project.subdomain}/index.html`;

                if (!fs.existsSync(deployedPath)) {
                    console.log(`❌ File not found: ${deployedPath}`);
                    skipped++;
                    continue;
                }

                console.log(`🔄 Updating "${project.name}"...`);
                console.log(`   Path: ${deployedPath}`);
                console.log(`   New description: ${publicDescription}`);

                let html = fs.readFileSync(deployedPath, 'utf8');

                // Update meta description tag
                html = html.replace(
                    /<meta name="description" content="[^"]*">/,
                    `<meta name="description" content="${publicDescription.replace(/"/g, '&quot;')}">`
                );

                // Update header description paragraph
                const headerRegex = new RegExp('(<p class="text-lg text-gray-600">)[^<]*(</p>)', 'g');
                html = html.replace(
                    headerRegex,
                    `$1${publicDescription}$2`
                );

                fs.writeFileSync(deployedPath, html, 'utf8');

                console.log(`   ✅ Updated successfully\n`);
                updated++;

            } catch (error) {
                console.error(`❌ Error updating "${project.name}":`, error.message);
            }
        }

        console.log('\n========================================');
        console.log('Summary:');
        console.log(`✅ Updated: ${updated}`);
        console.log(`⏭️  Skipped: ${skipped}`);
        console.log(`📊 Total: ${result.rows.length}`);
        console.log('========================================');

        process.exit(0);

    } catch (error) {
        console.error('Fatal error:', error);
        process.exit(1);
    }
}

updateDeployedDescriptions();
