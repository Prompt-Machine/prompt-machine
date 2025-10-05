// AI Service
// Integrates with Claude API for intelligent tool generation and assistance

const Anthropic = require('@anthropic-ai/sdk');
const { logger, logAI } = require('../utils/logger');
const { db } = require('../config/database');

// Initialize Anthropic client
const anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || ''
});

// Default model configuration
const DEFAULT_MODEL = process.env.ANTHROPIC_MODEL || 'claude-3-opus-20240229';
const MAX_TOKENS = 4096;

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
        
        // Build the prompt from template
        let prompt = tool.prompt_template;
        
        // Replace placeholders with user inputs
        Object.keys(inputs).forEach(key => {
            const regex = new RegExp(`{{${key}}}`, 'g');
            prompt = prompt.replace(regex, inputs[key] || '');
        });
        
        // Add any unfilled placeholders with empty strings
        prompt = prompt.replace(/{{[^}]+}}/g, '');
        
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
        
        // Execute with Claude
        const response = await anthropic.messages.create({
            model: DEFAULT_MODEL,
            max_tokens: max_tokens,
            temperature: options.temperature || 0.7,
            system: tool.prompt_system,
            messages: messages,
            stream: stream
        });
        
        if (stream) {
            // Return stream for real-time responses
            return response;
        }
        
        const result = response.content[0].text;
        
        // Track usage
        await db.trackEvent({
            project_id: tool.id,
            user_id: options.user_id,
            event_type: 'tool_execution',
            event_category: 'ai',
            event_action: 'execute',
            event_value: response.usage?.total_tokens || 0,
            metadata: {
                model: DEFAULT_MODEL,
                tokens: response.usage,
                cost: calculateCost(response.usage)
            }
        });
        
        // Update tool usage count
        await db.query(
            'UPDATE projects SET usage_count = usage_count + 1 WHERE id = $1',
            [tool.id]
        );
        
        // Log AI usage
        logAI('execute_tool', DEFAULT_MODEL, response.usage?.total_tokens || 0,
              calculateCost(response.usage), { tool_id: tool.id, tool_name: tool.name });
        
        return {
            result,
            usage: response.usage,
            model: DEFAULT_MODEL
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
        const toolResult = await db.query(`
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
    
    // Claude 3 Opus pricing (as of 2024)
    const inputCostPer1k = 0.015;  // $15 per 1M tokens
    const outputCostPer1k = 0.075; // $75 per 1M tokens
    
    const inputCost = (usage.input_tokens / 1000) * inputCostPer1k;
    const outputCost = (usage.output_tokens / 1000) * outputCostPer1k;
    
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
        let query = `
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
            query += ' AND user_id = $1';
            params.push(userId);
        }
        
        const result = await db.query(query, params);
        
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
    calculateCost
};
