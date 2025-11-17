// Quick migration script to add missing columns
const { Pool } = require('pg');
require('dotenv').config({ path: '/opt/prompt-machine/.env' });

const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
});

async function migrate() {
    const client = await pool.connect();
    
    try {
        console.log('Adding missing columns to monetization_packages...');
        
        await client.query('ALTER TABLE monetization_packages ADD COLUMN IF NOT EXISTS is_customizable BOOLEAN DEFAULT false');
        console.log('✓ is_customizable added');
        
        await client.query('ALTER TABLE monetization_packages ADD COLUMN IF NOT EXISTS allow_module_selection BOOLEAN DEFAULT false');
        console.log('✓ allow_module_selection added');
        
        await client.query('ALTER TABLE monetization_packages ADD COLUMN IF NOT EXISTS allow_feature_selection BOOLEAN DEFAULT false');
        console.log('✓ allow_feature_selection added');
        
        await client.query('ALTER TABLE monetization_packages ADD COLUMN IF NOT EXISTS base_price_monthly NUMERIC(10,2)');
        console.log('✓ base_price_monthly added');
        
        await client.query('ALTER TABLE monetization_packages ADD COLUMN IF NOT EXISTS base_price_yearly NUMERIC(10,2)');
        console.log('✓ base_price_yearly added');
        
        console.log('\nMigration completed successfully!');
        
        // Verify
        const result = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'monetization_packages' 
            AND column_name IN ('is_customizable', 'allow_module_selection', 'allow_feature_selection', 'base_price_monthly', 'base_price_yearly')
            ORDER BY column_name
        `);
        
        console.log('\nAdded columns:');
        result.rows.forEach(row => {
            console.log(`  - ${row.column_name} (${row.data_type})`);
        });
        
    } catch (error) {
        console.error('Migration error:', error.message);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

migrate();
