// AI Configuration Routes
// Handles AI provider configuration (Anthropic, OpenAI, Google) - Admin only

const express = require('express');
const fs = require('fs').promises;
const path = require('path');
const { exec } = require('child_process');
const util = require('util');
const { authenticate, authorize } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const Anthropic = require('@anthropic-ai/sdk');

const router = express.Router();
const execPromise = util.promisify(exec);

// All routes require admin access
router.use(authenticate);
router.use(authorize('admin', 'superadmin'));

// Path to .env file
const ENV_PATH = path.join(__dirname, '../../../.env');

// AI Provider configurations
const AI_PROVIDERS = {
    anthropic: {
        name: 'Anthropic (Claude)',
        envKey: 'ANTHROPIC_API_KEY',
        modelEnvKey: 'ANTHROPIC_MODEL',
        keyFormat: 'sk-ant-...',
        defaultModels: [
            'claude-sonnet-4-20250514',
            'claude-sonnet-4-5-20250929',
            'claude-3-5-sonnet-20241022',
            'claude-3-5-sonnet-20240620',
            'claude-3-opus-20240229',
            'claude-3-sonnet-20240229',
            'claude-3-haiku-20240307'
        ]
    },
    openai: {
        name: 'OpenAI (GPT)',
        envKey: 'OPENAI_API_KEY',
        modelEnvKey: 'OPENAI_MODEL',
        keyFormat: 'sk-...',
        defaultModels: [
            'gpt-4-turbo',
            'gpt-4',
            'gpt-3.5-turbo',
            'gpt-4-32k'
        ]
    },
    google: {
        name: 'Google (Gemini)',
        envKey: 'GOOGLE_API_KEY',
        modelEnvKey: 'GOOGLE_MODEL',
        keyFormat: 'AI...',
        defaultModels: [
            'gemini-pro',
            'gemini-pro-vision'
        ]
    }
};

// Read .env file
async function readEnvFile() {
    try {
        const content = await fs.readFile(ENV_PATH, 'utf8');
        const env = {};
        content.split('\n').forEach(line => {
            line = line.trim();
            if (line && !line.startsWith('#')) {
                const [key, ...valueParts] = line.split('=');
                if (key) {
                    env[key.trim()] = valueParts.join('=').trim().replace(/^["']|["']$/g, '');
                }
            }
        });
        return env;
    } catch (error) {
        logger.error('Error reading .env file:', error);
        return {};
    }
}

// Write .env file
async function writeEnvFile(env) {
    try {
        const lines = Object.entries(env).map(([key, value]) => {
            // Quote values that contain spaces or special characters
            if (value.includes(' ') || value.includes('#') || value.includes('$')) {
                return `${key}="${value}"`;
            }
            return `${key}=${value}`;
        });
        await fs.writeFile(ENV_PATH, lines.join('\n') + '\n', 'utf8');
        logger.info('.env file updated successfully');
        return true;
    } catch (error) {
        logger.error('Error writing .env file:', error);
        throw error;
    }
}

// GET /api-config - Get current AI configuration
router.get('/', async (req, res) => {
    try {
        const env = await readEnvFile();

        const aiProviders = {};

        for (const [id, config] of Object.entries(AI_PROVIDERS)) {
            const apiKey = env[config.envKey] || '';
            const selectedModel = env[config.modelEnvKey] || '';
            const activeProvider = env.ACTIVE_AI_PROVIDER || 'anthropic';

            aiProviders[id] = {
                name: config.name,
                hasKey: !!apiKey,
                keyPreview: apiKey ? `${apiKey.substring(0, 8)}...${apiKey.substring(apiKey.length - 4)}` : '',
                selectedModel: selectedModel,
                keyFormat: config.keyFormat,
                defaultModels: config.defaultModels,
                isActive: activeProvider === id
            };
        }

        res.json({
            success: true,
            aiProviders
        });

    } catch (error) {
        logger.error('Get AI config error:', error);
        res.status(500).json({
            error: 'Failed to load configuration',
            message: 'Could not retrieve AI provider configuration'
        });
    }
});

// POST /api-config/test-ai-provider - Test API key and discover models
router.post('/test-ai-provider', async (req, res) => {
    try {
        const { providerId, apiKey } = req.body;

        if (!providerId || !apiKey) {
            return res.status(400).json({
                error: 'Missing parameters',
                message: 'providerId and apiKey are required'
            });
        }

        const provider = AI_PROVIDERS[providerId];
        if (!provider) {
            return res.status(400).json({
                error: 'Invalid provider',
                message: 'Unknown AI provider'
            });
        }

        // Test the API key based on provider
        let models = [];

        if (providerId === 'anthropic') {
            try {
                const anthropic = new Anthropic({ apiKey });

                // Make a minimal API call to test the key
                const response = await anthropic.messages.create({
                    model: 'claude-3-haiku-20240307', // Use cheapest model for testing
                    max_tokens: 10,
                    messages: [{ role: 'user', content: 'test' }]
                });

                if (response) {
                    // API key is valid, return available models
                    models = provider.defaultModels;
                }
            } catch (error) {
                logger.error('Anthropic API key test failed:', error);
                return res.status(400).json({
                    error: 'Invalid API key',
                    message: error.message || 'Failed to validate Anthropic API key'
                });
            }
        } else if (providerId === 'openai') {
            // OpenAI validation would go here
            // For now, just return default models
            models = provider.defaultModels;
        } else if (providerId === 'google') {
            // Google validation would go here
            models = provider.defaultModels;
        }

        res.json({
            success: true,
            models
        });

    } catch (error) {
        logger.error('Test AI provider error:', error);
        res.status(500).json({
            error: 'Test failed',
            message: 'Failed to test API key'
        });
    }
});

// PUT /api-config/ai-provider/:providerId - Save provider configuration
router.put('/ai-provider/:providerId', async (req, res) => {
    try {
        const { providerId } = req.params;
        const { apiKey, selectedModel } = req.body;

        if (!apiKey || !selectedModel) {
            return res.status(400).json({
                error: 'Missing parameters',
                message: 'apiKey and selectedModel are required'
            });
        }

        const provider = AI_PROVIDERS[providerId];
        if (!provider) {
            return res.status(400).json({
                error: 'Invalid provider',
                message: 'Unknown AI provider'
            });
        }

        // Read current .env
        const env = await readEnvFile();

        // Update the provider's API key and model
        env[provider.envKey] = apiKey;
        env[provider.modelEnvKey] = selectedModel;

        // If no active provider is set, set this one as active
        if (!env.ACTIVE_AI_PROVIDER) {
            env.ACTIVE_AI_PROVIDER = providerId;
        }

        // Write updated .env
        await writeEnvFile(env);

        logger.info(`AI provider ${providerId} configured by admin ${req.user.email}`);

        // Restart PM2 to pick up new .env variables
        try {
            await execPromise('pm2 restart prompt-machine-api --update-env');
            logger.info('PM2 restarted successfully after AI config change');
        } catch (restartError) {
            logger.warn('Failed to restart PM2:', restartError);
            // Don't fail the request if restart fails
        }

        res.json({
            success: true,
            message: 'Configuration saved successfully. Server is restarting...'
        });

    } catch (error) {
        logger.error('Save AI provider error:', error);
        res.status(500).json({
            error: 'Save failed',
            message: 'Failed to save configuration'
        });
    }
});

// POST /api-config/set-active-provider - Set active AI provider
router.post('/set-active-provider', async (req, res) => {
    try {
        const { providerId } = req.body;

        if (!providerId) {
            return res.status(400).json({
                error: 'Missing parameter',
                message: 'providerId is required'
            });
        }

        const provider = AI_PROVIDERS[providerId];
        if (!provider) {
            return res.status(400).json({
                error: 'Invalid provider',
                message: 'Unknown AI provider'
            });
        }

        // Read current .env
        const env = await readEnvFile();

        // Check if provider is configured
        if (!env[provider.envKey] || !env[provider.modelEnvKey]) {
            return res.status(400).json({
                error: 'Provider not configured',
                message: 'This provider must be configured before it can be activated'
            });
        }

        // Set as active provider
        env.ACTIVE_AI_PROVIDER = providerId;

        // Write updated .env
        await writeEnvFile(env);

        logger.info(`Active AI provider set to ${providerId} by admin ${req.user.email}`);

        // Restart PM2 to pick up new .env variables
        try {
            await execPromise('pm2 restart prompt-machine-api --update-env');
            logger.info('PM2 restarted successfully after active provider change');
        } catch (restartError) {
            logger.warn('Failed to restart PM2:', restartError);
            // Don't fail the request if restart fails
        }

        res.json({
            success: true,
            message: 'Active provider updated successfully. Server is restarting...'
        });

    } catch (error) {
        logger.error('Set active provider error:', error);
        res.status(500).json({
            error: 'Update failed',
            message: 'Failed to set active provider'
        });
    }
});

module.exports = router;
