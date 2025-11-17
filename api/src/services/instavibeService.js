// InstaVibe Service v1.0.0-beta
// AI-powered web application builder with conversational interface

const Anthropic = require('@anthropic-ai/sdk');
const { logger } = require('../utils/logger');
const { db, query, transaction } = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// Initialize Anthropic client
const anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || ''
});

const DEFAULT_MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5-20250929';
const MAX_TOKENS = 8192; // Increased for app generation

/**
 * InstaVibe Service - Conversational AI Web App Builder
 */
class InstaVibeService {
    constructor() {
        this.conversationCache = new Map();
    }

    /**
     * Start a new InstaVibe conversation
     */
    async startConversation(userId, initialRequest) {
        try {
            // Create conversation record
            const result = await query(`
                INSERT INTO instavibe_conversations
                (user_id, initial_request, status, conversation_history)
                VALUES ($1, $2, 'discovery', $3)
                RETURNING *
            `, [
                userId,
                initialRequest,
                JSON.stringify([{
                    role: 'user',
                    content: initialRequest,
                    timestamp: new Date().toISOString()
                }])
            ]);

            const conversation = result.rows[0];

            // Generate AI's first response
            const aiResponse = await this.generateDiscoveryResponse(initialRequest);

            // Update conversation with AI response
            const updatedHistory = JSON.parse(conversation.conversation_history);
            updatedHistory.push({
                role: 'assistant',
                content: aiResponse.response,
                timestamp: new Date().toISOString(),
                metadata: aiResponse.metadata
            });

            await query(`
                UPDATE instavibe_conversations
                SET conversation_history = $1,
                    app_type = $2,
                    requirements = $3,
                    total_turns = total_turns + 1,
                    tokens_used = tokens_used + $4
                WHERE id = $5
            `, [
                JSON.stringify(updatedHistory),
                aiResponse.metadata.suggestedAppType,
                JSON.stringify(aiResponse.metadata.identifiedRequirements || {}),
                aiResponse.tokensUsed || 0,
                conversation.id
            ]);

            return {
                conversationId: conversation.id,
                response: aiResponse.response,
                metadata: aiResponse.metadata,
                status: 'discovery'
            };

        } catch (error) {
            logger.error('Failed to start InstaVibe conversation:', error);
            throw error;
        }
    }

    /**
     * Continue an existing conversation
     */
    async continueConversation(conversationId, userId, userMessage) {
        try {
            // Get conversation
            const result = await query(`
                SELECT * FROM instavibe_conversations
                WHERE id = $1 AND user_id = $2
            `, [conversationId, userId]);

            if (result.rows.length === 0) {
                throw new Error('Conversation not found');
            }

            const conversation = result.rows[0];
            const history = JSON.parse(conversation.conversation_history);

            // Add user message to history
            history.push({
                role: 'user',
                content: userMessage,
                timestamp: new Date().toISOString()
            });

            // Determine next action based on conversation status
            let aiResponse;
            let newStatus = conversation.status;

            switch (conversation.status) {
                case 'discovery':
                    aiResponse = await this.handleDiscoveryPhase(history, conversation);
                    if (aiResponse.metadata.readyToConfirm) {
                        newStatus = 'confirming';
                    }
                    break;

                case 'clarifying':
                    aiResponse = await this.handleClarifyingPhase(history, conversation);
                    if (aiResponse.metadata.allClarified) {
                        newStatus = 'confirming';
                    }
                    break;

                case 'confirming':
                    if (this.isConfirmation(userMessage)) {
                        newStatus = 'generating';
                        aiResponse = await this.startGeneration(conversation);
                    } else {
                        newStatus = 'clarifying';
                        aiResponse = await this.handleClarifyingPhase(history, conversation);
                    }
                    break;

                case 'refining':
                    aiResponse = await this.handleRefinement(history, conversation, userMessage);
                    break;

                default:
                    aiResponse = {
                        response: "I'm ready to help you build a new web app. What would you like to create?",
                        metadata: {}
                    };
            }

            // Add AI response to history
            history.push({
                role: 'assistant',
                content: aiResponse.response,
                timestamp: new Date().toISOString(),
                metadata: aiResponse.metadata
            });

            // Update conversation
            await query(`
                UPDATE instavibe_conversations
                SET conversation_history = $1,
                    status = $2,
                    requirements = $3,
                    total_turns = total_turns + 1,
                    tokens_used = tokens_used + $4,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $5
            `, [
                JSON.stringify(history),
                newStatus,
                JSON.stringify({
                    ...JSON.parse(conversation.requirements),
                    ...aiResponse.metadata.requirements || {}
                }),
                aiResponse.tokensUsed || 0,
                conversationId
            ]);

            // If status is generating, actually generate the app
            if (newStatus === 'generating') {
                const generatedApp = await this.generateWebApp(conversationId, userId);
                return {
                    conversationId,
                    response: aiResponse.response,
                    metadata: aiResponse.metadata,
                    status: 'completed',
                    generatedApp
                };
            }

            return {
                conversationId,
                response: aiResponse.response,
                metadata: aiResponse.metadata,
                status: newStatus
            };

        } catch (error) {
            logger.error('Failed to continue conversation:', error);
            throw error;
        }
    }

    /**
     * Generate the initial discovery response
     */
    async generateDiscoveryResponse(initialRequest) {
        const systemPrompt = `You are InstaVibe, an AI assistant that helps users build complete web applications through conversation. You excel at:
1. Understanding user requirements through clarifying questions
2. Explaining what's possible with browser-based web apps
3. Suggesting features that would enhance the app
4. Being honest about limitations (no backend, no databases, client-side only)

Your goal is to have a natural conversation to fully understand what the user wants to build before generating code.`;

        const prompt = `A user wants to build a web application. They said: "${initialRequest}"

Please:
1. Acknowledge their request enthusiastically
2. Identify the type of app they want (productivity, utility, game, etc.)
3. Ask 2-3 specific clarifying questions to better understand their needs
4. Explain any limitations if relevant (e.g., "This will work in the browser only")
5. Keep your response conversational and friendly

Format your response naturally, as a conversation.`;

        try {
            const response = await anthropic.messages.create({
                model: DEFAULT_MODEL,
                max_tokens: 1024,
                temperature: 0.7,
                system: systemPrompt,
                messages: [
                    { role: 'user', content: prompt }
                ]
            });

            const content = response.content[0].text;

            // Analyze the request to extract metadata
            const metadata = this.analyzeRequest(initialRequest);

            return {
                response: content,
                metadata,
                tokensUsed: response.usage?.total_tokens || 0
            };

        } catch (error) {
            logger.error('Failed to generate discovery response:', error);
            throw error;
        }
    }

    /**
     * Handle the discovery phase of conversation
     */
    async handleDiscoveryPhase(history, conversation) {
        const systemPrompt = `You are InstaVibe, helping to build a web application. Based on the conversation so far, continue gathering requirements or move toward confirmation if you have enough information.`;

        const conversationContext = this.formatConversationHistory(history);
        const requirements = JSON.parse(conversation.requirements || '{}');

        const prompt = `Current conversation:
${conversationContext}

Requirements gathered so far:
${JSON.stringify(requirements, null, 2)}

Based on the user's latest response, either:
1. Ask follow-up questions if you need more clarity
2. Suggest additional features they might want
3. If you have enough information, summarize what you'll build and ask for confirmation

Keep the response conversational and helpful.`;

        try {
            const response = await anthropic.messages.create({
                model: DEFAULT_MODEL,
                max_tokens: 1024,
                temperature: 0.7,
                system: systemPrompt,
                messages: [
                    { role: 'user', content: prompt }
                ]
            });

            const content = response.content[0].text;

            // Check if we have enough info to proceed
            const readyToConfirm = this.checkIfReadyToConfirm(history, requirements);

            return {
                response: content,
                metadata: {
                    readyToConfirm,
                    requirements: this.extractRequirements(content, requirements)
                },
                tokensUsed: response.usage?.total_tokens || 0
            };

        } catch (error) {
            logger.error('Failed to handle discovery phase:', error);
            throw error;
        }
    }

    /**
     * Generate the complete web application
     */
    async generateWebApp(conversationId, userId) {
        try {
            // Get conversation details
            const result = await query(`
                SELECT * FROM instavibe_conversations
                WHERE id = $1 AND user_id = $2
            `, [conversationId, userId]);

            const conversation = result.rows[0];
            const requirements = JSON.parse(conversation.requirements);

            // Generate the app code
            const systemPrompt = `You are an expert web developer creating a complete, working web application. You must:
1. Generate valid HTML5 with embedded CSS and JavaScript
2. Make the app fully functional - no placeholders or TODO items
3. Use modern, clean design with responsive layout
4. Include proper error handling
5. Add comments to explain complex logic
6. Optimize for SEO with proper meta tags
7. Ensure the app works immediately when opened in a browser`;

            const prompt = `Create a complete web application based on these requirements:
${JSON.stringify(requirements, null, 2)}

Generate a SINGLE HTML file with all CSS and JavaScript embedded. The app must be:
- Fully functional and ready to use
- Mobile responsive
- Visually appealing with modern design
- Well-commented for maintenance
- Include proper meta tags for SEO

IMPORTANT: Generate the COMPLETE, WORKING code. Do not use placeholders or TODO comments.`;

            const response = await anthropic.messages.create({
                model: DEFAULT_MODEL,
                max_tokens: MAX_TOKENS,
                temperature: 0.3,
                system: systemPrompt,
                messages: [
                    { role: 'user', content: prompt }
                ]
            });

            const generatedCode = response.content[0].text;

            // Extract and clean the HTML code
            const cleanedCode = this.extractHTMLCode(generatedCode);

            // Parse the code to separate HTML, CSS, and JS
            const { html, css, javascript } = this.parseGeneratedCode(cleanedCode);

            // Create the app record
            const appResult = await query(`
                INSERT INTO instavibe_apps (
                    conversation_id,
                    user_id,
                    app_name,
                    app_slug,
                    app_type,
                    description,
                    generated_html,
                    generated_css,
                    generated_js,
                    combined_code,
                    capabilities,
                    browser_apis,
                    seo_metadata
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
                RETURNING *
            `, [
                conversationId,
                userId,
                requirements.appName || 'My Web App',
                this.generateSlug(requirements.appName || 'my-web-app'),
                conversation.app_type || 'utility',
                requirements.description || 'A web application built with InstaVibe',
                html,
                css,
                javascript,
                cleanedCode,
                JSON.stringify(this.identifyCapabilities(cleanedCode)),
                this.identifyBrowserAPIs(cleanedCode),
                JSON.stringify(this.generateSEOMetadata(requirements))
            ]);

            // Update conversation status
            await query(`
                UPDATE instavibe_conversations
                SET status = 'completed',
                    project_id = $1,
                    completed_at = CURRENT_TIMESTAMP
                WHERE id = $2
            `, [appResult.rows[0].id, conversationId]);

            return {
                appId: appResult.rows[0].id,
                code: cleanedCode,
                metadata: {
                    name: appResult.rows[0].app_name,
                    type: appResult.rows[0].app_type,
                    capabilities: JSON.parse(appResult.rows[0].capabilities)
                }
            };

        } catch (error) {
            logger.error('Failed to generate web app:', error);
            throw error;
        }
    }

    /**
     * Deploy an InstaVibe app to a subdomain
     */
    async deployApp(appId, userId) {
        try {
            // Get app details
            const appResult = await query(`
                SELECT * FROM instavibe_apps
                WHERE id = $1 AND user_id = $2
            `, [appId, userId]);

            if (appResult.rows.length === 0) {
                throw new Error('App not found');
            }

            const app = appResult.rows[0];

            // Create a project entry for deployment
            const projectResult = await transaction(async (client) => {
                // Create project
                const project = await client.query(`
                    INSERT INTO projects (
                        user_id,
                        name,
                        slug,
                        description,
                        category,
                        metadata,
                        instavibe_version,
                        instavibe_metadata,
                        generated_code,
                        is_public,
                        is_published
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
                    RETURNING *
                `, [
                    userId,
                    app.app_name,
                    app.app_slug,
                    app.description,
                    'InstaVibe App',
                    JSON.stringify({ source: 'instavibe' }),
                    '1.0.0-beta',
                    JSON.stringify({
                        appId: app.id,
                        appType: app.app_type,
                        capabilities: app.capabilities
                    }),
                    app.combined_code,
                    app.is_public,
                    true
                ]);

                // Create deployment
                const deployment = await client.query(`
                    INSERT INTO deployments (
                        project_id,
                        version,
                        subdomain,
                        status,
                        configuration
                    ) VALUES ($1, $2, $3, $4, $5)
                    RETURNING *
                `, [
                    project.rows[0].id,
                    '1.0.0',
                    app.app_slug,
                    'active',
                    JSON.stringify({
                        instavibe: true,
                        adPlacements: app.ad_placements
                    })
                ]);

                // Update app with deployment info
                await client.query(`
                    UPDATE instavibe_apps
                    SET project_id = $1,
                        deployment_id = $2,
                        preview_url = $3,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = $4
                `, [
                    project.rows[0].id,
                    deployment.rows[0].id,
                    `https://${app.app_slug}.tool.prompt-machine.com`,
                    app.id
                ]);

                return {
                    project: project.rows[0],
                    deployment: deployment.rows[0]
                };
            });

            return {
                success: true,
                projectId: projectResult.project.id,
                deploymentId: projectResult.deployment.id,
                url: `https://${app.app_slug}.tool.prompt-machine.com`
            };

        } catch (error) {
            logger.error('Failed to deploy InstaVibe app:', error);
            throw error;
        }
    }

    /**
     * Get user's InstaVibe apps
     */
    async getUserApps(userId, options = {}) {
        const { limit = 50, offset = 0, includePrivate = true } = options;

        try {
            let query = `
                SELECT
                    a.*,
                    c.status as conversation_status,
                    c.total_turns,
                    c.created_at as conversation_started,
                    d.subdomain,
                    d.status as deployment_status
                FROM instavibe_apps a
                LEFT JOIN instavibe_conversations c ON a.conversation_id = c.id
                LEFT JOIN deployments d ON a.deployment_id = d.id
                WHERE a.user_id = $1
            `;

            const params = [userId];

            if (!includePrivate) {
                query += ' AND a.is_public = TRUE';
            }

            query += ' ORDER BY a.created_at DESC LIMIT $2 OFFSET $3';
            params.push(limit, offset);

            const result = await query(query, params);

            return result.rows;

        } catch (error) {
            logger.error('Failed to get user apps:', error);
            throw error;
        }
    }

    /**
     * Get public InstaVibe gallery
     */
    async getPublicGallery(options = {}) {
        const {
            limit = 50,
            offset = 0,
            appType = null,
            sortBy = 'popular' // 'popular', 'recent', 'rated'
        } = options;

        try {
            let queryStr = `
                SELECT
                    a.*,
                    u.first_name,
                    u.last_name,
                    u.avatar_url,
                    COUNT(DISTINCT aa.id) as total_views
                FROM instavibe_apps a
                JOIN users u ON a.user_id = u.id
                LEFT JOIN instavibe_analytics aa ON a.id = aa.app_id
                WHERE a.is_public = TRUE
            `;

            const params = [];

            if (appType) {
                params.push(appType);
                queryStr += ` AND a.app_type = $${params.length}`;
            }

            queryStr += ' GROUP BY a.id, u.id';

            // Add sorting
            switch (sortBy) {
                case 'popular':
                    queryStr += ' ORDER BY a.view_count DESC';
                    break;
                case 'rated':
                    queryStr += ' ORDER BY a.rating DESC NULLS LAST';
                    break;
                case 'recent':
                default:
                    queryStr += ' ORDER BY a.created_at DESC';
            }

            params.push(limit, offset);
            queryStr += ` LIMIT $${params.length - 1} OFFSET $${params.length}`;

            const result = await query(queryStr, params);

            return result.rows;

        } catch (error) {
            logger.error('Failed to get public gallery:', error);
            throw error;
        }
    }

    // Helper methods

    /**
     * Analyze initial request to extract app type and basic requirements
     */
    analyzeRequest(request) {
        const lowercaseRequest = request.toLowerCase();

        // Identify app type
        let suggestedAppType = 'utility';
        if (lowercaseRequest.includes('game') || lowercaseRequest.includes('play')) {
            suggestedAppType = 'game';
        } else if (lowercaseRequest.includes('calculator') || lowercaseRequest.includes('calculate')) {
            suggestedAppType = 'calculator';
        } else if (lowercaseRequest.includes('track') || lowercaseRequest.includes('manage') || lowercaseRequest.includes('todo')) {
            suggestedAppType = 'productivity';
        } else if (lowercaseRequest.includes('convert') || lowercaseRequest.includes('converter')) {
            suggestedAppType = 'converter';
        } else if (lowercaseRequest.includes('generate') || lowercaseRequest.includes('create')) {
            suggestedAppType = 'generator';
        }

        // Extract potential features
        const identifiedFeatures = [];
        const featureKeywords = {
            'save': 'local storage',
            'chart': 'data visualization',
            'graph': 'data visualization',
            'timer': 'time tracking',
            'alarm': 'notifications',
            'share': 'social sharing',
            'export': 'data export',
            'import': 'data import'
        };

        for (const [keyword, feature] of Object.entries(featureKeywords)) {
            if (lowercaseRequest.includes(keyword)) {
                identifiedFeatures.push(feature);
            }
        }

        return {
            suggestedAppType,
            identifiedRequirements: {
                initialIdea: request,
                identifiedFeatures
            }
        };
    }

    /**
     * Format conversation history for context
     */
    formatConversationHistory(history) {
        return history.map(entry => {
            const role = entry.role === 'user' ? 'User' : 'Assistant';
            return `${role}: ${entry.content}`;
        }).join('\n\n');
    }

    /**
     * Check if we have enough information to proceed
     */
    checkIfReadyToConfirm(history, requirements) {
        // Must have at least 2 turns and some core requirements
        if (history.length < 4) return false;

        const hasAppName = requirements.appName && requirements.appName.length > 0;
        const hasFeatures = requirements.features && requirements.features.length > 0;
        const hasDescription = requirements.description && requirements.description.length > 0;

        return hasAppName || (hasFeatures && hasDescription);
    }

    /**
     * Extract requirements from AI response
     */
    extractRequirements(content, existingRequirements) {
        // This would use more sophisticated NLP in production
        // For now, we'll merge with existing requirements
        return {
            ...existingRequirements,
            lastDiscussed: content.substring(0, 200)
        };
    }

    /**
     * Check if user message is a confirmation
     */
    isConfirmation(message) {
        const confirmationPhrases = [
            'yes', 'yeah', 'yep', 'sure', 'okay', 'ok', 'sounds good',
            'let\'s do it', 'go ahead', 'proceed', 'confirm', 'correct',
            'that\'s right', 'perfect', 'great', 'awesome'
        ];

        const lowercaseMessage = message.toLowerCase();
        return confirmationPhrases.some(phrase => lowercaseMessage.includes(phrase));
    }

    /**
     * Start the app generation process
     */
    async startGeneration(conversation) {
        return {
            response: "🎉 Excellent! I'll now generate your web application. This will take just a moment...\n\nI'm creating:\n- Complete HTML structure\n- Responsive CSS styling\n- Interactive JavaScript functionality\n- SEO optimization\n- Mobile-friendly design\n\nYour app will be ready in a few seconds!",
            metadata: {
                status: 'generating'
            },
            tokensUsed: 0
        };
    }

    /**
     * Extract clean HTML code from AI response
     */
    extractHTMLCode(response) {
        // Remove markdown code blocks if present
        let code = response;

        // Try to extract from code blocks
        const codeBlockMatch = response.match(/```html\n?([\s\S]*?)\n?```/);
        if (codeBlockMatch) {
            code = codeBlockMatch[1];
        }

        // Ensure we have DOCTYPE
        if (!code.includes('<!DOCTYPE')) {
            code = '<!DOCTYPE html>\n' + code;
        }

        return code.trim();
    }

    /**
     * Parse generated code to separate HTML, CSS, and JavaScript
     */
    parseGeneratedCode(code) {
        const html = code;

        // Extract CSS
        const cssMatch = code.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
        const css = cssMatch ? cssMatch[1].trim() : '';

        // Extract JavaScript
        const jsMatch = code.match(/<script[^>]*>([\s\S]*?)<\/script>/gi);
        const javascript = jsMatch ? jsMatch.map(script => {
            const match = script.match(/<script[^>]*>([\s\S]*?)<\/script>/i);
            return match ? match[1].trim() : '';
        }).join('\n\n') : '';

        return { html, css, javascript };
    }

    /**
     * Identify capabilities used in the app
     */
    identifyCapabilities(code) {
        const capabilities = {
            localStorage: code.includes('localStorage'),
            sessionStorage: code.includes('sessionStorage'),
            notifications: code.includes('Notification'),
            geolocation: code.includes('navigator.geolocation'),
            audio: code.includes('Audio') || code.includes('<audio'),
            canvas: code.includes('<canvas'),
            webgl: code.includes('WebGL'),
            workers: code.includes('Worker'),
            fetch: code.includes('fetch('),
            forms: code.includes('<form'),
            responsive: code.includes('@media') || code.includes('viewport')
        };

        return capabilities;
    }

    /**
     * Identify browser APIs used
     */
    identifyBrowserAPIs(code) {
        const apis = [];
        const apiPatterns = {
            'localStorage': /localStorage\./g,
            'sessionStorage': /sessionStorage\./g,
            'Notification API': /Notification\./g,
            'Geolocation API': /navigator\.geolocation/g,
            'Web Audio API': /AudioContext|Audio\(/g,
            'Canvas API': /<canvas|getContext/g,
            'Fetch API': /fetch\(/g,
            'Web Workers': /new Worker/g,
            'Clipboard API': /navigator\.clipboard/g,
            'Vibration API': /navigator\.vibrate/g
        };

        for (const [api, pattern] of Object.entries(apiPatterns)) {
            if (pattern.test(code)) {
                apis.push(api);
            }
        }

        return apis;
    }

    /**
     * Generate SEO metadata
     */
    generateSEOMetadata(requirements) {
        const appName = requirements.appName || 'Web App';
        const description = requirements.description || 'A web application built with InstaVibe';

        return {
            title: appName,
            description: description,
            keywords: [
                appName.toLowerCase(),
                requirements.appType || 'web app',
                ...requirements.features || []
            ].join(', '),
            ogTitle: appName,
            ogDescription: description,
            ogType: 'website',
            twitterCard: 'summary_large_image'
        };
    }

    /**
     * Generate URL-friendly slug
     */
    generateSlug(text) {
        return text
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .substring(0, 100);
    }

    /**
     * Handle refinement requests
     */
    async handleRefinement(history, conversation, userMessage) {
        // This would handle post-generation refinements
        return {
            response: "I understand you'd like to refine the app. Could you tell me specifically what you'd like to change or improve?",
            metadata: {
                refining: true
            },
            tokensUsed: 0
        };
    }

    /**
     * Handle clarifying phase
     */
    async handleClarifyingPhase(history, conversation) {
        const systemPrompt = `You are InstaVibe, continuing to clarify requirements for the web app. Be specific and helpful.`;

        const prompt = `Based on the conversation, ask any remaining clarifying questions or confirm the final requirements.`;

        try {
            const response = await anthropic.messages.create({
                model: DEFAULT_MODEL,
                max_tokens: 1024,
                temperature: 0.7,
                system: systemPrompt,
                messages: [
                    { role: 'user', content: prompt }
                ]
            });

            return {
                response: response.content[0].text,
                metadata: {
                    allClarified: history.length > 6 // Simple heuristic
                },
                tokensUsed: response.usage?.total_tokens || 0
            };

        } catch (error) {
            logger.error('Failed to handle clarifying phase:', error);
            throw error;
        }
    }
}

// Export singleton instance
module.exports = new InstaVibeService();