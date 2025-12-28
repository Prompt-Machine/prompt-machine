#!/usr/bin/env node
/**
 * Cleanup Orphaned Deployments and Projects
 * Removes:
 * 1. PE 2.5 draft projects with no prompts
 * 2. InstaVibe deployments with no associated projects
 * 3. Deployed folders with no valid projects
 * 4. Public directory entries for deleted items
 */

require('dotenv').config({ path: '/opt/prompt-machine/.env' });
const { Pool } = require('pg');
const fs = require('fs').promises;
const path = require('path');

const pool = new Pool({
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT || 5432,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
});

const DEPLOYED_TOOLS_PATH = '/opt/prompt-machine/deployed-tools';

async function query(text, params) {
    const result = await pool.query(text, params);
    return result;
}

async function cleanupPE25Orphans() {
    console.log('\n=== Cleaning up PE 2.5 Orphans ===');

    // Find draft projects with empty prompts
    const orphans = await query(`
        SELECT p.id, p.name, p.status, d.subdomain, d.id as deployment_id
        FROM pe25_projects p
        LEFT JOIN pe25_deployments d ON d.project_id = p.id
        WHERE p.status = 'draft'
        AND (p.system_prompt IS NULL OR p.system_prompt = '')
        AND (p.execution_prompt IS NULL OR p.execution_prompt = '')
    `);

    console.log(`Found ${orphans.rows.length} PE 2.5 orphan(s)`);

    for (const orphan of orphans.rows) {
        console.log(`  Cleaning: ${orphan.name} (ID: ${orphan.id}, Subdomain: ${orphan.subdomain})`);

        // Delete deployed files
        if (orphan.subdomain) {
            const deployPath = path.join(DEPLOYED_TOOLS_PATH, orphan.subdomain);
            try {
                await fs.rm(deployPath, { recursive: true, force: true });
                console.log(`    Deleted folder: ${orphan.subdomain}`);
            } catch (err) {
                console.log(`    No folder found: ${orphan.subdomain}`);
            }
        }

        // Delete from public directory
        if (orphan.deployment_id) {
            await query(`DELETE FROM public_directory WHERE source_type = 'tool' AND source_id = $1`, [orphan.deployment_id]);
            console.log(`    Removed from public directory`);
        }

        // Delete deployment record
        await query(`DELETE FROM pe25_deployments WHERE project_id = $1`, [orphan.id]);
        console.log(`    Deleted deployment record`);

        // Delete fields
        await query(`DELETE FROM pe25_fields WHERE project_id = $1`, [orphan.id]);
        console.log(`    Deleted fields`);

        // Delete project
        await query(`DELETE FROM pe25_projects WHERE id = $1`, [orphan.id]);
        console.log(`    Deleted project`);
    }

    return orphans.rows.length;
}

async function cleanupInstaVibeOrphans() {
    console.log('\n=== Cleaning up InstaVibe Orphans ===');

    // Find deployments with no associated project
    const orphans = await query(`
        SELECT d.id, d.subdomain, d.status
        FROM deployments d
        LEFT JOIN instavibe_projects ip ON ip.deployment_id = d.id
        WHERE ip.id IS NULL
    `);

    console.log(`Found ${orphans.rows.length} InstaVibe orphan deployment(s)`);

    for (const orphan of orphans.rows) {
        console.log(`  Cleaning: ${orphan.subdomain} (ID: ${orphan.id})`);

        // Delete deployed files
        const deployPath = path.join(DEPLOYED_TOOLS_PATH, orphan.subdomain);
        try {
            await fs.rm(deployPath, { recursive: true, force: true });
            console.log(`    Deleted folder: ${orphan.subdomain}`);
        } catch (err) {
            console.log(`    No folder found: ${orphan.subdomain}`);
        }

        // Delete from public directory
        await query(`DELETE FROM public_directory WHERE source_type = 'tool' AND source_id = $1`, [orphan.id]);
        console.log(`    Removed from public directory`);

        // Delete deployment record
        await query(`DELETE FROM deployments WHERE id = $1`, [orphan.id]);
        console.log(`    Deleted deployment record`);
    }

    return orphans.rows.length;
}

async function cleanupOrphanedFolders() {
    console.log('\n=== Cleaning up Orphaned Folders ===');

    // Get all valid subdomains from all deployment sources
    const validSubdomains = new Set();

    // PE 2.5 deployments
    const pe25 = await query(`SELECT subdomain FROM pe25_deployments WHERE is_active = true`);
    pe25.rows.forEach(r => validSubdomains.add(r.subdomain));

    // InstaVibe deployments
    const instavibe = await query(`SELECT subdomain FROM deployments WHERE status = 'active'`);
    instavibe.rows.forEach(r => validSubdomains.add(r.subdomain));

    // Monetizer content
    const monetizer = await query(`SELECT subdomain FROM monetizer_content WHERE is_deployed = true AND subdomain IS NOT NULL`);
    monetizer.rows.forEach(r => validSubdomains.add(r.subdomain));

    console.log(`Valid subdomains: ${validSubdomains.size}`);

    // Get all folders in deployed-tools
    const folders = await fs.readdir(DEPLOYED_TOOLS_PATH);
    let orphanCount = 0;

    for (const folder of folders) {
        if (folder === '.' || folder === '..') continue;

        const folderPath = path.join(DEPLOYED_TOOLS_PATH, folder);
        const stat = await fs.stat(folderPath);

        if (stat.isDirectory() && !validSubdomains.has(folder)) {
            console.log(`  Deleting orphan folder: ${folder}`);
            try {
                await fs.rm(folderPath, { recursive: true, force: true });
                orphanCount++;
            } catch (err) {
                console.log(`    Error deleting: ${err.message}`);
            }
        }
    }

    console.log(`Deleted ${orphanCount} orphan folder(s)`);
    return orphanCount;
}

async function cleanupOrphanedDirectoryEntries() {
    console.log('\n=== Cleaning up Orphaned Directory Entries ===');

    // Delete directory entries that reference non-existent deployments
    const result = await query(`
        DELETE FROM public_directory pd
        WHERE NOT EXISTS (
            SELECT 1 FROM pe25_deployments d WHERE d.id::text = pd.source_id::text AND pd.source_type = 'tool'
        )
        AND NOT EXISTS (
            SELECT 1 FROM deployments d WHERE d.id::text = pd.source_id::text AND pd.source_type = 'tool'
        )
        AND NOT EXISTS (
            SELECT 1 FROM monetizer_content mc WHERE mc.id::text = pd.source_id::text AND pd.source_type = 'content'
        )
        RETURNING id, url
    `);

    console.log(`Deleted ${result.rows.length} orphaned directory entries`);
    result.rows.forEach(r => console.log(`  - ${r.url}`));

    return result.rows.length;
}

async function main() {
    console.log('Starting Orphan Cleanup...');
    console.log('========================');

    try {
        const pe25Count = await cleanupPE25Orphans();
        const instavibeCount = await cleanupInstaVibeOrphans();
        const folderCount = await cleanupOrphanedFolders();
        const directoryCount = await cleanupOrphanedDirectoryEntries();

        console.log('\n=== Summary ===');
        console.log(`PE 2.5 orphans cleaned: ${pe25Count}`);
        console.log(`InstaVibe orphans cleaned: ${instavibeCount}`);
        console.log(`Orphan folders deleted: ${folderCount}`);
        console.log(`Directory entries cleaned: ${directoryCount}`);
        console.log('\nCleanup complete!');

    } catch (error) {
        console.error('Error during cleanup:', error);
    } finally {
        await pool.end();
    }
}

main();
