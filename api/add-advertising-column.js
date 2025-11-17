// Add advertising_config column to instavibe_projects table
const { query } = require('./src/config/database');
const { logger } = require('./src/utils/logger');

(async () => {
    try {
        logger.info('Adding advertising_config column to instavibe_projects table...');

        await query(`
            ALTER TABLE instavibe_projects
            ADD COLUMN IF NOT EXISTS advertising_config JSONB DEFAULT NULL
        `);

        logger.info('✅ Successfully added advertising_config column');
        process.exit(0);
    } catch (error) {
        logger.error('❌ Error adding column:', error);
        process.exit(1);
    }
})();
