// API Configuration Routes
// Handles AI provider configuration (admin only)

const express = require('express');
const fs = require('fs').promises;
const path = require('path');
const { authenticate, authorize } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const Anthropic = require('@anthropic-ai/sdk');
const OpenAI = require('openai');

const router = express.Router();

// All api-config routes require admin access
router.use(authorize('admin', 'superadmin'));

// Helper to read .env file
async function readEnvFile() {
    const envPath = path.join(process.cwd(), '.env');
    const content = await fs.readFile(envPath, 'utf8');
    const env = {};

    content.split('\n').forEach(line => {
        line = line.trim();
        if (!line || line.startsWith('#')) return;

        const match = line.match(/^([^=]+)=(.*)$/);
        if (match) {
            env[match[1].trim()] = match[2].trim();
        }
    });

    return env;
}

// Helper to write .env file
async function writeEnvFile(env) {
    const envPath = path.join(process.cwd(), '.env');
    const lines = [];

    for (const [key, value] of Object.entries(env)) {
        lines.push(`${key}=${value}`);
    }

    await fs.writeFile(envPath, lines.join('\n'), 'utf8');
}

// Helper to mask API keys
function maskApiKey(key) {
    if (!key) return '';
    if (key.length <= 8) return '***';
    return key.substring(0, 4) + '...' + key.substring(key.length - 4);
}

// GET /api/api-config - Get current AI configuration
router.get('/', async (req, res) => {
    try {
        const env = await readEnvFile();

        const aiProviders = {
            anthropic: {
                name: 'Anthropic Claude',
                keyFormat: 'sk-ant-api03-...',
                hasKey: !!env.ANTHROPIC_API_KEY,
                keyPreview: maskApiKey(env.ANTHROPIC_API_KEY),
                selectedModel: env.ANTHROPIC_MODEL || '',
                isActive: env.ACTIVE_AI_PROVIDER === 'anthropic',
                defaultModels: [
                    'claude-3-5-sonnet-20241022',
                    'claude-3-opus-20240229',
                    'claude-3-sonnet-20240229',
                    'claude-3-haiku-20240307'
                ]
            },
            openai: {
                name: 'OpenAI',
                keyFormat: 'sk-proj-...',
                hasKey: !!env.OPENAI_API_KEY,
                keyPreview: maskApiKey(env.OPENAI_API_KEY),
                selectedModel: env.OPENAI_MODEL || '',
                isActive: env.ACTIVE_AI_PROVIDER === 'openai',
                defaultModels: [
                    'gpt-4o',
                    'gpt-4o-mini',
                    'gpt-4-turbo',
                    'gpt-4'
                ]
            },
            google: {
                name: 'Google Gemini',
                keyFormat: 'AIza...',
                hasKey: !!env.GOOGLE_API_KEY,
                keyPreview: maskApiKey(env.GOOGLE_API_KEY),
                selectedModel: env.GOOGLE_MODEL || '',
                isActive: env.ACTIVE_AI_PROVIDER === 'google',
                defaultModels: [
                    'gemini-1.5-pro',
                    'gemini-1.5-flash'
                ]
            }
        };

        res.json({
            success: true,
            aiProviders
        });

    } catch (error) {
        logger.error('Get AI config error:', error);
        res.status(500).json({
            error: 'Failed to load AI configuration',
            message: error.message
        });
    }
});

// POST /api/api-config/test-ai-provider - Test API key and discover models
router.post('/test-ai-provider', async (req, res) => {
    try {
        const { providerId, apiKey } = req.body;

        if (!providerId || !apiKey) {
            return res.status(400).json({
                error: 'Missing required fields',
                message: 'Provider ID and API key are required'
            });
        }

        let models = [];

        try {
            if (providerId === 'anthropic') {
                const client = new Anthropic({ apiKey });
                // Test the key with a minimal request
                await client.messages.create({
                    model: 'claude-3-haiku-20240307',
                    max_tokens: 10,
                    messages: [{ role: 'user', content: 'test' }]
                });

                models = [
                    'claude-3-5-sonnet-20241022',
                    'claude-3-opus-20240229',
                    'claude-3-sonnet-20240229',
                    'claude-3-haiku-20240307'
                ];

            } else if (providerId === 'openai') {
                const client = new OpenAI({ apiKey });
                const response = await client.models.list();
                models = response.data
                    .filter(m => m.id.startsWith('gpt-'))
                    .map(m => m.id)
                    .sort();

            } else if (providerId === 'google') {
                // For Google, we'll use default models
                models = ['gemini-1.5-pro', 'gemini-1.5-flash'];
            }

            res.json({
                success: true,
                models
            });

        } catch (apiError) {
            logger.error(`API key test failed for ${providerId}:`, apiError);
            res.json({
                success: false,
                error: 'API key is invalid or test failed'
            });
        }

    } catch (error) {
        logger.error('Test AI provider error:', error);
        res.status(500).json({
            error: 'Failed to test API provider',
            message: error.message
        });
    }
});

// PUT /api/api-config/ai-provider/:providerId - Save AI provider configuration
router.put('/ai-provider/:providerId', async (req, res) => {
    try {
        const { providerId } = req.params;
        const { apiKey, selectedModel } = req.body;

        if (!apiKey || !selectedModel) {
            return res.status(400).json({
                error: 'Missing required fields',
                message: 'API key and model selection are required'
            });
        }

        const env = await readEnvFile();

        // Update the appropriate keys based on provider
        if (providerId === 'anthropic') {
            env.ANTHROPIC_API_KEY = apiKey;
            env.ANTHROPIC_MODEL = selectedModel;
            env.ACTIVE_AI_PROVIDER = 'anthropic';
        } else if (providerId === 'openai') {
            env.OPENAI_API_KEY = apiKey;
            env.OPENAI_MODEL = selectedModel;
            env.ACTIVE_AI_PROVIDER = 'openai';
        } else if (providerId === 'google') {
            env.GOOGLE_API_KEY = apiKey;
            env.GOOGLE_MODEL = selectedModel;
            env.ACTIVE_AI_PROVIDER = 'google';
        } else {
            return res.status(400).json({
                error: 'Invalid provider',
                message: 'Unknown AI provider'
            });
        }

        await writeEnvFile(env);

        logger.info(`AI provider ${providerId} configured by admin ${req.user.email}`);

        // Restart PM2 process to load new environment
        const { exec } = require('child_process');
        exec('pm2 restart prompt-machine-api --update-env', (error) => {
            if (error) {
                logger.error('Failed to restart PM2:', error);
            }
        });

        res.json({
            success: true,
            message: 'Configuration saved and server restarting'
        });

    } catch (error) {
        logger.error('Save AI provider config error:', error);
        res.status(500).json({
            error: 'Failed to save configuration',
            message: error.message
        });
    }
});

// POST /api/api-config/set-active-provider - Set active AI provider
router.post('/set-active-provider', async (req, res) => {
    try {
        const { providerId } = req.body;

        if (!providerId) {
            return res.status(400).json({
                error: 'Missing provider ID',
                message: 'Provider ID is required'
            });
        }

        const env = await readEnvFile();
        env.ACTIVE_AI_PROVIDER = providerId;

        await writeEnvFile(env);

        logger.info(`Active AI provider set to ${providerId} by admin ${req.user.email}`);

        // Restart PM2 process
        const { exec } = require('child_process');
        exec('pm2 restart prompt-machine-api --update-env', (error) => {
            if (error) {
                logger.error('Failed to restart PM2:', error);
            }
        });

        res.json({
            success: true,
            message: 'Active provider updated and server restarting'
        });

    } catch (error) {
        logger.error('Set active provider error:', error);
        res.status(500).json({
            error: 'Failed to set active provider',
            message: error.message
        });
    }
});

module.exports = router;
