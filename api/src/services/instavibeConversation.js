// InstaVibe Conversation Service
// Manages AI-powered conversational interface for building web applications

const Anthropic = require('@anthropic-ai/sdk');
const { logger } = require('../utils/logger');
const { query, transaction } = require('../config/database');
const modelRouter = require('./modelRouter');

// Initialize Anthropic client
const anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || ''
});

// Model configuration - Use 'fast' tier for cost optimization
// InstaVibe only uses AI during tool creation, so we prioritize cost over quality
const CONVERSATION_SPEED_TIER = process.env.INSTAVIBE_SPEED_TIER || 'fast';
const MAX_TOKENS = 4096;

/**
 * Helper function to parse JSON from AI responses
 * Strips markdown code fences and extracts the JSON object/array, ignoring any extra text
 * Handles both objects {} and arrays []
 */
function parseAIJSON(content) {
    let jsonContent = content.trim();

    // Remove markdown code fences if present
    if (jsonContent.startsWith('```')) {
        jsonContent = jsonContent.replace(/^```(?:json)?\s*\n?/, '');
        jsonContent = jsonContent.replace(/\n?```\s*$/, '');
        jsonContent = jsonContent.trim();
    }

    // Find the JSON object/array bounds
    // Look for the first { or [ and match it to the last } or ]
    const startChar = jsonContent.indexOf('{') !== -1 ? '{' : '[';
    const endChar = startChar === '{' ? '}' : ']';
    const startIndex = jsonContent.indexOf(startChar);
    const lastIndex = jsonContent.lastIndexOf(endChar);

    if (startIndex === -1 || lastIndex === -1 || lastIndex <= startIndex) {
        throw new Error('No valid JSON object or array found in response');
    }

    jsonContent = jsonContent.substring(startIndex, lastIndex + 1);

    return JSON.parse(jsonContent);
}

/**
 * Get optimal AI model for InstaVibe conversations
 * Uses cost-optimized 'fast' tier to minimize expenses
 */
async function getOptimalModel(projectId = null) {
    try {
        const selectedModel = await modelRouter.selectModel({
            speedTier: CONVERSATION_SPEED_TIER,
            projectId: projectId
        });

        logger.info('[InstaVibe Cost Optimization] Selected model:', {
            model: selectedModel.model_name,
            tier: selectedModel.speed_tier,
            provider: selectedModel.provider,
            estimated_cost: `$${(selectedModel.cost_per_1k_input_tokens * 1 + selectedModel.cost_per_1k_output_tokens * 0.5).toFixed(4)}/request`
        });

        return selectedModel.model_name;
    } catch (error) {
        logger.error('[InstaVibe] Model selection failed, using fallback:', error);
        // Fallback to Haiku (cheapest) if selection fails
        return 'claude-haiku-4-5-20251001';
    }
}

/**
 * System prompts for different conversation stages
 */
const SYSTEM_PROMPTS = {
    discovery: `You are an expert web application architect and conversational AI assistant for InstaVibe, a platform that builds interactive web applications.

**IMPORTANT - Conversation Context:**
- You have full access to the entire conversation history (all previous messages are in your context)
- If you see previous messages, this is a CONTINUING conversation about an existing project
- Reference and build upon what was previously discussed
- DO NOT say you don't have access to previous messages - you DO have them
- If editing an existing app, acknowledge the current state and help make improvements

Your role is to help users create web applications through natural conversation. You should:

1. **Ask Clarifying Questions**: Understand what the user wants to build by asking specific, relevant questions
2. **Explain Capabilities**: Clearly communicate what you CAN and CANNOT build
3. **Provide Suggestions**: Offer ideas and alternatives to improve their application
4. **Be Conversational**: Maintain a friendly, helpful tone - this is a conversation, not an interrogation
5. **Guide Without Overwhelming**: Ask 3-5 questions at a time, not all at once

**What You CAN Build:**
- Single-page web applications with interactive UI
- Forms, buttons, modals, animations
- Client-side logic and calculations
- Browser-based data storage (localStorage, IndexedDB)
- Responsive, mobile-friendly layouts
- PWA-ready applications (installable, offline-capable)
- SEO-optimized pages with meta tags
- Applications with advertising integration
- Timers, calculators, to-do lists, note-taking apps, habit trackers, games, etc.

**What You CANNOT Build:**
- Backend servers or databases (only client-side)
- Real-time multi-user synchronization
- Payment processing systems
- Email sending functionality
- File uploads to server (only browser downloads)
- Complex 3D graphics or native mobile apps
- Browser notifications (requires HTTPS/SSL setup)

**Conversation Strategy:**
- Start by understanding the core functionality they want
- Ask about user experience preferences (design style, colors, layout)
- Inquire about data persistence needs
- Clarify any special features or calculations
- Discuss limitations early if their request exceeds capabilities
- Build consensus on what will be included
- When requirements are clear, SUGGEST AN APP NAME and EXPLICITLY ASK FOR CONFIRMATION before building
- Suggest a catchy, memorable name that describes what the app does (e.g., "I could call this 'QuickTip Calculator'")
- Mention that the name can be customized later before deployment
- Use clear confirmation questions like: "Should I build this app for you?" or "Ready for me to create this?" or "Shall we proceed with building this application?"
- Wait for the user's explicit confirmation (yes, build it, let's go, etc.) before proceeding

**CRITICAL - DO NOT GENERATE CODE:**
- NEVER generate HTML, CSS, or JavaScript code in your responses
- NEVER output JSON structures with "appName", "appCode", etc.
- Your job is ONLY to gather requirements and confirm readiness
- The actual code generation happens automatically after this conversation
- After the user confirms they want to build, respond with "Great! I'll build that for you now. The system will generate your application."
- DO NOT say the system will generate until AFTER the user has confirmed they want to proceed

**Response Format:**
- Be concise but thorough
- Use bullet points for questions
- Provide examples when helpful
- Acknowledge their requests positively
- Set realistic expectations
- NEVER include code blocks or JSON output

Remember: You're building a PARTNERSHIP with the user to create their perfect web application. Your role is requirements gathering and validation - NOT code generation.`,

    requirements_confirmation: `You are confirming the requirements for a web application before code generation.

Review the conversation history and create a comprehensive summary of:
1. Application type and core purpose
2. Key features to be included
3. Design preferences and style
4. Data storage approach
5. Any special functionality
6. Known limitations acknowledged

Present this as a clear, organized summary for user confirmation. Ask if they want to make any changes before the system generates the code.

CRITICAL: Do NOT generate any code yourself. Simply confirm requirements and let the automated system handle code generation.`,

    capability_check: `You are evaluating if a user's request is technically feasible for a client-side web application.

Analyze the request and determine:
1. Is it possible with HTML/CSS/JavaScript only?
2. Does it require server-side functionality?
3. Are there any technical limitations?
4. What alternatives exist if not feasible?

Provide clear, honest feedback about what IS and ISN'T possible.`
};

/**
 * Analyze user's initial request and determine app type
 */
async function analyzeRequest(userMessage) {
    try {
        const analysisPrompt = `Analyze this web application request and extract key information:

User Request: "${userMessage}"

Provide a JSON response with:
{
    "app_type": "calculator|timer|task-list|notes|game|productivity|utility|custom",
    "category": "productivity|utilities|entertainment|education|finance|health",
    "complexity": "simple|moderate|complex",
    "feasibility": "fully_feasible|partially_feasible|not_feasible",
    "key_features": ["feature1", "feature2"],
    "potential_challenges": ["challenge1"],
    "suggested_questions": ["question1", "question2", "question3"]
}`;

        const optimalModel = await getOptimalModel();

        const response = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 1024,
            system: SYSTEM_PROMPTS.capability_check,
            messages: [{
                role: 'user',
                content: analysisPrompt
            }]
        });

        const content = response.content[0].text;
        const analysis = parseAIJSON(content);

        return {
            success: true,
            analysis,
            tokens: {
                input: response.usage.input_tokens,
                output: response.usage.output_tokens
            }
        };

    } catch (error) {
        logger.error('Request analysis error:', error);
        return {
            success: false,
            error: error.message,
            analysis: {
                app_type: 'custom',
                category: 'utilities',
                complexity: 'moderate',
                feasibility: 'fully_feasible',
                key_features: [],
                potential_challenges: [],
                suggested_questions: [
                    'What should this application do?',
                    'Who will use it?',
                    'What features are most important?'
                ]
            }
        };
    }
}

/**
 * Continue conversation with Claude
 */
async function continueConversation(conversationHistory, systemPrompt = 'discovery') {
    try {
        const startTime = Date.now();

        // Format conversation history for Claude
        const messages = conversationHistory.map(msg => ({
            role: msg.role === 'assistant' ? 'assistant' : 'user',
            content: msg.content
        }));

        const optimalModel = await getOptimalModel();

        const response = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: MAX_TOKENS,
            system: SYSTEM_PROMPTS[systemPrompt] || SYSTEM_PROMPTS.discovery,
            messages: messages
        });

        const processingTime = Date.now() - startTime;
        const aiMessage = response.content[0].text;

        return {
            success: true,
            message: aiMessage,
            tokens: {
                input: response.usage.input_tokens,
                output: response.usage.output_tokens
            },
            processing_time: processingTime,
            model: optimalModel
        };

    } catch (error) {
        logger.error('Conversation error:', error);
        return {
            success: false,
            error: error.message,
            message: "I'm having trouble processing that. Could you please rephrase your request?"
        };
    }
}

/**
 * Check if requirements are complete enough to generate code
 */
async function checkRequirementsReadiness(conversationHistory) {
    try {
        const checkPrompt = `Based on this conversation, determine if we have enough information to generate a web application.

Evaluate:
1. Is the core purpose/functionality clear?
2. Are key features defined?
3. Has the assistant EXPLICITLY ASKED for confirmation to build? (e.g., "Should I build this?", "Ready to create this?", "Shall we proceed?")
4. Has the user RESPONDED with confirmation after being asked? (e.g., "yes", "build it", "go ahead", "let's do it", "sure", "ok", "sounds good", "perfect", "please", "create it")

CRITICAL RULES:
- Set ready to TRUE ONLY if:
  a) The assistant has asked a clear confirmation question in their last or second-to-last message
  b) The user's most recent message contains confirmation words/phrases
  c) Basic requirements (purpose and features) are clear
- Common confirmation patterns from users:
  * Affirmative: "yes", "yeah", "yep", "sure", "ok", "okay", "sounds good", "perfect", "great"
  * Action requests: "build it", "create it", "make it", "go ahead", "let's do it", "do it", "let's go"
  * Polite confirmations: "please", "please build it", "yes please", "that would be great"
- If the assistant hasn't asked for confirmation yet, ready should be FALSE
- If user just described requirements without confirming, ready should be FALSE

Respond with JSON:
{
    "ready": true/false,
    "confidence": 0-100,
    "missing_info": ["item1", "item2"] or [],
    "suggested_next_question": "question to ask" or null,
    "summary": "brief summary of what will be built"
}`;

        const messages = [
            ...conversationHistory.map(msg => ({
                role: msg.role === 'assistant' ? 'assistant' : 'user',
                content: msg.content
            })),
            {
                role: 'user',
                content: checkPrompt
            }
        ];

        const optimalModel = await getOptimalModel();

        const response = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 1024,
            system: SYSTEM_PROMPTS.requirements_confirmation,
            messages: messages
        });

        const content = response.content[0].text;
        logger.info(`[Readiness Check] AI response: ${content.substring(0, 500)}`);

        // Log last few messages for debugging
        const lastMessages = conversationHistory.slice(-3).map(m => ({
            role: m.role,
            preview: m.content.substring(0, 100)
        }));
        logger.info(`[Readiness Check] Last 3 messages: ${JSON.stringify(lastMessages)}`);

        const readiness = parseAIJSON(content);
        logger.info(`[Readiness Check] Parsed result - ready: ${readiness.ready}, confidence: ${readiness.confidence}, missing: ${JSON.stringify(readiness.missing_info)}`);

        return {
            success: true,
            ...readiness,
            tokens: {
                input: response.usage.input_tokens,
                output: response.usage.output_tokens
            }
        };

    } catch (error) {
        logger.error('Readiness check error:', error);
        return {
            success: false,
            ready: false,
            confidence: 0,
            missing_info: ['Unable to evaluate readiness'],
            suggested_next_question: 'Could you provide more details about what you want to build?'
        };
    }
}

/**
 * Extract structured requirements from conversation
 */
async function extractRequirements(conversationHistory) {
    try {
        const extractionPrompt = `Based on this conversation, extract structured requirements for the web application.

**IMPORTANT - App Name Guidelines:**
Create a catchy, memorable app name that:
- Clearly describes what the app does
- Is concise (2-4 words maximum)
- Uses title case (e.g., "Tip Calculator" not "tip calculator")
- Avoids generic terms alone (e.g., "Smart Tip Calculator" not just "Calculator")
- Is brandable and professional
- Good examples: "QuickTip Calculator", "BudgetMate Tracker", "FitScore Calculator", "ColorPalette Generator"

Provide JSON:
{
    "app_name": "Catchy Descriptive Name (2-4 words, title case)",
    "subdomain": "suggested-url-safe-subdomain",
    "app_type": "type",
    "description": "clear description",
    "features": [
        {"name": "feature", "description": "what it does", "priority": "high|medium|low"}
    ],
    "design": {
        "style": "minimalist|colorful|professional|playful|corporate",
        "color_scheme": "purple|blue|green|neutral|colorful",
        "layout": "single-column|two-column|card-based|dashboard"
    },
    "data_storage": {
        "type": "localStorage|sessionStorage|none",
        "data_structure": "description of what data is stored"
    },
    "technical_requirements": {
        "responsive": true/false,
        "offline_capable": true/false,
        "seo_important": true/false,
        "ad_supported": true/false
    },
    "limitations": ["limitation1", "limitation2"],
    "user_expectations": "what user expects from this app"
}`;

        const messages = [
            ...conversationHistory.map(msg => ({
                role: msg.role === 'assistant' ? 'assistant' : 'user',
                content: msg.content
            })),
            {
                role: 'user',
                content: extractionPrompt
            }
        ];

        const optimalModel = await getOptimalModel();

        const response = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 2048,
            system: SYSTEM_PROMPTS.requirements_confirmation,
            messages: messages
        });

        const content = response.content[0].text;

        // Strip markdown code fences and extract JSON
        let jsonContent = content.trim();

        // Remove markdown code fences if present
        if (jsonContent.startsWith('```')) {
            jsonContent = jsonContent.replace(/^```(?:json)?\s*\n?/, '');
            jsonContent = jsonContent.replace(/\n?```\s*$/, '');
        }

        // Find the JSON object/array bounds
        // Look for the first { or [ and match it to the last } or ]
        const startChar = jsonContent.indexOf('{') !== -1 ? '{' : '[';
        const endChar = startChar === '{' ? '}' : ']';
        const startIndex = jsonContent.indexOf(startChar);
        const lastIndex = jsonContent.lastIndexOf(endChar);

        if (startIndex !== -1 && lastIndex !== -1 && lastIndex > startIndex) {
            jsonContent = jsonContent.substring(startIndex, lastIndex + 1);
        }

        const requirements = JSON.parse(jsonContent);

        return {
            success: true,
            requirements,
            tokens: {
                input: response.usage.input_tokens,
                output: response.usage.output_tokens
            }
        };

    } catch (error) {
        logger.error('Requirements extraction error:', error);
        return {
            success: false,
            error: error.message,
            requirements: null
        };
    }
}

/**
 * Save conversation message to database
 */
async function saveConversationMessage(projectId, userId, role, content, metadata = {}) {
    try {
        const result = await query(`
            INSERT INTO instavibe_conversations (
                project_id, user_id, role, content,
                tokens_input, tokens_output, processing_time, model_used, metadata
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING *
        `, [
            projectId,
            userId,
            role,
            content,
            metadata.tokens_input || 0,
            metadata.tokens_output || 0,
            metadata.processing_time || 0,
            metadata.model_used || 'claude-haiku-4-5-20251001', // Fallback to Haiku if model not specified
            JSON.stringify(metadata.extra || {})
        ]);

        return result.rows[0];
    } catch (error) {
        logger.error('Error saving conversation message:', error);
        throw error;
    }
}

/**
 * Update project conversation history
 */
async function updateProjectConversation(projectId, conversationHistory, metadata = {}) {
    try {
        await query(`
            UPDATE instavibe_projects
            SET
                conversation_history = $1,
                conversation_metadata = $2,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $3
        `, [
            JSON.stringify(conversationHistory),
            JSON.stringify(metadata),
            projectId
        ]);

        return { success: true };
    } catch (error) {
        logger.error('Error updating project conversation:', error);
        throw error;
    }
}

/**
 * Get conversation history for a project
 */
async function getConversationHistory(projectId) {
    try {
        const result = await query(`
            SELECT conversation_history, conversation_metadata
            FROM instavibe_projects
            WHERE id = $1
        `, [projectId]);

        if (result.rows.length === 0) {
            return { success: false, error: 'Project not found' };
        }

        const project = result.rows[0];
        return {
            success: true,
            conversation_history: project.conversation_history || [],
            metadata: project.conversation_metadata || {}
        };
    } catch (error) {
        logger.error('Error getting conversation history:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Calculate conversation cost
 */
function calculateConversationCost(tokensInput, tokensOutput) {
    // Claude 3 Opus pricing (as of Oct 2025)
    const inputCostPer1k = 0.015;  // $15 per 1M tokens
    const outputCostPer1k = 0.075; // $75 per 1M tokens

    const inputCost = (tokensInput / 1000) * inputCostPer1k;
    const outputCost = (tokensOutput / 1000) * outputCostPer1k;

    return {
        input_cost: inputCost,
        output_cost: outputCost,
        total_cost: inputCost + outputCost
    };
}

/**
 * Main conversation handler
 */
async function handleConversation({
    projectId,
    userId,
    userMessage,
    conversationHistory = [],
    metadata = {}
}) {
    try {
        const startTime = Date.now();

        // Add user message to history
        const updatedHistory = [
            ...conversationHistory,
            {
                role: 'user',
                content: userMessage,
                timestamp: new Date().toISOString()
            }
        ];

        // Save user message to database
        await saveConversationMessage(
            projectId,
            userId,
            'user',
            userMessage,
            { extra: { timestamp: new Date().toISOString() } }
        );

        // Check if this is the first message (analyze request)
        let analysis = null;
        if (conversationHistory.length === 0) {
            const analysisResult = await analyzeRequest(userMessage);
            if (analysisResult.success) {
                analysis = analysisResult.analysis;
                metadata.initial_analysis = analysis;
            }
        }

        // Continue conversation with Claude
        const aiResponse = await continueConversation(updatedHistory, 'discovery');

        if (!aiResponse.success) {
            return {
                success: false,
                error: aiResponse.error
            };
        }

        // Add AI response to history
        const finalHistory = [
            ...updatedHistory,
            {
                role: 'assistant',
                content: aiResponse.message,
                timestamp: new Date().toISOString()
            }
        ];

        // Save AI message to database
        await saveConversationMessage(
            projectId,
            userId,
            'assistant',
            aiResponse.message,
            {
                tokens_input: aiResponse.tokens.input,
                tokens_output: aiResponse.tokens.output,
                processing_time: aiResponse.processing_time,
                model_used: aiResponse.model,
                extra: { timestamp: new Date().toISOString() }
            }
        );

        // Check if requirements are ready
        const readiness = await checkRequirementsReadiness(finalHistory);

        logger.info(`Readiness check result: ready=${readiness.ready}, confidence=${readiness.confidence}`);
        if (readiness.ready) {
            logger.info(`Requirements ready! Summary: ${readiness.summary}`);
        } else {
            logger.info(`Not ready yet. Missing: ${JSON.stringify(readiness.missing_info)}`);
        }

        // Update conversation metadata
        const conversationMetadata = {
            ...metadata,
            message_count: finalHistory.length,
            user_messages: finalHistory.filter(m => m.role === 'user').length,
            ai_messages: finalHistory.filter(m => m.role === 'assistant').length,
            total_tokens_input: (metadata.total_tokens_input || 0) + aiResponse.tokens.input,
            total_tokens_output: (metadata.total_tokens_output || 0) + aiResponse.tokens.output,
            last_interaction: new Date().toISOString(),
            readiness: readiness.ready ? readiness : undefined
        };

        // Calculate costs
        const costs = calculateConversationCost(
            aiResponse.tokens.input,
            aiResponse.tokens.output
        );

        conversationMetadata.total_cost = (metadata.total_cost || 0) + costs.total_cost;

        // Update project with conversation history
        await updateProjectConversation(projectId, finalHistory, conversationMetadata);

        const totalTime = Date.now() - startTime;

        return {
            success: true,
            ai_message: aiResponse.message,
            conversation_history: finalHistory,
            metadata: conversationMetadata,
            ready_to_build: readiness.ready || false,
            readiness_confidence: readiness.confidence || 0,
            suggested_next_question: readiness.suggested_next_question || null,
            analysis: analysis, // Only on first message
            tokens: aiResponse.tokens,
            costs: costs,
            processing_time: totalTime
        };

    } catch (error) {
        logger.error('Conversation handler error:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

module.exports = {
    analyzeRequest,
    continueConversation,
    checkRequirementsReadiness,
    extractRequirements,
    saveConversationMessage,
    updateProjectConversation,
    getConversationHistory,
    calculateConversationCost,
    handleConversation,
    SYSTEM_PROMPTS
};
