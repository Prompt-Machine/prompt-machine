// Deploy Lifetime Meter App
const path = require('path');

// Set up environment
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const { query } = require('./src/config/database');
const deploymentService = require('./src/services/deploymentService');
const gamificationService = require('./src/services/gamificationService');
const { logger } = require('./src/utils/logger');

const PROJECT_ID = '06908290-884c-4838-8201-ad47dcf04bba';

async function deployApp() {
    try {
        console.log('🚀 Starting Lifetime Meter deployment...\n');

        // Get project details
        const projectResult = await query(
            `SELECT ip.*, u.id as user_id
             FROM instavibe_projects ip
             JOIN users u ON ip.user_id = u.id
             WHERE ip.id = $1`,
            [PROJECT_ID]
        );

        if (projectResult.rows.length === 0) {
            throw new Error('Project not found');
        }

        const project = projectResult.rows[0];
        console.log('✓ Project found:', project.name);
        console.log('✓ Status:', project.status);
        console.log('✓ Slug:', project.slug);

        // Check if code is generated
        if (!project.generated_code) {
            throw new Error('No code generated yet. Run generation first.');
        }

        console.log('✓ Generated code found\n');

        // Parse generated code
        const code = typeof project.generated_code === 'string'
            ? JSON.parse(project.generated_code)
            : project.generated_code;

        console.log('📦 Parsed code:');
        console.log('  - HTML:', code.html ? 'Yes' : 'No');
        console.log('  - CSS:', code.css ? 'Yes' : 'No');
        console.log('  - JavaScript:', code.js ? 'Yes' : 'No');
        console.log('');

        // Deploy the app
        console.log('🚀 Deploying to subdomain:', project.slug);

        const deploymentResult = await deploymentService.deployInstaVibeApp({
            projectId: PROJECT_ID,
            userId: project.user_id,
            subdomain: project.slug,
            code: {
                html: code.html,
                css: code.css,
                js: code.js
            },
            seoMeta: project.seo_meta || {},
            qaPairs: project.qa_pairs || [],
            advertisingEnabled: project.advertising_enabled || false,
            advertisingConfig: project.advertising_config || {}
        });

        if (!deploymentResult.success) {
            throw new Error('Deployment failed: ' + deploymentResult.message);
        }

        console.log('✓ Deployment successful!\n');
        console.log('📍 Deployment URL:', deploymentResult.url);
        console.log('📁 Files deployed:');
        console.log('   - index.html');
        console.log('   - manifest.json');
        console.log('   - service-worker.js');
        console.log('   - robots.txt');
        console.log('   - sitemap.xml');

        // Mark project as deployed
        await query(`
            UPDATE instavibe_projects
            SET
                is_deployed = true,
                deployment_url = $1,
                updated_at = NOW()
            WHERE id = $2
        `, [deploymentResult.url, PROJECT_ID]);

        console.log('\n✓ Project marked as deployed');

        // Award achievement for first deployment
        try {
            await gamificationService.checkAndAwardAchievement(
                project.user_id,
                'FIRST_APP'
            );
            console.log('✓ Achievement awarded: First Creation');
        } catch (achError) {
            console.log('⚠ Achievement already awarded or error:', achError.message);
        }

        console.log('\n✅ Deployment complete!');
        console.log('\n🌐 Your app is live at:', deploymentResult.url);
        console.log('\nNext steps:');
        console.log('1. Visit the URL to test the app');
        console.log('2. Verify all features work:');
        console.log('   ✓ Age calculator functionality');
        console.log('   ✓ Real-time counter updates');
        console.log('   ✓ Famous birthdays display');
        console.log('   ✓ Google AdSense ads visible');
        console.log('   ✓ Social sharing buttons work');
        console.log('   ✓ Email capture popup appears');
        console.log('   ✓ Core Web Vitals tracking');
        console.log('3. Share and promote!');

    } catch (error) {
        logger.error('Deployment failed:', error);
        console.error('\n❌ Error:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

deployApp();
