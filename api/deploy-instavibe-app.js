// Deploy InstaVibe App Directly
const fs = require('fs').promises;
const path = require('path');
const { query } = require('./src/config/database');
const { logger } = require('./src/utils/logger');

const PROJECT_ID = '06908290-884c-4838-8201-ad47dcf04bba';
const DEPLOYMENTS_DIR = '/opt/prompt-machine/api/deployed-tools';

async function deployApp() {
    try {
        console.log('🚀 Starting InstaVibe app deployment...\n');

        // Get project from database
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
        console.log('✓ Slug:', project.slug);

        // Check if code exists
        if (!project.generated_code || !project.generated_code.html) {
            throw new Error('No generated code found');
        }

        console.log('✓ Generated code found\n');

        // Create deployment directory
        const deployDir = path.join(DEPLOYMENTS_DIR, project.slug);
        await fs.mkdir(deployDir, { recursive: true });
        console.log('✓ Created deployment directory:', deployDir);

        // Write index.html
        const htmlPath = path.join(deployDir, 'index.html');
        await fs.writeFile(htmlPath, project.generated_code.html, 'utf8');
        console.log('✓ Wrote index.html (' + project.generated_code.html.length + ' bytes)');

        // Generate and write manifest.json
        const manifest = {
            name: project.seo_title || project.name,
            short_name: project.name,
            description: project.seo_description || `A web application: ${project.name}`,
            start_url: '/',
            display: 'standalone',
            background_color: '#ffffff',
            theme_color: '#9333ea',
            icons: [
                {
                    src: '/public/images/icon-192.png',
                    sizes: '192x192',
                    type: 'image/png'
                },
                {
                    src: '/public/images/icon-512.png',
                    sizes: '512x512',
                    type: 'image/png'
                }
            ]
        };
        const manifestPath = path.join(deployDir, 'manifest.json');
        await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
        console.log('✓ Wrote manifest.json');

        // Generate and write service-worker.js
        const serviceWorker = `
// Service Worker for ${project.name}
const CACHE_NAME = '${project.slug}-v1';
const urlsToCache = [
    '/',
    '/index.html',
    '/manifest.json'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(urlsToCache))
    );
});

self.addEventListener('fetch', event => {
    event.respondWith(
        caches.match(event.request)
            .then(response => response || fetch(event.request))
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    if (cacheName !== CACHE_NAME) {
                        return caches.delete(cacheName);
                    }
                })
            );
        })
    );
});
`;
        const swPath = path.join(deployDir, 'service-worker.js');
        await fs.writeFile(swPath, serviceWorker, 'utf8');
        console.log('✓ Wrote service-worker.js');

        // Generate and write robots.txt
        const robots = `User-agent: *
Allow: /

Sitemap: https://${project.slug}.prompt-machine.com/sitemap.xml
Crawl-delay: 1
`;
        const robotsPath = path.join(deployDir, 'robots.txt');
        await fs.writeFile(robotsPath, robots, 'utf8');
        console.log('✓ Wrote robots.txt');

        // Generate and write sitemap.xml
        const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    <url>
        <loc>https://${project.slug}.prompt-machine.com/</loc>
        <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
        <changefreq>weekly</changefreq>
        <priority>1.0</priority>
    </url>
</urlset>
`;
        const sitemapPath = path.join(deployDir, 'sitemap.xml');
        await fs.writeFile(sitemapPath, sitemap, 'utf8');
        console.log('✓ Wrote sitemap.xml\n');

        // Update project in database
        const deploymentUrl = `https://${project.slug}.prompt-machine.com`;
        await query(`
            UPDATE instavibe_projects
            SET
                is_deployed = true,
                deployment_url = $1,
                updated_at = NOW()
            WHERE id = $2
        `, [deploymentUrl, PROJECT_ID]);

        console.log('✅ Deployment complete!\n');
        console.log('📍 Deployment URL:', deploymentUrl);
        console.log('📁 Deployment directory:', deployDir);
        console.log('\n📝 Files created:');
        console.log('   ✓ index.html');
        console.log('   ✓ manifest.json');
        console.log('   ✓ service-worker.js');
        console.log('   ✓ robots.txt');
        console.log('   ✓ sitemap.xml');
        console.log('\n🌐 App is now live at:', deploymentUrl);
        console.log('\n⚠️  Note: Nginx is already configured for wildcard subdomains');
        console.log('   Your app should be accessible immediately!');

    } catch (error) {
        logger.error('Deployment failed:', error);
        console.error('\n❌ Error:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

deployApp();
