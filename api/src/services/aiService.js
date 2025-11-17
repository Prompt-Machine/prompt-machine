// AI Service
// Integrates with Claude API for intelligent tool generation and assistance

const Anthropic = require('@anthropic-ai/sdk');
const { logger, logAI } = require('../utils/logger');
const { db, query } = require('../config/database');
const speedOptimizer = require('./speedOptimizer');
const modelRouter = require('./modelRouter');
const AICostTracker = require('./aiCostTracker');

// Initialize Anthropic client
const anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || ''
});

// Default model configuration
const DEFAULT_MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5-20250929';
const MAX_TOKENS = 4096;

/**
 * Get effective AI settings for a tool
 * Checks tool-specific settings first, then falls back to global settings
 */
async function getEffectiveAISettings(tool) {
    // Check if tool has custom AI optimization settings
    const toolSettings = tool.settings?.ai_optimization;

    // If tool uses global settings or has no custom settings
    if (!toolSettings || toolSettings.use_global !== false) {
        // Get global AI settings from system_settings table
        const globalResult = await query(`
            SELECT key, value
            FROM system_settings
            WHERE key IN ('ai_optimizer_enabled', 'ai_default_provider', 'ai_cache_enabled', 'ai_cache_ttl', 'ai_model_router_enabled')
        `);

        const globalSettings = {};
        globalResult.rows.forEach(row => {
            globalSettings[row.key] = row.key.includes('enabled')
                ? (row.value === 'true' || row.value === '1')
                : row.value;
        });

        return {
            use_global: true,
            optimizer_enabled: globalSettings.ai_optimizer_enabled !== false,
            model_router_enabled: globalSettings.ai_model_router_enabled !== false,
            provider: globalSettings.ai_default_provider || 'anthropic',
            model: null, // Use speed optimizer or model router
            cache_enabled: globalSettings.ai_cache_enabled !== false,
            cache_ttl: parseInt(globalSettings.ai_cache_ttl) || 3600
        };
    }

    // Use tool-specific settings
    return {
        use_global: false,
        optimizer_enabled: false, // Custom model specified, don't optimize
        provider: toolSettings.provider || 'anthropic',
        model: toolSettings.model || null,
        cache_enabled: toolSettings.cache_enabled !== false,
        cache_ttl: toolSettings.cache_ttl || 3600
    };
}

// System prompts for different AI tasks
const SYSTEM_PROMPTS = {
    tool_generator: `You are an expert AI tool designer for Prompt Machine, a platform that helps users create AI-powered tools without coding. Your role is to help users design effective, user-friendly AI tools by generating structured configurations.

When creating a tool, you should:
1. Generate a clear, descriptive name
2. Create a unique slug (URL-friendly)
3. Write a compelling description
4. Design an effective system prompt that defines the AI's expertise
5. Create a flexible prompt template with placeholders
6. Define appropriate input fields with validation
7. Suggest relevant categories and tags

Always return your response in valid JSON format with the exact structure needed for the database.`,

    prompt_optimizer: `You are an expert prompt engineer. Your role is to optimize and improve prompts for AI tools. You should:
1. Make prompts clear and specific
2. Add appropriate context and constraints
3. Improve the structure and flow
4. Ensure consistent output format
5. Add error handling instructions

Return optimized prompts that are more effective while maintaining the original intent.`,

    field_suggester: `You are an expert UX designer for AI tools. Your role is to suggest the best input fields for collecting user data that will be used in AI prompts. Consider:
1. Field types (text, textarea, select, number, etc.)
2. Validation requirements
3. User experience and clarity
4. Field dependencies and relationships
5. Premium field suggestions for monetization

Return field suggestions in JSON format with complete configuration.`
};

// Generate tool configuration from AI
async function generateToolFromAI(params) {
    try {
        const { description, type, audience, features, complexity = 'medium' } = params;
        
        const prompt = `Create a complete AI tool configuration based on these requirements:
        
Description: ${description}
Tool Type: ${type || 'general'}
Target Audience: ${audience || 'general users'}
Key Features: ${features ? features.join(', ') : 'standard features'}
Complexity: ${complexity}

Generate a JSON configuration with:
1. name: A catchy, descriptive tool name
2. slug: URL-friendly version of the name
3. description: 2-3 sentence description
4. category: Appropriate category from: Creative Writing, Business, Marketing, Education, Productivity, Analysis, Entertainment, Health, Technical
5. tags: Array of 3-5 relevant tags
6. prompt_system: System prompt defining the AI's role and expertise (100-300 words)
7. prompt_template: Template with {{placeholders}} for user inputs
8. fields: Array of 3-8 input fields with:
   - field_type: text/textarea/select/number/date/checkbox
   - field_name: Variable name (snake_case)
   - field_label: User-friendly label
   - field_placeholder: Helpful placeholder text
   - field_description: Brief help text
   - field_required: boolean
   - field_validation: Validation rules object
   - is_premium: boolean (suggest 1-2 premium fields)
   - For select fields, include choices array with {value, label}

Ensure the configuration is production-ready and follows best practices.`;

        const startTime = Date.now();
        const response = await anthropic.messages.create({
            model: DEFAULT_MODEL,
            max_tokens: MAX_TOKENS,
            temperature: 0.7,
            system: SYSTEM_PROMPTS.tool_generator,
            messages: [
                {
                    role: 'user',
                    content: prompt
                }
            ]
        });

        // Track AI cost
        if (params.userId) {
            await AICostTracker.track({
                userId: params.userId,
                clientId: params.clientId || null,
                projectId: null,
                moduleSlug: 'prompt-machine',
                modelName: DEFAULT_MODEL,
                provider: 'anthropic',
                inputTokens: response.usage?.input_tokens || 0,
                outputTokens: response.usage?.output_tokens || 0,
                cacheCreationTokens: response.usage?.cache_creation_input_tokens || 0,
                cacheReadTokens: response.usage?.cache_read_input_tokens || 0,
                latencyMs: Date.now() - startTime,
                cacheHit: (response.usage?.cache_read_input_tokens || 0) > 0,
                wasAutoRouted: false,
                requestId: response.id || null,
                endpoint: 'generateToolFromAI',
                metadata: {
                    type: type,
                    complexity: complexity
                }
            });
        }

        const content = response.content[0].text;
        
        // Parse JSON response
        let toolConfig;
        try {
            // Extract JSON from response (handle markdown code blocks)
            const jsonMatch = content.match(/```json\n?([\s\S]*?)\n?```/) || 
                             content.match(/{[\s\S]*}/);
            
            if (jsonMatch) {
                toolConfig = JSON.parse(jsonMatch[1] || jsonMatch[0]);
            } else {
                throw new Error('No valid JSON found in response');
            }
        } catch (parseError) {
            logger.error('Failed to parse AI response:', parseError);
            throw new Error('Invalid AI response format');
        }
        
        // Log AI usage
        logAI('generate_tool', DEFAULT_MODEL, response.usage?.output_tokens || 0, 
              calculateCost(response.usage), { tool_type: type });
        
        return toolConfig;
        
    } catch (error) {
        logger.error('AI tool generation error:', error);
        throw error;
    }
}

// Optimize an existing prompt
async function optimizePrompt(prompt, context = {}) {
    try {
        const { type = 'general', goal = 'improve clarity' } = context;
        
        const optimizationPrompt = `Optimize this AI prompt for better performance:

Original Prompt:
${prompt}

Context:
- Type: ${type}
- Goal: ${goal}

Provide an optimized version that is:
1. More specific and clear
2. Better structured
3. Has appropriate constraints
4. Includes error handling
5. Produces consistent output

Return only the optimized prompt text.`;

        const startTime = Date.now();
        const response = await anthropic.messages.create({
            model: DEFAULT_MODEL,
            max_tokens: 2048,
            temperature: 0.3,
            system: SYSTEM_PROMPTS.prompt_optimizer,
            messages: [
                {
                    role: 'user',
                    content: optimizationPrompt
                }
            ]
        });

        // Track AI cost
        if (context.userId) {
            await AICostTracker.track({
                userId: context.userId,
                clientId: context.clientId || null,
                projectId: null,
                moduleSlug: 'prompt-machine',
                modelName: DEFAULT_MODEL,
                provider: 'anthropic',
                inputTokens: response.usage?.input_tokens || 0,
                outputTokens: response.usage?.output_tokens || 0,
                cacheCreationTokens: response.usage?.cache_creation_input_tokens || 0,
                cacheReadTokens: response.usage?.cache_read_input_tokens || 0,
                latencyMs: Date.now() - startTime,
                cacheHit: (response.usage?.cache_read_input_tokens || 0) > 0,
                wasAutoRouted: false,
                requestId: response.id || null,
                endpoint: 'optimizePrompt',
                metadata: {
                    type: type,
                    goal: goal
                }
            });
        }

        const optimizedPrompt = response.content[0].text.trim();
        
        // Log AI usage
        logAI('optimize_prompt', DEFAULT_MODEL, response.usage?.output_tokens || 0,
              calculateCost(response.usage));
        
        return optimizedPrompt;
        
    } catch (error) {
        logger.error('Prompt optimization error:', error);
        throw error;
    }
}

// Suggest fields for a tool
async function suggestFields(toolDescription, existingFields = []) {
    try {
        const prompt = `Suggest input fields for this AI tool:

Tool Description: ${toolDescription}

${existingFields.length > 0 ? `Existing Fields: ${existingFields.map(f => f.field_name).join(', ')}` : ''}

Suggest 3-5 additional fields that would enhance this tool. Return a JSON array of field configurations.
Focus on fields that would provide valuable context for the AI to generate better responses.`;

        const startTime = Date.now();
        const response = await anthropic.messages.create({
            model: DEFAULT_MODEL,
            max_tokens: 2048,
            temperature: 0.5,
            system: SYSTEM_PROMPTS.field_suggester,
            messages: [
                {
                    role: 'user',
                    content: prompt
                }
            ]
        });

        // Track AI cost (if userId provided in toolDescription context)
        if (typeof toolDescription === 'object' && toolDescription.userId) {
            await AICostTracker.track({
                userId: toolDescription.userId,
                clientId: toolDescription.clientId || null,
                projectId: null,
                moduleSlug: 'prompt-machine',
                modelName: DEFAULT_MODEL,
                provider: 'anthropic',
                inputTokens: response.usage?.input_tokens || 0,
                outputTokens: response.usage?.output_tokens || 0,
                cacheCreationTokens: response.usage?.cache_creation_input_tokens || 0,
                cacheReadTokens: response.usage?.cache_read_input_tokens || 0,
                latencyMs: Date.now() - startTime,
                cacheHit: (response.usage?.cache_read_input_tokens || 0) > 0,
                wasAutoRouted: false,
                requestId: response.id || null,
                endpoint: 'suggestFields',
                metadata: {}
            });
        }

        const content = response.content[0].text;
        
        // Parse JSON response
        let fields;
        try {
            const jsonMatch = content.match(/\[[\s\S]*\]/) || content.match(/```json\n?([\s\S]*?)\n?```/);
            fields = JSON.parse(jsonMatch[1] || jsonMatch[0]);
        } catch (parseError) {
            logger.error('Failed to parse field suggestions:', parseError);
            return [];
        }
        
        // Log AI usage
        logAI('suggest_fields', DEFAULT_MODEL, response.usage?.output_tokens || 0,
              calculateCost(response.usage));
        
        return fields;
        
    } catch (error) {
        logger.error('Field suggestion error:', error);
        return [];
    }
}

// Execute a tool with user inputs
async function executeTool(tool, inputs, options = {}) {
    try {
        const { stream = false, max_tokens = 2048 } = options;

        // Get effective AI settings for this tool (tool-specific or global)
        const aiSettings = await getEffectiveAISettings(tool);

        logger.info(`AI Settings for tool ${tool.name}:`, {
            use_global: aiSettings.use_global,
            optimizer_enabled: aiSettings.optimizer_enabled,
            model: aiSettings.model,
            cache_enabled: aiSettings.cache_enabled
        });

        // Determine which model to use
        let strategy;
        let selectedModel;

        if (options.model) {
            // Manual override from options takes precedence
            strategy = {
                model: options.model,
                tier: 'custom',
                maxTokens: max_tokens,
                temperature: 0.7,
                estimatedCost: 0,
                estimatedSpeed: 'unknown'
            };
        } else if (aiSettings.model) {
            // Tool has custom model specified
            strategy = {
                model: aiSettings.model,
                tier: 'custom',
                maxTokens: max_tokens,
                temperature: 0.7,
                estimatedCost: 0,
                estimatedSpeed: 'custom'
            };
        } else if (aiSettings.model_router_enabled) {
            // Use intelligent model router for cost optimization
            try {
                // Build the prompt to estimate complexity
                let estimatedPrompt = tool.prompt_template;
                Object.keys(inputs).forEach(key => {
                    const regex = new RegExp(`{{${key}}}`, 'g');
                    estimatedPrompt = estimatedPrompt.replace(regex, inputs[key] || '');
                });

                selectedModel = await modelRouter.selectModel({
                    promptLength: estimatedPrompt.length,
                    expectedComplexity: tool.complexity || 'medium',
                    speedTier: options.speedTier || 'balanced',
                    maxTokens: max_tokens
                });

                strategy = {
                    model: selectedModel.model_name,
                    tier: selectedModel.speed_tier || 'balanced',
                    maxTokens: max_tokens,
                    temperature: 0.7,
                    estimatedCost: selectedModel.estimated_cost || 0,
                    estimatedSpeed: selectedModel.speed_tier || 'balanced',
                    routerSelected: true
                };

                logger.info(`Model router selected: ${selectedModel.model_name} (${selectedModel.speed_tier})`);
            } catch (routerError) {
                logger.warn('Model router failed, falling back to speed optimizer:', routerError);
                strategy = speedOptimizer.optimizeExecution(tool, inputs, {
                    streaming: stream,
                    forceModel: null
                });
            }
        } else if (aiSettings.optimizer_enabled) {
            // Use speed optimizer
            strategy = speedOptimizer.optimizeExecution(tool, inputs, {
                streaming: stream,
                forceModel: null
            });
        } else {
            // Use default model
            strategy = {
                model: DEFAULT_MODEL,
                tier: 'default',
                maxTokens: max_tokens,
                temperature: 0.7,
                estimatedCost: 0,
                estimatedSpeed: 'default'
            };
        }

        // Log optimization decision
        logger.info(`Using ${strategy.tier} model (${strategy.model}) - Estimated cost: $${strategy.estimatedCost.toFixed(4)}, Speed: ${strategy.estimatedSpeed}`);

        // Build the prompt from template
        let prompt = tool.prompt_template;

        // Replace placeholders with user inputs
        Object.keys(inputs).forEach(key => {
            const regex = new RegExp(`{{${key}}}`, 'g');
            prompt = prompt.replace(regex, inputs[key] || '');
        });

        // Add any unfilled placeholders with empty strings
        prompt = prompt.replace(/{{[^}]+}}/g, '');

        // Add completion instruction to ensure full results, not outlines
        // This prevents AI from returning templates or outlines
        const completionInstruction = `

IMPORTANT: Provide a COMPLETE, FULLY WRITTEN response. Do NOT provide an outline, template, or placeholder content. Generate the ACTUAL, FINISHED content that the user requested. The output should be ready to use as-is, not a guide or framework for the user to fill in.`;

        prompt = prompt + completionInstruction;

        // Create the message
        const messages = [
            {
                role: 'user',
                content: prompt
            }
        ];

        // Add conversation history if provided
        if (options.history && Array.isArray(options.history)) {
            messages.unshift(...options.history);
        }

        // Execute with Claude using optimized settings with automatic fallback
        let response;
        let actualModel = strategy.model;
        const startTime = Date.now();

        try {
            response = await anthropic.messages.create({
                model: strategy.model,
                max_tokens: options.max_tokens || strategy.maxTokens,
                temperature: options.temperature !== undefined ? options.temperature : strategy.temperature,
                system: tool.prompt_system,
                messages: messages,
                stream: stream
            });

            // Track AI cost (non-streaming only)
            if (!stream && options.user_id) {
                await AICostTracker.track({
                    userId: options.user_id,
                    clientId: options.client_id || null,
                    projectId: tool.id,
                    moduleSlug: 'prompt-machine',
                    modelName: strategy.model,
                    provider: 'anthropic',
                    inputTokens: response.usage?.input_tokens || 0,
                    outputTokens: response.usage?.output_tokens || 0,
                    cacheCreationTokens: response.usage?.cache_creation_input_tokens || 0,
                    cacheReadTokens: response.usage?.cache_read_input_tokens || 0,
                    latencyMs: Date.now() - startTime,
                    cacheHit: (response.usage?.cache_read_input_tokens || 0) > 0,
                    wasAutoRouted: strategy.routerSelected || false,
                    requestId: response.id || null,
                    endpoint: 'executeTool',
                    metadata: {
                        tool_name: tool.name,
                        tier: strategy.tier,
                        model_selected: strategy.model
                    }
                });
            }
        } catch (modelError) {
            // Check if error is due to model not found
            if (modelError.status === 404 || modelError.error?.type === 'not_found_error') {
                logger.warn(`Model ${strategy.model} not available, falling back to ${speedOptimizer.getFallbackModel()}`);

                // Mark model as failed
                speedOptimizer.markModelFailed(strategy.model);

                // Retry with fallback model
                actualModel = speedOptimizer.getFallbackModel();
                const fallbackStartTime = Date.now();

                response = await anthropic.messages.create({
                    model: actualModel,
                    max_tokens: options.max_tokens || strategy.maxTokens,
                    temperature: options.temperature !== undefined ? options.temperature : strategy.temperature,
                    system: tool.prompt_system,
                    messages: messages,
                    stream: stream
                });

                // Track AI cost for fallback (non-streaming only)
                if (!stream && options.user_id) {
                    await AICostTracker.track({
                        userId: options.user_id,
                        clientId: options.client_id || null,
                        projectId: tool.id,
                        moduleSlug: 'prompt-machine',
                        modelName: actualModel,
                        provider: 'anthropic',
                        inputTokens: response.usage?.input_tokens || 0,
                        outputTokens: response.usage?.output_tokens || 0,
                        cacheCreationTokens: response.usage?.cache_creation_input_tokens || 0,
                        cacheReadTokens: response.usage?.cache_read_input_tokens || 0,
                        latencyMs: Date.now() - fallbackStartTime,
                        cacheHit: (response.usage?.cache_read_input_tokens || 0) > 0,
                        wasAutoRouted: true, // Fallback is auto-routed
                        requestId: response.id || null,
                        endpoint: 'executeTool-fallback',
                        metadata: {
                            tool_name: tool.name,
                            tier: strategy.tier,
                            original_model: strategy.model,
                            fallback_model: actualModel,
                            was_fallback: true
                        }
                    });
                }

                logger.info(`Successfully executed with fallback model: ${actualModel}`);
            } else {
                // Re-throw other errors
                throw modelError;
            }
        }

        if (stream) {
            // Return stream for real-time responses
            return response;
        }

        const result = response.content[0].text;

        // Track usage with actual model used and optimization metadata
        await db.trackEvent({
            project_id: tool.id,
            user_id: options.user_id,
            event_type: 'tool_execution',
            event_category: 'ai',
            event_action: 'execute',
            event_value: response.usage?.total_tokens || 0,
            metadata: {
                model: actualModel,
                model_tier: strategy.tier,
                requested_model: strategy.model,
                used_fallback: actualModel !== strategy.model,
                tokens: response.usage,
                cost: calculateCost(response.usage),
                complexity: strategy.complexity,
                optimized: true
            }
        });

        // Update tool usage count
        await query(
            'UPDATE projects SET usage_count = usage_count + 1 WHERE id = $1',
            [tool.id]
        );

        // Log AI usage with actual model
        logAI('execute_tool', actualModel, response.usage?.total_tokens || 0,
              calculateCost(response.usage), {
                  tool_id: tool.id,
                  tool_name: tool.name,
                  tier: strategy.tier,
                  complexity: strategy.complexity,
                  used_fallback: actualModel !== strategy.model
              });

        // Log model usage for model router analytics
        if (strategy.routerSelected && options.user_id) {
            try {
                await modelRouter.logModelUsage({
                    userId: options.user_id,
                    projectId: tool.id,
                    modelName: actualModel,
                    inputTokens: response.usage?.input_tokens || 0,
                    outputTokens: response.usage?.output_tokens || 0,
                    totalTokens: response.usage?.total_tokens || 0,
                    costUsd: calculateCost(response.usage),
                    speedTier: strategy.tier,
                    success: true
                });
            } catch (logError) {
                logger.warn('Failed to log model usage:', logError);
            }
        }

        return {
            result,
            usage: response.usage,
            model: actualModel,
            tier: strategy.tier,
            used_fallback: actualModel !== strategy.model,
            optimization: {
                complexity: strategy.complexity,
                estimatedCost: strategy.estimatedCost,
                estimatedSpeed: strategy.estimatedSpeed
            }
        };
        
    } catch (error) {
        logger.error('Tool execution error:', error);
        throw error;
    }
}

// Interactive prompt engineering session
async function promptEngineeringSession(context, userMessage) {
    try {
        const { session_id, tool_type, current_config = {} } = context;
        
        const systemPrompt = `You are an AI assistant helping to create a powerful AI tool on Prompt Machine. 
You're having a conversation to understand what kind of tool the user wants to build.

Current tool configuration:
${JSON.stringify(current_config, null, 2)}

Guidelines:
1. Ask clarifying questions to understand the tool's purpose
2. Suggest improvements and features
3. Help refine the prompts and fields
4. Provide examples of how the tool would work
5. Keep responses concise and actionable

When the user is satisfied, provide a final JSON configuration for the tool.`;

        const response = await anthropic.messages.create({
            model: DEFAULT_MODEL,
            max_tokens: 1024,
            temperature: 0.7,
            system: systemPrompt,
            messages: [
                {
                    role: 'user',
                    content: userMessage
                }
            ]
        });
        
        const assistantResponse = response.content[0].text;
        
        // Check if response contains a tool configuration
        let toolConfig = null;
        const jsonMatch = assistantResponse.match(/```json\n?([\s\S]*?)\n?```/);
        if (jsonMatch) {
            try {
                toolConfig = JSON.parse(jsonMatch[1]);
            } catch (e) {
                // Not a valid configuration, just conversational response
            }
        }
        
        // Log AI usage
        logAI('prompt_engineering', DEFAULT_MODEL, response.usage?.output_tokens || 0,
              calculateCost(response.usage), { session_id });
        
        return {
            response: assistantResponse,
            tool_config: toolConfig,
            session_id
        };
        
    } catch (error) {
        logger.error('Prompt engineering session error:', error);
        throw error;
    }
}

// Analyze tool performance and suggest improvements
async function analyzeTool(toolId) {
    try {
        // Get tool data and analytics
        const toolResult = await query(`
            SELECT p.*,
                   COUNT(DISTINCT ae.session_id) as total_sessions,
                   AVG(ae.event_value) as avg_tokens,
                   COUNT(ae.id) as total_executions
            FROM projects p
            LEFT JOIN analytics_events ae ON ae.project_id = p.id
                AND ae.event_type = 'tool_execution'
            WHERE p.id = $1
            GROUP BY p.id
        `, [toolId]);
        
        if (toolResult.rows.length === 0) {
            throw new Error('Tool not found');
        }
        
        const tool = toolResult.rows[0];
        
        const analysisPrompt = `Analyze this AI tool and suggest improvements:

Tool Name: ${tool.name}
Description: ${tool.description}
Category: ${tool.category}
Usage Statistics:
- Total Executions: ${tool.total_executions}
- Total Sessions: ${tool.total_sessions}
- Average Tokens: ${Math.round(tool.avg_tokens || 0)}
- User Rating: ${tool.rating || 'N/A'}

System Prompt:
${tool.prompt_system}

Template:
${tool.prompt_template}

Provide:
1. Performance assessment
2. 3-5 specific improvements
3. Optimization suggestions
4. Monetization opportunities

Format as structured JSON with sections for: assessment, improvements, optimizations, monetization.`;

        const response = await anthropic.messages.create({
            model: DEFAULT_MODEL,
            max_tokens: 2048,
            temperature: 0.5,
            system: 'You are an AI tool optimization expert. Provide actionable insights to improve AI tool performance.',
            messages: [
                {
                    role: 'user',
                    content: analysisPrompt
                }
            ]
        });
        
        const content = response.content[0].text;
        
        // Parse analysis
        let analysis;
        try {
            const jsonMatch = content.match(/```json\n?([\s\S]*?)\n?```/) || content.match(/{[\s\S]*}/);
            analysis = JSON.parse(jsonMatch[1] || jsonMatch[0]);
        } catch (parseError) {
            analysis = {
                assessment: content,
                improvements: [],
                optimizations: [],
                monetization: []
            };
        }
        
        // Log AI usage
        logAI('analyze_tool', DEFAULT_MODEL, response.usage?.output_tokens || 0,
              calculateCost(response.usage), { tool_id: toolId });
        
        return analysis;
        
    } catch (error) {
        logger.error('Tool analysis error:', error);
        throw error;
    }
}

// Calculate API cost
function calculateCost(usage) {
    if (!usage) return 0;

    // Get current model from environment
    const currentModel = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;

    // Pricing per 1000 tokens for different Claude models
    const costs = {
        // Claude 3 models
        'claude-sonnet-4-5-20250929': { input: 0.015, output: 0.075 },
        'claude-3-5-sonnet-20240620': { input: 0.003, output: 0.015 },
        'claude-3-haiku-20240307': { input: 0.00025, output: 0.00125 },
        'claude-3-5-sonnet-20240620': { input: 0.003, output: 0.015 },
        'claude-3-5-sonnet-20240620': { input: 0.003, output: 0.015 },
        'claude-3-5-haiku-20241022': { input: 0.0008, output: 0.004 },
        'claude-3-7-sonnet-20250219': { input: 0.003, output: 0.015 },
        // Claude 4 models
        'claude-sonnet-4-20250514': { input: 0.003, output: 0.015 },
        'claude-sonnet-4-5-20250929': { input: 0.003, output: 0.015 },
        'claude-opus-4-20250514': { input: 0.015, output: 0.075 },
        'claude-opus-4-1-20250805': { input: 0.015, output: 0.075 },
        'claude-haiku-4-5-20251001': { input: 0.0008, output: 0.004 }
    };

    // Default to Sonnet pricing if model not found
    const modelCosts = costs[currentModel] || { input: 0.003, output: 0.015 };

    const inputCost = (usage.input_tokens / 1000) * modelCosts.input;
    const outputCost = (usage.output_tokens / 1000) * modelCosts.output;

    return inputCost + outputCost;
}

// Validate AI configuration
function validateAIConfig() {
    if (!process.env.ANTHROPIC_API_KEY) {
        logger.warn('Anthropic API key not configured - AI features will be limited');
        return false;
    }
    return true;
}

// Get AI usage statistics
async function getAIUsageStats(userId = null, period = '30d') {
    try {
        let sqlQuery = `
            SELECT
                COUNT(*) as total_requests,
                SUM((metadata->>'tokens')::int) as total_tokens,
                SUM((metadata->>'cost')::float) as total_cost,
                AVG((metadata->>'tokens')::int) as avg_tokens_per_request
            FROM analytics_events
            WHERE event_category = 'ai'
            AND created_at >= CURRENT_DATE - INTERVAL '${period}'
        `;

        const params = [];
        if (userId) {
            sqlQuery += ' AND user_id = $1';
            params.push(userId);
        }

        const result = await query(sqlQuery, params);
        
        return result.rows[0];
        
    } catch (error) {
        logger.error('AI usage stats error:', error);
        return {
            total_requests: 0,
            total_tokens: 0,
            total_cost: 0,
            avg_tokens_per_request: 0
        };
    }
}

module.exports = {
    generateToolFromAI,
    optimizePrompt,
    suggestFields,
    executeTool,
    promptEngineeringSession,
    analyzeTool,
    validateAIConfig,
    getAIUsageStats,
    calculateCost,
    getEffectiveAISettings
};
