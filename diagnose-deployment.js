#!/usr/bin/env node
/**
 * PE2 Deployment Diagnostic Script
 * Checks all components needed for deployments
 */

const { Pool } = require('pg');
const fs = require('fs').promises;
const path = require('path');
require('dotenv').config({ path: '/opt/prompt-machine/.env' });

const pool = new Pool({
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT || 5432
});

async function diagnose() {
    console.log('=== PE2 Deployment Diagnostic ===\n');

    try {
        // Test 1: Database connection
        console.log('Test 1: Database Connection...');
        await pool.query('SELECT NOW()');
        console.log('✅ Database connected\n');

        // Test 2: Check system_settings
        console.log('Test 2: System Settings...');
        const settingsResult = await pool.query(`
            SELECT key, value
            FROM system_settings
            WHERE key IN ('tool_domain', 'use_ssl', 'api_domain', 'app_domain')
            ORDER BY key
        `);

        if (settingsResult.rows.length === 0) {
            console.log('❌ No domain settings found!');
            console.log('   Inserting defaults...\n');

            const defaults = [
                ['app_domain', 'prompt-machine.com'],
                ['api_domain', 'api.prompt-machine.com'],
                ['tool_domain', 'tool.prompt-machine.com'],
                ['use_ssl', 'true']
            ];

            for (const [key, value] of defaults) {
                await pool.query(`
                    INSERT INTO system_settings (key, value, type, category, description, is_public)
                    VALUES ($1, $2, 'string', 'domains', $3, true)
                    ON CONFLICT (key) DO UPDATE SET value = $2
                `, [key, value, `Default ${key}`]);
                console.log(`   ✅ Inserted: ${key} = ${value}`);
            }
        } else {
            console.log('✅ Domain settings:');
            settingsResult.rows.forEach(row => {
                console.log(`   ${row.key} = ${row.value}`);
            });
        }
        console.log('');

        // Test 3: Deployments directory
        console.log('Test 3: Deployments Directory...');
        const deploymentsDir = '/opt/prompt-machine/deployed-tools';
        
        await fs.access(deploymentsDir);
        console.log(`✅ Directory exists: ${deploymentsDir}`);

        const items = await fs.readdir(deploymentsDir);
        console.log(`   Contains ${items.length} items`);
        
        for (const item of items) {
            const itemPath = path.join(deploymentsDir, item);
            const stat = await fs.stat(itemPath);
            if (stat.isDirectory()) {
                const files = await fs.readdir(itemPath);
                console.log(`   📁 ${item}/ (${files.length} files: ${files.join(', ')})`);
            } else {
                console.log(`   📄 ${item}`);
            }
        }
        console.log('');

        // Test 4: Recent deployments
        console.log('Test 4: Recent Deployments...');
        const deploymentsResult = await pool.query(`
            SELECT d.id, d.subdomain, d.status, d.error_log, d.created_at,
                   pd.project_id
            FROM deployments d
            LEFT JOIN pe2_deployments pd ON pd.deployment_id = d.id
            ORDER BY d.created_at DESC
            LIMIT 10
        `);

        console.log(`Found ${deploymentsResult.rows.length} deployment(s):`);
        deploymentsResult.rows.forEach(d => {
            const statusIcon = d.status === 'active' ? '✅' : d.status === 'failed' ? '❌' : '⏳';
            console.log(`   ${statusIcon} ID:${d.id} ${d.subdomain} [${d.status}] PE2:${d.project_id || 'N/A'}`);
            if (d.error_log) {
                console.log(`      Error: ${d.error_log}`);
            }
        });
        console.log('');

        // Test 5: PE2 projects
        console.log('Test 5: PE2 Projects...');
        const projectsResult = await pool.query(`
            SELECT p.id, p.name, p.slug, p.status, 
                   COUNT(f.id) as field_count
            FROM pe2_projects p
            LEFT JOIN pe2_fields f ON f.project_id = p.id
            WHERE p.status = 'published'
            GROUP BY p.id
            ORDER BY p.created_at DESC
            LIMIT 5
        `);

        console.log(`Found ${projectsResult.rows.length} published project(s):`);
        projectsResult.rows.forEach(p => {
            console.log(`   - ID:${p.id} ${p.name} [${p.slug}] ${p.field_count} fields`);
        });
        console.log('');

        // Test 6: Nginx config
        console.log('Test 6: Nginx Configuration...');
        try {
            const configContent = await fs.readFile('/etc/nginx/sites-available/prompt-machine', 'utf-8');
            const hasToolDomain = configContent.includes('tool.prompt-machine.com');
            const hasWildcard = configContent.includes('*.tool.prompt-machine.com') || 
                              configContent.match(/server_name.*\.tool\.prompt-machine\.com/);

            if (hasWildcard) {
                console.log('✅ Nginx has wildcard tool domain config');
            } else if (hasToolDomain) {
                console.log('⚠️  Nginx mentions tool domain but no wildcard');
            } else {
                console.log('❌ Nginx does NOT have tool domain config');
            }
        } catch (err) {
            console.log('⚠️  Cannot read nginx config:', err.message);
        }
        console.log('');

        console.log('=== Summary ===');
        console.log('Next steps:');
        console.log('1. Restart API: pm2 restart api');
        console.log('2. Configure nginx for *.tool.prompt-machine.com');
        console.log('3. Test deployment via UI');
        console.log('4. Check logs: pm2 logs api --lines 100 | grep -i deploy');

    } catch (error) {
        console.error('\n❌ Error:', error.message);
        console.error(error.stack);
    } finally {
        await pool.end();
    }
}

diagnose();
