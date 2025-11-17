#!/usr/bin/env node

/**
 * AI Settings Migration Script
 * Migrates AI configuration from .env file to database
 * Run this after setting up the new AI settings tables
 */

require('dotenv').config();
const { query } = require('../api/src/config/database');
const crypto = require('crypto');
const readline = require('readline');

// Colors for console output
const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    red: '\x1b[31m',
    blue: '\x1b[34m'
};

const log = {
    info: (msg) => console.log(`${colors.blue}[INFO]${colors.reset} ${msg}`),
    success: (msg) => console.log(`${colors.green}[SUCCESS]${colors.reset} ${msg}`),
    warning: (msg) => console.log(`${colors.yellow}[WARNING]${colors.reset} ${msg}`),
    error: (msg) => console.error(`${colors.red}[ERROR]${colors.reset} ${msg}`),
    header: (msg) => console.log(`\n${colors.bright}${colors.blue}${msg}${colors.reset}\n`)
};

// Encryption setup
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || crypto.scryptSync(
    process.env.JWT_SECRET || 'default-secret',
    'salt',
    32
);

/**
 * Encrypt API key using AES-256-GCM
 */
function encryptApiKey(apiKey) {
    if (!apiKey) return { encrypted: null, iv: null, tag: null };

    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);

    let encrypted = cipher.update(apiKey, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const tag = cipher.getAuthTag();

    return {
        encrypted,
        iv: iv.toString('hex'),
        tag: tag.toString('hex')
    };
}

/**
 * Ask for user confirmation
 */
function askQuestion(question) {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });

    return new Promise((resolve) => {
        rl.question(question, (answer) => {
            rl.close();
            resolve(answer.toLowerCase());
        });
    });
}

/**
 * Main migration function
 */
async function migrate() {
    log.header('AI Settings Migration Tool');
    log.info('This script will migrate your AI settings from .env to the database');
    log.warning('Make sure you have already run the database migration files');

    const answer = await askQuestion('\nDo you want to continue? (yes/no): ');
    if (answer !== 'yes' && answer !== 'y') {
        log.info('Migration cancelled');
        process.exit(0);
    }

    let migrated = [];
    let failed = [];

    try {
        // Start transaction
        await query('BEGIN');

        log.header('Migrating API Keys');

        // Migrate Anthropic settings
        if (process.env.ANTHROPIC_API_KEY) {
            try {
                log.info('Migrating Anthropic API key...');

                const { encrypted, iv, tag } = encryptApiKey(process.env.ANTHROPIC_API_KEY);

                await query(`
                    UPDATE ai_providers
                    SET
                        api_key_encrypted = $1,
                        api_key_iv = $2,
                        api_key_tag = $3,
                        verification_status = 'pending',
                        is_enabled = true,
                        settings = jsonb_set(
                            COALESCE(settings, '{}'),
                            '{default_model}',
                            $4::jsonb
                        ),
                        updated_at = NOW()
                    WHERE provider_name = 'anthropic'
                `, [
                    encrypted,
                    iv,
                    tag,
                    JSON.stringify(process.env.ANTHROPIC_MODEL || 'claude-3-haiku-20240307')
                ]);

                migrated.push('Anthropic API Key');
                log.success('Anthropic settings migrated');
            } catch (error) {
                log.error(`Failed to migrate Anthropic settings: ${error.message}`);
                failed.push('Anthropic');
            }
        } else {
            log.warning('No Anthropic API key found in .env');
        }

        // Migrate OpenAI settings
        if (process.env.OPENAI_API_KEY) {
            try {
                log.info('Migrating OpenAI API key...');

                const { encrypted, iv, tag } = encryptApiKey(process.env.OPENAI_API_KEY);

                await query(`
                    UPDATE ai_providers
                    SET
                        api_key_encrypted = $1,
                        api_key_iv = $2,
                        api_key_tag = $3,
                        verification_status = 'pending',
                        is_enabled = true,
                        settings = jsonb_set(
                            COALESCE(settings, '{}'),
                            '{default_model}',
                            $4::jsonb
                        ),
                        updated_at = NOW()
                    WHERE provider_name = 'openai'
                `, [
                    encrypted,
                    iv,
                    tag,
                    JSON.stringify(process.env.OPENAI_MODEL || 'gpt-4o-mini-2024-07-18')
                ]);

                migrated.push('OpenAI API Key');
                log.success('OpenAI settings migrated');
            } catch (error) {
                log.error(`Failed to migrate OpenAI settings: ${error.message}`);
                failed.push('OpenAI');
            }
        } else {
            log.warning('No OpenAI API key found in .env');
        }

        // Migrate global settings
        log.header('Migrating Global Settings');

        const globalSettings = {
            max_retries: process.env.AI_MAX_RETRIES || '3',
            timeout_seconds: process.env.AI_TIMEOUT || '30',
            cache_ttl_seconds: process.env.AI_CACHE_TTL || '3600'
        };

        for (const [key, value] of Object.entries(globalSettings)) {
            try {
                await query(`
                    UPDATE ai_global_settings
                    SET setting_value = $1, updated_at = NOW()
                    WHERE setting_key = $2
                `, [value, key]);
                migrated.push(`Global setting: ${key}`);
            } catch (error) {
                log.error(`Failed to migrate ${key}: ${error.message}`);
                failed.push(`Global: ${key}`);
            }
        }

        // Commit transaction
        await query('COMMIT');

        // Summary
        log.header('Migration Summary');
        log.success(`Successfully migrated ${migrated.length} settings`);

        if (migrated.length > 0) {
            log.info('Migrated items:');
            migrated.forEach(item => log.success(`  ✓ ${item}`));
        }

        if (failed.length > 0) {
            log.warning('Failed items:');
            failed.forEach(item => log.error(`  ✗ ${item}`));
        }

        // Update .env file recommendation
        log.header('Next Steps');
        log.info('1. Test the new AI settings through the web interface');
        log.info('2. Verify API keys are working by using the "Verify" button');
        log.info('3. Once confirmed, you can remove AI-related keys from .env');
        log.info('4. Access the control panel at: /ai-settings-unified.html');

        // Create backup recommendation
        log.warning('\nIMPORTANT: Keep a backup of your .env file before removing any keys');

    } catch (error) {
        // Rollback on error
        await query('ROLLBACK');
        log.error(`Migration failed: ${error.message}`);
        log.error('All changes have been rolled back');
        process.exit(1);
    } finally {
        process.exit(0);
    }
}

// Run migration
migrate().catch(error => {
    log.error(`Unexpected error: ${error.message}`);
    process.exit(1);
});