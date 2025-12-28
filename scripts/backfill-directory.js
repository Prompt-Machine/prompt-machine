#!/usr/bin/env node
/**
 * Backfill Directory Script
 * Adds existing deployed content to the public directory
 */

require('dotenv').config({ path: '/opt/prompt-machine/.env' });
const pool = require('../api/src/config/database');
const directoryService = require('../api/src/services/directoryService');

async function backfillDirectory() {
    console.log('Starting directory backfill...\n');

    let added = 0;
    let errors = 0;

    // 1. Backfill Monetizer Content
    console.log('=== Monetizer Content ===');
    try {
        const monetizerContent = await pool.query(`
            SELECT id, title, meta_description, deployment_url, content_html, featured_image_url
            FROM monetizer_content
            WHERE is_deployed = true AND deployment_url IS NOT NULL
        `);

        console.log(`Found ${monetizerContent.rows.length} deployed monetizer content items`);

        for (const content of monetizerContent.rows) {
            try {
                console.log(`  Adding: ${content.title.substring(0, 50)}...`);
                await directoryService.addToDirectory({
                    url: content.deployment_url,
                    title: content.title,
                    description: content.meta_description,
                    contentHtml: content.content_html,
                    sourceType: 'content',
                    sourceId: content.id,
                    featuredImage: content.featured_image_url
                });
                added++;
            } catch (err) {
                console.error(`    Error: ${err.message}`);
                errors++;
            }
        }
    } catch (err) {
        console.error('Error fetching monetizer content:', err.message);
    }

    // 2. Backfill PE 2.5 Deployments
    console.log('\n=== PE 2.5 Deployments ===');
    try {
        const pe25Deployments = await pool.query(`
            SELECT d.id, d.subdomain, p.name, p.description
            FROM pe25_deployments d
            JOIN pe25_projects p ON p.id = d.project_id
            WHERE d.is_active = true AND d.subdomain IS NOT NULL
        `);

        console.log(`Found ${pe25Deployments.rows.length} active PE 2.5 deployments`);

        for (const deployment of pe25Deployments.rows) {
            try {
                const url = `https://${deployment.subdomain}.tool.prompt-machine.com`;
                console.log(`  Adding: ${deployment.name}`);
                await directoryService.addToDirectory({
                    url: url,
                    title: deployment.name,
                    description: deployment.description,
                    contentHtml: '',
                    sourceType: 'tool',
                    sourceId: deployment.id,
                    featuredImage: null
                });
                added++;
            } catch (err) {
                console.error(`    Error: ${err.message}`);
                errors++;
            }
        }
    } catch (err) {
        console.error('Error fetching PE 2.5 deployments:', err.message);
    }

    // 3. Backfill InstaVibe Deployments
    console.log('\n=== InstaVibe Deployments ===');
    try {
        const instavibeDeployments = await pool.query(`
            SELECT d.id, d.subdomain, p.name, p.description
            FROM deployments d
            JOIN instavibe_projects p ON p.deployment_id = d.id
            WHERE d.status = 'active' AND d.subdomain IS NOT NULL
        `);

        console.log(`Found ${instavibeDeployments.rows.length} active InstaVibe deployments`);

        for (const deployment of instavibeDeployments.rows) {
            try {
                const url = `https://${deployment.subdomain}.tool.prompt-machine.com`;
                console.log(`  Adding: ${deployment.name}`);
                await directoryService.addToDirectory({
                    url: url,
                    title: deployment.name,
                    description: deployment.description || 'A web application built with InstaVibe',
                    contentHtml: '',
                    sourceType: 'tool',
                    sourceId: deployment.id,
                    featuredImage: null
                });
                added++;
            } catch (err) {
                console.error(`    Error: ${err.message}`);
                errors++;
            }
        }
    } catch (err) {
        console.error('Error fetching InstaVibe deployments:', err.message);
    }

    console.log('\n=== Summary ===');
    console.log(`Added: ${added}`);
    console.log(`Errors: ${errors}`);
    console.log('Done!');

    process.exit(0);
}

backfillDirectory().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
