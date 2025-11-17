/**
 * PE2 Image Generation Service
 * Handles AI image generation for PE2 tools
 * Supports multiple AI image generation providers
 * Prompt Machine v4.0.0
 */

const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const { logger } = require('../utils/logger');
const Anthropic = require('@anthropic-ai/sdk');
const modelRouter = require('./modelRouter');

// Initialize Anthropic client for image generation prompts
const anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || ''
});

// PE2 Image Service uses 'fast' tier by default (prompt enhancement is low-priority)
const PE2_IMAGE_SPEED_TIER = process.env.PE2_IMAGE_SPEED_TIER || 'fast';

class Pe2ImageService {
    constructor() {
        this.storageDir = process.env.FILE_STORAGE_DIR || '/opt/prompt-machine/user-files';
        this.providers = {
            openai: this.generateWithOpenAI.bind(this),
            stability: this.generateWithStability.bind(this),
            midjourney: this.generateWithMidjourney.bind(this)
        };
        this.defaultProvider = process.env.IMAGE_GENERATION_PROVIDER || 'openai';
        this.modelRouter = modelRouter;
    }

    /**
     * Get optimal AI model for PE2 image-related tasks
     * Uses 'fast' tier since these are prompt enhancement tasks
     */
    async getOptimalModel(projectId = null) {
        try {
            const selectedModel = await this.modelRouter.selectModel({
                speedTier: PE2_IMAGE_SPEED_TIER,
                projectId: projectId
            });

            logger.info('[PE2 Image Service Cost Optimization] Selected model:', {
                model: selectedModel.model_name,
                tier: selectedModel.speed_tier,
                provider: selectedModel.provider
            });

            return selectedModel.model_name;
        } catch (error) {
            logger.error('[PE2 Image] Model selection failed, using fallback:', error);
            // Fallback to Haiku for cost savings
            return 'claude-haiku-4-5-20251001';
        }
    }

    /**
     * Generate an AI image for a PE2 tool
     * @param {Object} options - Generation options
     * @param {string} options.prompt - Image generation prompt
     * @param {string} options.projectName - Name of the PE2 tool
     * @param {number} options.projectId - PE2 Project ID
     * @param {string} options.userId - User ID (UUID)
     * @param {Object} options.style - Image style parameters
     * @param {string} options.provider - Image generation provider (openai, stability, midjourney)
     * @returns {Promise<Object>} - Generated image information
     */
    async generateImage(options) {
        const {
            prompt,
            projectName,
            projectId,
            userId,
            style = {},
            provider = this.defaultProvider
        } = options;

        try {
            logger.info('PE2 Image Generation started', {
                projectId,
                provider,
                promptLength: prompt.length
            });

            // Enhance prompt with AI if needed
            const enhancedPrompt = await this.enhancePrompt(prompt, style);

            // Generate image using selected provider
            const generationFunction = this.providers[provider];
            if (!generationFunction) {
                throw new Error(`Unsupported image generation provider: ${provider}`);
            }

            const imageData = await generationFunction(enhancedPrompt, style);

            // Save image to storage
            const savedImage = await this.saveImage({
                imageData: imageData.buffer,
                projectId,
                userId,
                projectName,
                prompt: enhancedPrompt,
                provider,
                metadata: {
                    ...imageData.metadata,
                    originalPrompt: prompt,
                    enhancedPrompt,
                    style,
                    projectName
                }
            });

            logger.info('PE2 Image generated successfully', {
                projectId,
                filename: savedImage.filename,
                fileSize: savedImage.fileSize
            });

            return savedImage;

        } catch (error) {
            logger.error('PE2 Image generation error:', error);
            throw new Error(`Failed to generate image: ${error.message}`);
        }
    }

    /**
     * Enhance image prompt using AI
     * @param {string} basePrompt - Original prompt
     * @param {Object} style - Style parameters
     * @returns {Promise<string>} - Enhanced prompt
     */
    async enhancePrompt(basePrompt, style = {}) {
        try {
            // If prompt is already detailed, return as-is
            if (basePrompt.length > 200) {
                return basePrompt;
            }

            // Use AI to enhance the prompt
            const systemPrompt = `You are an expert at writing detailed, effective prompts for AI image generation.
Your task is to take a simple image description and enhance it with:
- Specific artistic style and medium details
- Lighting and atmosphere descriptions
- Color palette specifications
- Composition and framing details
- Quality and detail modifiers

Keep the enhanced prompt concise but detailed (150-300 words).
Maintain the core concept from the original prompt.`;

            const userPrompt = `Enhance this image generation prompt:

Original: ${basePrompt}

${style.artisticStyle ? `Artistic Style: ${style.artisticStyle}` : ''}
${style.mood ? `Mood/Atmosphere: ${style.mood}` : ''}
${style.quality ? `Quality Level: ${style.quality}` : ''}

Provide only the enhanced prompt, no explanations.`;

            const optimalModel = await this.getOptimalModel();
            const message = await anthropic.messages.create({
                model: optimalModel,
                max_tokens: 500,
                temperature: 0.8,
                system: systemPrompt,
                messages: [{
                    role: 'user',
                    content: userPrompt
                }]
            });

            const enhanced = message.content[0].text.trim();
            return enhanced;

        } catch (error) {
            logger.warn('Prompt enhancement failed, using original:', error.message);
            return basePrompt;
        }
    }

    /**
     * Generate image using OpenAI DALL-E
     * @param {string} prompt - Enhanced prompt
     * @param {Object} style - Style parameters
     * @returns {Promise<Object>} - Image data
     */
    async generateWithOpenAI(prompt, style = {}) {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) {
            throw new Error('OpenAI API key not configured');
        }

        try {
            const size = style.size || '1024x1024';
            const quality = style.quality || 'standard'; // standard or hd
            const model = style.model || 'dall-e-3'; // dall-e-2 or dall-e-3

            const response = await fetch('https://api.openai.com/v1/images/generations', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model,
                    prompt,
                    n: 1,
                    size,
                    quality,
                    response_format: 'url'
                })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error?.message || 'OpenAI API request failed');
            }

            const data = await response.json();
            const imageUrl = data.data[0].url;

            // Download image
            const imageResponse = await fetch(imageUrl);
            const buffer = Buffer.from(await imageResponse.arrayBuffer());

            return {
                buffer,
                metadata: {
                    provider: 'openai',
                    model,
                    size,
                    quality,
                    revisedPrompt: data.data[0].revised_prompt
                }
            };

        } catch (error) {
            logger.error('OpenAI image generation error:', error);
            throw error;
        }
    }

    /**
     * Generate image using Stability AI
     * @param {string} prompt - Enhanced prompt
     * @param {Object} style - Style parameters
     * @returns {Promise<Object>} - Image data
     */
    async generateWithStability(prompt, style = {}) {
        const apiKey = process.env.STABILITY_API_KEY;
        if (!apiKey) {
            throw new Error('Stability AI API key not configured');
        }

        try {
            const engine = style.engine || 'stable-diffusion-xl-1024-v1-0';
            const width = parseInt(style.width) || 1024;
            const height = parseInt(style.height) || 1024;
            const steps = parseInt(style.steps) || 30;
            const cfgScale = parseFloat(style.cfgScale) || 7.0;

            const response = await fetch(
                `https://api.stability.ai/v1/generation/${engine}/text-to-image`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${apiKey}`,
                        'Accept': 'application/json'
                    },
                    body: JSON.stringify({
                        text_prompts: [
                            { text: prompt, weight: 1 }
                        ],
                        cfg_scale: cfgScale,
                        width,
                        height,
                        steps,
                        samples: 1
                    })
                }
            );

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Stability AI API request failed');
            }

            const data = await response.json();
            const base64Image = data.artifacts[0].base64;
            const buffer = Buffer.from(base64Image, 'base64');

            return {
                buffer,
                metadata: {
                    provider: 'stability',
                    engine,
                    width,
                    height,
                    steps,
                    cfgScale,
                    seed: data.artifacts[0].seed
                }
            };

        } catch (error) {
            logger.error('Stability AI image generation error:', error);
            throw error;
        }
    }

    /**
     * Generate image using Midjourney (placeholder - requires custom API)
     * @param {string} prompt - Enhanced prompt
     * @param {Object} style - Style parameters
     * @returns {Promise<Object>} - Image data
     */
    async generateWithMidjourney(prompt, style = {}) {
        throw new Error('Midjourney integration not yet implemented. Use OpenAI or Stability AI.');
    }

    /**
     * Save generated image to storage
     * @param {Object} options - Save options
     * @returns {Promise<Object>} - Saved file information
     */
    async saveImage(options) {
        const {
            imageData,
            projectId,
            userId,
            projectName,
            prompt,
            provider,
            metadata = {}
        } = options;

        try {
            // Generate unique filename
            const timestamp = Date.now();
            const randomStr = crypto.randomBytes(4).toString('hex');
            const filename = `pe2-image-${projectId}-${timestamp}-${randomStr}.png`;
            const relativePath = path.join('generated', userId, filename);
            const absolutePath = path.join(this.storageDir, relativePath);

            // Ensure directory exists
            const dir = path.dirname(absolutePath);
            await fs.mkdir(dir, { recursive: true, mode: 0o700 });

            // Write image file
            await fs.writeFile(absolutePath, imageData);

            // Get file size
            const stats = await fs.stat(absolutePath);

            return {
                filename,
                relativePath,
                absolutePath,
                fileSize: stats.size,
                mimeType: 'image/png',
                metadata: {
                    ...metadata,
                    prompt,
                    provider,
                    projectId,
                    projectName,
                    generatedAt: new Date().toISOString()
                }
            };

        } catch (error) {
            logger.error('Image save error:', error);
            throw new Error(`Failed to save image: ${error.message}`);
        }
    }

    /**
     * Generate image from PE2 tool output
     * Analyzes tool output and creates appropriate image
     * @param {Object} options - Generation options
     * @returns {Promise<Object>} - Generated image info
     */
    async generateFromToolOutput(options) {
        const {
            toolOutput,
            projectName,
            projectId,
            userId,
            inputs = {}
        } = options;

        try {
            // Use AI to create an appropriate image prompt from tool output
            const systemPrompt = `You are an expert at converting text content into detailed image generation prompts.
Analyze the provided text and create a detailed, specific image prompt that visually represents the content.
The image should capture the essence, mood, and key elements of the text.
Keep the prompt between 100-200 words.`;

            const userPrompt = `Create an image generation prompt for this content:

Tool: ${projectName}

Content:
${toolOutput.substring(0, 1000)}${toolOutput.length > 1000 ? '...' : ''}

Provide only the image prompt, no explanations.`;

            const optimalModel = await this.getOptimalModel(projectId);
            const message = await anthropic.messages.create({
                model: optimalModel,
                max_tokens: 500,
                temperature: 0.9,
                system: systemPrompt,
                messages: [{
                    role: 'user',
                    content: userPrompt
                }]
            });

            const imagePrompt = message.content[0].text.trim();

            // Generate the image
            return await this.generateImage({
                prompt: imagePrompt,
                projectName,
                projectId,
                userId,
                style: {
                    quality: 'hd',
                    artisticStyle: 'professional digital art'
                }
            });

        } catch (error) {
            logger.error('Tool output image generation error:', error);
            throw error;
        }
    }

    /**
     * Get supported image providers
     * @returns {Array<Object>} - Available providers
     */
    getSupportedProviders() {
        return [
            {
                id: 'openai',
                name: 'OpenAI DALL-E',
                available: !!process.env.OPENAI_API_KEY,
                models: ['dall-e-2', 'dall-e-3'],
                sizes: ['256x256', '512x512', '1024x1024', '1024x1792', '1792x1024'],
                quality: ['standard', 'hd']
            },
            {
                id: 'stability',
                name: 'Stability AI',
                available: !!process.env.STABILITY_API_KEY,
                engines: ['stable-diffusion-xl-1024-v1-0', 'stable-diffusion-v1-6'],
                sizes: ['512x512', '768x768', '1024x1024'],
                customizable: true
            },
            {
                id: 'midjourney',
                name: 'Midjourney',
                available: false,
                status: 'Coming Soon'
            }
        ];
    }

    /**
     * Validate image generation request
     * @param {Object} options - Request options
     * @returns {Object} - Validation result
     */
    validateRequest(options) {
        const { prompt, projectId, userId } = options;

        const errors = [];

        if (!prompt || prompt.trim().length === 0) {
            errors.push('Image prompt is required');
        }

        if (prompt && prompt.length < 10) {
            errors.push('Image prompt must be at least 10 characters');
        }

        if (prompt && prompt.length > 4000) {
            errors.push('Image prompt must not exceed 4000 characters');
        }

        if (!projectId) {
            errors.push('Project ID is required');
        }

        if (!userId) {
            errors.push('User ID is required');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new Pe2ImageService();
