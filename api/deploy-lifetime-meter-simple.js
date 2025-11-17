// Simple Deployment for Lifetime Meter
const path = require('path');
const fs = require('fs').promises;

// Set up environment
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const { query } = require('./src/config/database');

const PROJECT_ID = '06908290-884c-4838-8201-ad47dcf04bba';
const DEPLOYMENT_DIR = '/opt/prompt-machine/deployed-tools/lifetime-meter';

async function deployApp() {
    try {
        console.log('🚀 Starting Lifetime Meter deployment...\n');

        // Get project with code
        const projectResult = await query(
            'SELECT * FROM instavibe_projects WHERE id = $1',
            [PROJECT_ID]
        );

        if (projectResult.rows.length === 0) {
            throw new Error('Project not found');
        }

        const project = projectResult.rows[0];
        console.log('✓ Project found:', project.name);
        console.log('✓ Status:', project.status);

        // Parse generated code
        const code = project.generated_code;
        if (!code || !code.html) {
            throw new Error('No HTML code generated');
        }

        console.log('✓ Code retrieved from database\n');

        // Create deployment directory
        await fs.mkdir(DEPLOYMENT_DIR, { recursive: true });
        console.log('✓ Created directory:', DEPLOYMENT_DIR);

        // Write index.html
        await fs.writeFile(
            path.join(DEPLOYMENT_DIR, 'index.html'),
            code.html,
            'utf8'
        );
        console.log('✓ Wrote index.html');

        // Create basic manifest.json
        const manifest = {
            name: project.name || 'Lifetime Meter',
            short_name: 'Lifetime',
            description: project.seo_description || 'Calculate your lifetime statistics',
            start_url: '/',
            display: 'standalone',
            background_color: '#ffffff',
            theme_color: '#9333ea',
            icons: [
                {
                    src: '/images/icon-192.png',
                    sizes: '192x192',
                    type: 'image/png'
                }
            ]
        };
        await fs.writeFile(
            path.join(DEPLOYMENT_DIR, 'manifest.json'),
            JSON.stringify(manifest, null, 2),
            'utf8'
        );
        console.log('✓ Wrote manifest.json');

        // Create robots.txt
        const robots = `User-agent: *
Allow: /
Sitemap: https://lifetime-meter.prompt-machine.com/sitemap.xml
Crawl-delay: 1`;
        await fs.writeFile(
            path.join(DEPLOYMENT_DIR, 'robots.txt'),
            robots,
            'utf8'
        );
        console.log('✓ Wrote robots.txt');

        // Create sitemap.xml
        const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    <url>
        <loc>https://lifetime-meter.prompt-machine.com/</loc>
        <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
        <changefreq>monthly</changefreq>
        <priority>1.0</priority>
    </url>
</urlset>`;
        await fs.writeFile(
            path.join(DEPLOYMENT_DIR, 'sitemap.xml'),
            sitemap,
            'utf8'
        );
        console.log('✓ Wrote sitemap.xml');

        // Update project in database
        await query(
            `UPDATE instavibe_projects
             SET is_deployed = true,
                 deployment_url = $1,
                 updated_at = NOW()
             WHERE id = $2`,
            ['https://lifetime-meter.prompt-machine.com', PROJECT_ID]
        );
        console.log('✓ Updated database\n');

        console.log('🎉 Deployment successful!');
        console.log('\n📍 App URL: https://lifetime-meter.prompt-machine.com');
        console.log('📁 Files deployed:', DEPLOYMENT_DIR);
        console.log('\nFiles created:');
        console.log('  - index.html');
        console.log('  - manifest.json');
        console.log('  - robots.txt');
        console.log('  - sitemap.xml');

    } catch (error) {
        console.error('\n❌ Deployment failed:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

deployApp();
