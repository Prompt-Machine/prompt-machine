// Quick script to check InstaVibe apps in database
const { query } = require('./src/config/database');

async function checkApps() {
    try {
        console.log('Checking InstaVibe projects...\n');

        // Check for Lifetime Meter
        const lifetimeResult = await query(
            `SELECT id, name, user_id, deployment_url, deployment_id, created_at
             FROM instavibe_projects
             WHERE name ILIKE '%lifetime%' OR id = '06908290-884c-4838-8201-ad47dcf04bba'`
        );

        console.log('=== Lifetime Meter ===');
        if (lifetimeResult.rows.length > 0) {
            lifetimeResult.rows.forEach(row => {
                console.log(`ID: ${row.id}`);
                console.log(`Name: ${row.name}`);
                console.log(`User ID: ${row.user_id}`);
                console.log(`Deployment URL: ${row.deployment_url}`);
                console.log(`Deployment ID: ${row.deployment_id}`);
                console.log(`Created: ${row.created_at}`);
                console.log('');
            });
        } else {
            console.log('❌ Not found in database\n');
        }

        // Check total projects
        const totalResult = await query('SELECT COUNT(*) as total FROM instavibe_projects');
        console.log(`=== Total InstaVibe Projects: ${totalResult.rows[0].total} ===\n`);

        // Check admin's projects
        const adminResult = await query(
            `SELECT id, name, deployment_url, created_at
             FROM instavibe_projects
             WHERE user_id = '00000000-0000-0000-0000-000000000001'
             ORDER BY created_at DESC`
        );

        console.log('=== Admin User Projects ===');
        if (adminResult.rows.length > 0) {
            adminResult.rows.forEach((row, idx) => {
                console.log(`${idx + 1}. ${row.name} (${row.id})`);
                console.log(`   URL: ${row.deployment_url}`);
                console.log(`   Created: ${row.created_at}\n`);
            });
        } else {
            console.log('❌ No projects found for admin user\n');
        }

        process.exit(0);
    } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
    }
}

checkApps();
