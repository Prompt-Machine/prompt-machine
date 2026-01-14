// ========================================
// PROMPT ENGINEER 2 v1.0.0-beta - API ROUTES
// Advanced AI Tool Builder with Enhanced Intelligence
// ========================================

const express = require('express');
const router = express.Router();
const { query, transaction } = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const Anthropic = require('@anthropic-ai/sdk');
const pe2PdfService = require('../services/pe2PdfService');
const modelRouter = require('../services/modelRouter');
const directoryService = require('../services/directoryService');
const { buildSmartRulesPrompt } = require('../services/aiSmartRules');

// Initialize Anthropic client
const anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || ''
});

// PE2 uses 'balanced' tier by default - balances quality and cost
// Can be overridden via PE2_SPEED_TIER env variable
const PE2_SPEED_TIER = process.env.PE2_SPEED_TIER || 'balanced';
const MAX_TOKENS = 8192;

/**
 * Get optimal AI model for PE2 tool generation
 * Uses 'balanced' tier by default for good quality at reasonable cost
 * PE2 generates production tools, so we prioritize quality over cost
 */
async function getOptimalModel(projectId = null) {
    try {
        const selectedModel = await modelRouter.selectModel({
            speedTier: PE2_SPEED_TIER,
            projectId: projectId
        });

        logger.info('[PE2 Cost Optimization] Selected model:', {
            model: selectedModel.model_name,
            tier: selectedModel.speed_tier,
            provider: selectedModel.provider,
            estimated_cost: `$${(selectedModel.cost_per_1k_input_tokens * 8 + selectedModel.cost_per_1k_output_tokens * 2).toFixed(4)}/generation`,
            project_id: projectId
        });

        return selectedModel.model_name;
    } catch (error) {
        logger.error('[PE2] Model selection failed, using fallback:', error);
        // Fallback to Sonnet 4.5 for quality
        return 'claude-sonnet-4-5-20250929';
    }
}

// ========================================
// UTILITY FUNCTIONS
// ========================================

/**
 * Parse JSON from AI response with robust error handling
 */
function parseAIJSON(text) {
    // Extract JSON with better cleaning
    let jsonMatch = text.match(/```json\s*(\{[\s\S]*?\})\s*```/) ||
                    text.match(/\{[\s\S]*\}/);

    if (!jsonMatch) {
        logger.error('No JSON found in AI response:', text.substring(0, 200));
        throw new Error('Failed to extract JSON from AI response');
    }

    // Get the JSON string (handle both regex capture groups)
    let jsonString = jsonMatch[1] || jsonMatch[0];

    // Clean up the JSON string while preserving valid escape sequences
    // Step 1: Temporarily protect valid \n, \r, \t escapes in JSON strings
    jsonString = jsonString
        .replace(/\\n/g, '___NEWLINE___')
        .replace(/\\r/g, '___RETURN___')
        .replace(/\\t/g, '___TAB___');

    // Step 2: Remove invalid control characters and actual newlines (which are invalid in JSON)
    jsonString = jsonString
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
        .replace(/\n/g, ' ')
        .replace(/\r/g, '')
        .replace(/\t/g, ' ');

    // Step 3: Restore the valid escape sequences
    jsonString = jsonString
        .replace(/___NEWLINE___/g, '\\n')
        .replace(/___RETURN___/g, '\\r')
        .replace(/___TAB___/g, '\\t')
        .trim();

    try {
        return JSON.parse(jsonString);
    } catch (parseError) {
        logger.error('JSON parse error:', parseError.message);
        logger.error('Attempted to parse:', jsonString.substring(0, 500));
        throw new Error('Invalid JSON in AI response: ' + parseError.message);
    }
}

/**
 * Generate a unique slug from a name
 */
function generateSlug(name) {
    return name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        + '-' + Math.random().toString(36).substring(2, 8);
}

/**
 * Estimate token usage and cost for a prompt configuration
 */
function estimateUsage(systemPrompt, executionTemplate, avgFieldValues = 100) {
    const systemTokens = Math.ceil(systemPrompt.length / 4);
    const templateTokens = Math.ceil(executionTemplate.length / 4);
    const fieldTokens = avgFieldValues;
    const estimatedOutputTokens = 1000; // Conservative estimate

    const totalInputTokens = systemTokens + templateTokens + fieldTokens;
    const totalOutputTokens = estimatedOutputTokens;

    // Claude Sonnet pricing (as of 2025)
    const inputCostPer1k = 0.003;
    const outputCostPer1k = 0.015;

    const costPerRun = (
        (totalInputTokens / 1000) * inputCostPer1k +
        (totalOutputTokens / 1000) * outputCostPer1k
    );

    return {
        estimatedTokensPerRun: totalInputTokens + totalOutputTokens,
        estimatedCostPerRun: costPerRun,
        estimatedResponseTimeSeconds: 3.5 // Average response time
    };
}

// ========================================
// PROJECT MANAGEMENT
// ========================================

/**
 * GET /api/pe2/projects
 * List all projects for current user
 */
router.get('/projects', authenticate, async (req, res) => {
    try {
        const result = await query(
            `SELECT p.*,
                    COUNT(DISTINCT f.id) as field_count,
                    COUNT(DISTINCT tr.id) as test_run_count,
                    COUNT(DISTINCT CASE WHEN d.status = 'active' THEN pd.id END) as active_deployments,
                    (SELECT d2.subdomain
                     FROM pe2_deployments pd2
                     JOIN deployments d2 ON pd2.deployment_id = d2.id
                     WHERE pd2.project_id = p.id AND d2.status = 'active'
                     ORDER BY d2.created_at DESC
                     LIMIT 1) as deployment_subdomain
             FROM pe2_projects p
             LEFT JOIN pe2_fields f ON f.project_id = p.id
             LEFT JOIN pe2_test_runs tr ON tr.project_id = p.id
             LEFT JOIN pe2_deployments pd ON pd.project_id = p.id
             LEFT JOIN deployments d ON pd.deployment_id = d.id
             WHERE p.user_id = $1
             GROUP BY p.id
             ORDER BY p.updated_at DESC`,
            [req.user.id]
        );

        res.json({
            success: true,
            data: {
                projects: result.rows,
                total: result.rows.length
            }
        });
    } catch (error) {
        logger.error('Error fetching PE2 projects:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch projects',
            message: error.message
        });
    }
});

/**
 * GET /api/pe2/projects/:id
 * Get single project with all details
 */
router.get('/projects/:id', authenticate, async (req, res) => {
    try {
        const projectId = parseInt(req.params.id);

        // Get project
        const projectResult = await query(
            'SELECT * FROM pe2_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        const project = projectResult.rows[0];

        // Get fields with choices
        const fieldsResult = await query(
            `SELECT f.*,
                    json_agg(
                        json_build_object(
                            'id', fc.id,
                            'value', fc.choice_value,
                            'label', fc.choice_label,
                            'order', fc.choice_order,
                            'isDefault', fc.is_default
                        ) ORDER BY fc.choice_order
                    ) FILTER (WHERE fc.id IS NOT NULL) as choices
             FROM pe2_fields f
             LEFT JOIN pe2_field_choices fc ON fc.field_id = f.id
             WHERE f.project_id = $1
             GROUP BY f.id
             ORDER BY f.step_number, f.field_order`,
            [projectId]
        );

        // Get AI chat history
        const chatResult = await query(
            `SELECT * FROM pe2_ai_chat_log
             WHERE project_id = $1
             ORDER BY created_at ASC
             LIMIT 100`,
            [projectId]
        );

        // Get latest test runs
        const testRunsResult = await query(
            `SELECT * FROM pe2_test_runs
             WHERE project_id = $1
             ORDER BY created_at DESC
             LIMIT 10`,
            [projectId]
        );

        res.json({
            success: true,
            data: {
                project,
                fields: fieldsResult.rows,
                chatHistory: chatResult.rows,
                recentTests: testRunsResult.rows
            }
        });
    } catch (error) {
        logger.error('Error fetching PE2 project:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch project',
            message: error.message
        });
    }
});

/**
 * DELETE /api/pe2/projects/:id
 * Delete a project and all associated resources
 */
router.delete('/projects/:id', authenticate, async (req, res) => {
    const fs = require('fs').promises;
    const path = require('path');

    try {
        const projectId = parseInt(req.params.id);

        // Verify ownership and get project details
        const projectResult = await query(
            'SELECT * FROM pe2_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        // Get all deployments for this project
        const deploymentsResult = await query(`
            SELECT d.id, d.subdomain
            FROM pe2_deployments pd
            JOIN deployments d ON pd.deployment_id = d.id
            WHERE pd.project_id = $1
        `, [projectId]);

        // Delete deployed files for each deployment
        const deploymentsDir = process.env.DEPLOYMENTS_DIR || path.join(__dirname, '../../../deployed-tools');
        for (const deployment of deploymentsResult.rows) {
            if (deployment.subdomain) {
                const deploymentPath = path.join(deploymentsDir, deployment.subdomain);
                try {
                    await fs.rm(deploymentPath, { recursive: true, force: true });
                    logger.info(`Deleted deployment files: ${deploymentPath}`);
                } catch (fileError) {
                    logger.error(`Failed to delete deployment files for ${deployment.subdomain}:`, fileError);
                    // Continue even if file deletion fails
                }
            }
        }

        // Delete deployment records and directory entries
        for (const deployment of deploymentsResult.rows) {
            // Remove from public directory
            try {
                await directoryService.removeFromDirectory('tool', deployment.id);
                logger.info(`Removed from public directory: ${deployment.id}`);
            } catch (dirError) {
                logger.warn('Failed to remove from directory:', dirError.message);
            }

            await query('DELETE FROM deployments WHERE id = $1', [deployment.id]);
        }

        // Delete project (CASCADE will handle pe2_fields, pe2_deployments, etc.)
        await query(
            'DELETE FROM pe2_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        logger.info(`PE2 project deleted with all resources: ${projectId}`, {
            userId: req.user.id,
            projectId,
            deploymentsDeleted: deploymentsResult.rows.length
        });

        res.json({
            success: true,
            message: 'Project and all associated resources deleted successfully',
            details: {
                deploymentsDeleted: deploymentsResult.rows.length
            }
        });
    } catch (error) {
        logger.error('Error deleting PE2 project:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete project',
            message: error.message
        });
    }
});

// ========================================
// AI ANALYSIS & GENERATION
// ========================================

/**
 * POST /api/pe2/analyze
 * Initial AI analysis of tool requirements
 */
router.post('/analyze', authenticate, async (req, res) => {
    try {
        const { description, targetAudience = 'general' } = req.body;

        if (!description || description.trim().length < 10) {
            return res.status(400).json({
                success: false,
                error: 'Please provide a detailed description (at least 10 characters)'
            });
        }

        // Get smart rules for field intelligence
        const smartRules = buildSmartRulesPrompt();

        const analysisPrompt = `You are an expert AI tool architect. Analyze this tool request and provide a comprehensive analysis.

Tool Description: "${description}"
Target Audience: ${targetAudience}

${smartRules}

Provide your analysis in JSON format with these sections:

{
  "toolType": "generator|analyzer|assistant|calculator|converter",
  "complexity": "simple|moderate|advanced",
  "suggestedFields": [
    {
      "name": "field_name",
      "label": "Field Label",
      "type": "text|textarea|number|select|radio|checkbox|slider",
      "helpText": "Description",
      "required": true/false,
      "recommended": true/false,
      "aiGenerated": true,
      "choices": ["option1", "option2"] // for select/radio/checkbox
    }
  ],
  "outputStyle": "concise|detailed|creative|professional",
  "estimatedResponseLength": "short|medium|long",
  "additionalFeatures": [
    "suggestion for enhancement 1",
    "suggestion for enhancement 2"
  ],
  "systemPromptSuggestion": "Suggested system prompt foundation",
  "executionTemplateSuggestion": "Suggested execution template"
}

Be thoughtful and specific. Consider what fields would actually make this tool useful.`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 4096,
            messages: [{
                role: 'user',
                content: analysisPrompt
            }]
        });

        const analysisText = message.content[0].text;
        const analysis = parseAIJSON(analysisText);

        res.json({
            success: true,
            data: { analysis },
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error in PE2 analysis:', error);
        res.status(500).json({
            success: false,
            error: 'Analysis failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2/chat
 * AI chat collaboration for tool building
 */
router.post('/chat', authenticate, async (req, res) => {
    try {
        const {
            projectId,
            toolName,
            toolDescription,
            currentFields = [],
            message: userMessage,
            chatHistory = []
        } = req.body;

        if (!userMessage || userMessage.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Message is required'
            });
        }

        // Build context from current tool state
        let projectContext = '';
        if (toolName || toolDescription || currentFields.length > 0) {
            projectContext = `\n\nCurrent Tool Being Built:
Name: ${toolName || 'Untitled'}
Description: ${toolDescription || 'No description yet'}
Current Fields (${currentFields.length}):
${JSON.stringify(currentFields, null, 2)}`;
        }

        // Get smart rules for field intelligence
        const smartRules = buildSmartRulesPrompt();

        // Build conversation with context
        const systemMessage = `You are an expert AI tool builder assistant helping users create AI-powered tools.

Your goal: Help refine fields and tool configuration through natural conversation.

Guidelines:
- Be conversational and helpful
- Understand context about their current fields
- When suggesting changes, provide ACTIONABLE suggestions in a structured format
- Explain your reasoning briefly
- Be specific with field suggestions (include name, label, type, helpText)

${smartRules}

IMPORTANT: If you want to suggest actionable changes, end your response with a JSON block:

SUGGESTIONS:
{
  "suggestions": [
    {
      "type": "add_field",
      "action": "Add 'User Age' field for demographic targeting",
      "field": {
        "name": "user_age",
        "label": "User Age",
        "type": "number",
        "helpText": "Target audience age",
        "required": false
      }
    },
    {
      "type": "modify_field",
      "action": "Make email field required",
      "fieldName": "user_email",
      "updates": {
        "required": true,
        "helpText": "Required for sending results"
      }
    },
    {
      "type": "remove_field",
      "action": "Remove duplicate location field",
      "fieldName": "user_location_2"
    }
  ]
}

Types: add_field, modify_field, remove_field
${projectContext}`;

        // Build messages array
        const messages = [
            ...chatHistory.map(msg => ({
                role: msg.role,
                content: msg.content
            })),
            {
                role: 'user',
                content: userMessage
            }
        ];

        const optimalModel = await getOptimalModel(projectId);
        const response = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 2048,
            system: systemMessage,
            messages
        });

        const aiResponse = response.content[0].text;

        // Parse suggestions if present
        let suggestions = null;
        const suggestionsMatch = aiResponse.match(/SUGGESTIONS:\s*(\{[\s\S]*?\})\s*$/);
        let cleanResponse = aiResponse;

        if (suggestionsMatch) {
            try {
                const suggestionsData = parseAIJSON(suggestionsMatch[1]);
                suggestions = suggestionsData.suggestions || [];
                // Remove suggestions block from visible response
                cleanResponse = aiResponse.replace(/SUGGESTIONS:[\s\S]*$/, '').trim();
            } catch (parseError) {
                logger.error('Failed to parse chat suggestions:', parseError);
            }
        }

        // Save to chat log if project exists
        if (projectId) {
            await query(
                `INSERT INTO pe2_ai_chat_log
                 (project_id, user_id, message_type, message_content)
                 VALUES ($1, $2, 'user', $3), ($1, $2, 'assistant', $4)`,
                [projectId, req.user.id, userMessage, cleanResponse]
            );
        }

        res.json({
            success: true,
            data: {
                response: cleanResponse,
                suggestions,
                tokensUsed: response.usage.input_tokens + response.usage.output_tokens
            }
        });

    } catch (error) {
        logger.error('Error in PE2 chat:', error);
        res.status(500).json({
            success: false,
            error: 'Chat failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2/suggest-field-type
 * AI suggests optimal field type and configuration from field name/description
 */
router.post('/suggest-field-type', authenticate, async (req, res) => {
    try {
        const { fieldName, fieldDescription = '', toolContext = '' } = req.body;

        if (!fieldName) {
            return res.status(400).json({
                success: false,
                error: 'Field name is required'
            });
        }

        // Get smart rules for field intelligence
        const smartRules = buildSmartRulesPrompt();

        const prompt = `Analyze this field and suggest the optimal configuration.

Field Name: "${fieldName}"
Field Description: "${fieldDescription}"
Tool Context: "${toolContext}"

${smartRules}

IMPORTANT: If this field name suggests a complex data type (like "address" or "name"), you should recommend splitting it into multiple fields and explain why in your reasoning.

Provide your suggestion in JSON format:
{
  "type": "text|textarea|number|email|url|tel|date|time|select|radio|checkbox|slider|color",
  "label": "Suggested label",
  "helpText": "Clear help text explaining what the user should enter",
  "placeholder": "Example placeholder text",
  "required": true/false,
  "validation": {
    "pattern": "regex pattern if applicable",
    "min": number,
    "max": number,
    "minLength": number,
    "maxLength": number
  },
  "choices": ["option1", "option2"] // if type is select/radio/checkbox,
  "reasoning": "Brief explanation of why this configuration works best",
  "shouldSplit": true/false,
  "splitInto": ["field1", "field2"] // if shouldSplit is true
}

Be smart about common patterns and follow the MANDATORY FIELD INTELLIGENCE RULES above.`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 2048,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const suggestion = parseAIJSON(responseText);

        res.json({
            success: true,
            data: { suggestion },
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error suggesting field type:', error);
        res.status(500).json({
            success: false,
            error: 'Field type suggestion failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2/suggest-more-fields
 * AI suggests additional fields based on current configuration
 */
router.post('/suggest-more-fields', authenticate, async (req, res) => {
    try {
        const {
            toolName,
            toolDescription,
            existingFields = [],
            complexity = 'moderate'
        } = req.body;

        if (!toolDescription) {
            return res.status(400).json({
                success: false,
                error: 'Tool description is required'
            });
        }

        // Get smart rules for field intelligence
        const smartRules = buildSmartRulesPrompt();

        const prompt = `Analyze this tool and suggest additional fields that would enhance it.

Tool Name: "${toolName}"
Description: "${toolDescription}"
Complexity Level: ${complexity}

Current Fields:
${JSON.stringify(existingFields, null, 2)}

${smartRules}

Suggest 2-5 additional fields that would make this tool more useful and comprehensive. Consider:
- What inputs would give AI better context?
- What customization options would users want?
- What's missing from current field set?
- IMPORTANT: Follow all the MANDATORY FIELD INTELLIGENCE RULES above!

Provide suggestions in JSON format:
{
  "suggestions": [
    {
      "name": "field_name",
      "label": "Field Label",
      "type": "text|textarea|number|select|etc",
      "helpText": "What this field does",
      "required": false,
      "choices": [] // if applicable,
      "reasoning": "Why this field would be valuable"
    }
  ]
}`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 3072,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const result = parseAIJSON(responseText);

        res.json({
            success: true,
            data: result,
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error suggesting more fields:', error);
        res.status(500).json({
            success: false,
            error: 'Field suggestions failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2/suggest-wizard-steps
 * AI suggests optimal organization of fields into multi-step wizard
 */
router.post('/suggest-wizard-steps', authenticate, async (req, res) => {
    try {
        const { toolDescription, fields = [] } = req.body;

        if (!fields || fields.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Fields are required'
            });
        }

        const prompt = `Organize these fields into a logical multi-step wizard experience.

Tool: "${toolDescription}"

Available Fields:
${JSON.stringify(fields.map(f => ({
    id: f.id,
    name: f.name,
    label: f.label,
    type: f.type,
    helpText: f.helpText
})), null, 2)}

Create an optimal multi-step flow that:
1. Groups related fields together
2. Progresses from basic to advanced/detailed information
3. Minimizes cognitive load per step
4. Creates a natural, intuitive flow
5. Has 2-5 steps (avoid single step or too many steps)

Consider best practices:
- Start with essential/identifying information
- Group contextually related fields
- Save optional/advanced fields for later steps
- Each step should have a clear purpose

Respond in JSON format:
{
  "steps": [
    {
      "name": "Basic Information",
      "description": "Essential details to get started",
      "fieldIds": ["field_1", "field_2"],
      "reasoning": "Why these fields are grouped together"
    },
    {
      "name": "Customization",
      "description": "Personalize your output",
      "fieldIds": ["field_3", "field_4"],
      "reasoning": "Why these fields form a logical step"
    }
  ],
  "reasoning": "Overall explanation of the step organization"
}`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 3072,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const result = parseAIJSON(responseText);

        res.json({
            success: true,
            data: result,
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error suggesting wizard steps:', error);
        res.status(500).json({
            success: false,
            error: 'Wizard step suggestions failed',
            message: error.message
        });
    }
});

/**
 * Generate fallback examples when AI cannot provide them
 */
function generateFallbackExamples(field, count = 5) {
    const examples = [];
    const fieldType = field.type?.toLowerCase() || 'text';

    // Generate generic examples based on field type
    switch (fieldType) {
        case 'text':
            for (let i = 1; i <= count; i++) {
                examples.push(`Example ${i}`);
            }
            break;
        case 'textarea':
            for (let i = 1; i <= count; i++) {
                examples.push(`This is example text ${i}.\nIt demonstrates multi-line content.`);
            }
            break;
        case 'number':
            for (let i = 1; i <= count; i++) {
                examples.push((i * 10).toString());
            }
            break;
        case 'email':
            for (let i = 1; i <= count; i++) {
                examples.push(`user${i}@example.com`);
            }
            break;
        case 'url':
            for (let i = 1; i <= count; i++) {
                examples.push(`https://example${i}.com`);
            }
            break;
        case 'date':
            const today = new Date();
            for (let i = 1; i <= count; i++) {
                const date = new Date(today);
                date.setDate(today.getDate() + i);
                examples.push(date.toISOString().split('T')[0]);
            }
            break;
        case 'select':
        case 'radio':
            if (field.options && field.options.length > 0) {
                examples.push(...field.options.slice(0, count));
            } else {
                for (let i = 1; i <= count; i++) {
                    examples.push(`Option ${i}`);
                }
            }
            break;
        case 'checkbox':
            examples.push('Yes', 'No');
            break;
        default:
            for (let i = 1; i <= count; i++) {
                examples.push(`Example ${i}`);
            }
    }

    return examples.slice(0, count);
}

/**
 * POST /api/pe2/generate-field-examples
 * Generate realistic example values for a single field
 */
router.post('/generate-field-examples', authenticate, async (req, res) => {
    try {
        const { field, toolContext, count = 5 } = req.body;

        if (!field) {
            return res.status(400).json({
                success: false,
                error: 'Field is required'
            });
        }

        const prompt = `Generate ${count} realistic example values for this field.

Tool Context: "${toolContext}"

Field Details:
- Name: ${field.name}
- Label: ${field.label}
- Type: ${field.type}
- Description: ${field.helpText || 'No description'}
- Placeholder: ${field.placeholder || 'None'}

Generate ${count} diverse, realistic example values that:
1. Match the field type and purpose
2. Are contextually appropriate for the tool
3. Demonstrate the range of valid inputs
4. Help users understand what to enter

For text/textarea: Provide varied, realistic examples
For numbers: Provide a range of typical values
For emails: Provide realistic email addresses
For URLs: Provide realistic URLs
For dates: Provide varied date examples

Respond in JSON format:
{
  "examples": ["example1", "example2", "example3", ...]
}`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 1024,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;

        // Check if AI refused to generate examples
        const refusalKeywords = ['apologize', 'cannot', 'do not feel comfortable', 'unable to', 'inappropriate'];
        const isRefusal = refusalKeywords.some(keyword =>
            responseText.toLowerCase().includes(keyword)
        ) && !responseText.includes('{');

        if (isRefusal) {
            // AI refused - provide generic fallback examples based on field type
            const fallbackExamples = generateFallbackExamples(field, count);
            return res.json({
                success: true,
                data: {
                    examples: fallbackExamples,
                    note: 'Using generic examples due to content restrictions'
                },
                tokensUsed: message.usage.input_tokens + message.usage.output_tokens
            });
        }

        const result = parseAIJSON(responseText);

        res.json({
            success: true,
            data: result,
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error generating field examples:', error);

        // Provide fallback examples on error
        if (req.body.field) {
            const fallbackExamples = generateFallbackExamples(req.body.field, req.body.count || 5);
            return res.json({
                success: true,
                data: {
                    examples: fallbackExamples,
                    note: 'Using generic examples due to generation error'
                },
                tokensUsed: 0
            });
        }

        res.status(500).json({
            success: false,
            error: 'Example generation failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2/generate-examples
 * Generate realistic example values for fields
 */
router.post('/generate-examples', authenticate, async (req, res) => {
    try {
        const { fields, toolContext } = req.body;

        if (!fields || fields.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'At least one field is required'
            });
        }

        const prompt = `Generate realistic example values for these fields.

Tool Context: "${toolContext}"

Fields:
${JSON.stringify(fields, null, 2)}

For each field, provide 3-5 realistic example values that would make sense in this context.

Respond in JSON format:
{
  "examples": {
    "field_name_1": ["example1", "example2", "example3"],
    "field_name_2": ["example1", "example2", "example3"]
  }
}`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 2048,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const result = parseAIJSON(responseText);

        res.json({
            success: true,
            data: result,
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error generating examples:', error);
        res.status(500).json({
            success: false,
            error: 'Example generation failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2/analyze-quality
 * AI analyzes prompt quality and provides score with improvement suggestions
 */
router.post('/analyze-quality', authenticate, async (req, res) => {
    try {
        const { systemPrompt, executionTemplate, toolDescription, fields = [] } = req.body;

        if (!systemPrompt || !executionTemplate) {
            return res.status(400).json({
                success: false,
                error: 'Both system prompt and execution template are required'
            });
        }

        const prompt = `Analyze the quality of these AI prompts and provide a comprehensive quality score.

Tool Description: "${toolDescription}"

System Prompt:
"""
${systemPrompt}
"""

Execution Template:
"""
${executionTemplate}
"""

Available Fields:
${JSON.stringify(fields, null, 2)}

Evaluate the prompts based on:
1. Clarity and specificity (Is the instruction clear?)
2. Completeness (Does it cover all necessary aspects?)
3. Tone and style consistency
4. Field variable integration
5. Output format guidance
6. Edge case handling
7. User experience optimization

Provide a quality score from 0-100 and specific improvement suggestions.

Respond in JSON format:
{
  "score": 85,
  "rating": "Excellent" | "Good" | "Fair" | "Needs Improvement",
  "description": "Brief 1-2 sentence summary of overall quality",
  "improvements": [
    "Add explicit output format instructions",
    "Include tone consistency guidelines",
    "Add edge case handling for empty inputs",
    etc.
  ],
  "strengths": [
    "Clear and specific instructions",
    "Good field variable usage"
  ]
}

Score Guidelines:
- 90-100: Excellent - Production-ready, comprehensive
- 75-89: Good - Solid foundation, minor improvements needed
- 60-74: Fair - Functional but needs refinement
- 40-59: Needs Improvement - Significant gaps
- 0-39: Poor - Major revisions required`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 2048,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const result = parseAIJSON(responseText);

        // Log quality analysis to database (if project exists)
        // Note: Quality analysis logging skipped in builder mode until project is saved
        // The pe2_prompt_optimization_log table requires a valid project_id

        res.json({
            success: true,
            data: result,
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error analyzing prompt quality:', error);
        res.status(500).json({
            success: false,
            error: 'Quality analysis failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2/optimize-prompt
 * AI optimizes existing prompts for better quality
 */
router.post('/optimize-prompt', authenticate, async (req, res) => {
    try {
        const { systemPrompt, executionTemplate, toolDescription, fields = [] } = req.body;

        if (!systemPrompt || !executionTemplate) {
            return res.status(400).json({
                success: false,
                error: 'Both system prompt and execution template are required'
            });
        }

        const prompt = `Analyze and optimize these prompts for an AI tool.

Tool Description: "${toolDescription}"

Current System Prompt:
"""
${systemPrompt}
"""

Current Execution Template:
"""
${executionTemplate}
"""

Fields Available:
${JSON.stringify(fields, null, 2)}

Provide optimized versions with improvements. Consider:
- Clarity and specificity
- Output format instructions
- Tone and style consistency
- Field variable usage
- Edge case handling

Respond in JSON format:
{
  "optimizedSystemPrompt": "improved system prompt",
  "optimizedExecutionTemplate": "improved execution template",
  "improvements": [
    "Added explicit output format instructions",
    "Clarified tone requirements",
    etc.
  ],
  "qualityScore": {
    "before": 75,
    "after": 92
  },
  "reasoning": "Detailed explanation of changes"
}`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 4096,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const result = parseAIJSON(responseText);

        res.json({
            success: true,
            data: result,
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error optimizing prompt:', error);
        res.status(500).json({
            success: false,
            error: 'Prompt optimization failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2/generate-test-data
 * Generate realistic test data for all fields
 */
router.post('/generate-test-data', authenticate, async (req, res) => {
    try {
        const { fields, toolDescription, count = 1 } = req.body;

        if (!fields || fields.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Fields are required'
            });
        }

        const prompt = `Generate ${count} set(s) of realistic test data for this tool.

Tool: "${toolDescription}"

Fields to populate:
${JSON.stringify(fields, null, 2)}

For each field, generate appropriate test values that:
- Match the field type and validation rules
- Make sense in the context of this tool
- Are realistic and varied

Respond in JSON format:
{
  "testSets": [
    {
      "field_name_1": "realistic value",
      "field_name_2": "realistic value"
    }
  ]
}`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 3072,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const result = parseAIJSON(responseText);

        res.json({
            success: true,
            data: result,
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error generating test data:', error);
        res.status(500).json({
            success: false,
            error: 'Test data generation failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2/projects
 * Create a new PE2 project
 */
router.post('/projects', authenticate, async (req, res) => {
    try {
        const {
            name,
            description,
            publicDescription,
            systemPrompt,
            executionTemplate,
            fields = [],
            targetAudience = 'general',
            complexity = 'moderate',
            outputStyle = 'detailed',
            isPublic = true,
            enablePublicGallery = false,
            enablePdfExport = false,
            enableImageGeneration = false
        } = req.body;

        if (!name || !description || !systemPrompt || !executionTemplate) {
            return res.status(400).json({
                success: false,
                error: 'Name, description, system prompt, and execution template are required'
            });
        }

        // Generate slug
        const slug = generateSlug(name);

        // Estimate usage
        const usage = estimateUsage(systemPrompt, executionTemplate);

        // Start transaction
        const result = await transaction(async (client) => {
            // Create project
            const projectResult = await client.query(
                `INSERT INTO pe2_projects (
                    user_id, name, description, public_description, slug,
                    system_prompt, execution_template,
                    target_audience, complexity_level, output_style,
                    is_public, enable_public_gallery, enable_pdf_export, enable_image_generation,
                    estimated_tokens_per_run, estimated_cost_per_run, estimated_response_time_seconds,
                    status
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'draft')
                RETURNING *`,
                [
                    req.user.id, name, description, publicDescription || description, slug,
                    systemPrompt, executionTemplate,
                    targetAudience, complexity, outputStyle,
                    isPublic, enablePublicGallery, enablePdfExport, enableImageGeneration,
                    usage.estimatedTokensPerRun, usage.estimatedCostPerRun, usage.estimatedResponseTimeSeconds
                ]
            );

            const project = projectResult.rows[0];

            // Create fields
            const createdFields = [];
            for (let i = 0; i < fields.length; i++) {
                const field = fields[i];
                const fieldResult = await client.query(
                    `INSERT INTO pe2_fields (
                        project_id, name, label, type, help_text, placeholder,
                        required, field_order, ai_generated
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                    RETURNING *`,
                    [
                        project.id,
                        field.name,
                        field.label || field.name,
                        field.type || 'text',
                        field.helpText || '',
                        field.placeholder || '',
                        field.required || false,
                        i,
                        field.aiGenerated || false
                    ]
                );

                const createdField = fieldResult.rows[0];

                // Add choices if applicable
                if (field.choices && field.choices.length > 0) {
                    for (let j = 0; j < field.choices.length; j++) {
                        const choice = field.choices[j];
                        await client.query(
                            `INSERT INTO pe2_field_choices (
                                field_id, choice_value, choice_label, choice_order
                            ) VALUES ($1, $2, $3, $4)`,
                            [
                                createdField.id,
                                typeof choice === 'string' ? choice : choice.value,
                                typeof choice === 'string' ? choice : choice.label,
                                j
                            ]
                        );
                    }
                }

                createdFields.push(createdField);
            }

            return { project, fields: createdFields };
        });

        res.json({
            success: true,
            data: result,
            message: 'Project created successfully'
        });

    } catch (error) {
        logger.error('Error creating PE2 project:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to create project',
            message: error.message
        });
    }
});

/**
 * PUT /api/pe2/projects/:id
 * Update PE2 project
 */
router.put('/projects/:id', authenticate, async (req, res) => {
    try {
        const projectId = parseInt(req.params.id);
        const updates = req.body;

        // Verify ownership
        const checkResult = await query(
            'SELECT id FROM pe2_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (checkResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        // Build update query
        const allowedFields = [
            'name', 'description', 'public_description', 'system_prompt', 'execution_template',
            'target_audience', 'complexity_level', 'output_style',
            'is_public', 'enable_public_gallery', 'enable_pdf_export', 'enable_image_generation',
            'status'
        ];

        const updateFields = [];
        const updateValues = [];
        let paramIndex = 1;

        for (const [key, value] of Object.entries(updates)) {
            if (allowedFields.includes(key)) {
                updateFields.push(`${key} = $${paramIndex}`);
                updateValues.push(value);
                paramIndex++;
            }
        }

        if (updateFields.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No valid fields to update'
            });
        }

        updateFields.push(`updated_at = CURRENT_TIMESTAMP`);
        updateValues.push(projectId);

        const result = await query(
            `UPDATE pe2_projects
             SET ${updateFields.join(', ')}
             WHERE id = $${paramIndex}
             RETURNING *`,
            updateValues
        );

        res.json({
            success: true,
            data: { project: result.rows[0] },
            message: 'Project updated successfully'
        });

    } catch (error) {
        logger.error('Error updating PE2 project:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update project',
            message: error.message
        });
    }
});

/**
 * PUT /api/pe2/fields/:fieldId
 * Update a field's properties
 */
router.put('/fields/:fieldId', authenticate, async (req, res) => {
    try {
        const fieldId = parseInt(req.params.fieldId);
        const updates = req.body;

        // Verify ownership through project
        const ownershipCheck = await query(`
            SELECT f.*, p.user_id
            FROM pe2_fields f
            JOIN pe2_projects p ON f.project_id = p.id
            WHERE f.id = $1
        `, [fieldId]);

        if (ownershipCheck.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Field not found'
            });
        }

        const field = ownershipCheck.rows[0];

        if (field.user_id !== req.user.id) {
            return res.status(403).json({
                success: false,
                error: 'Permission denied'
            });
        }

        // Use transaction for field updates with choices
        const result = await transaction(async (client) => {
            // Allowed field properties
            const allowedFields = [
                'name', 'label', 'type', 'help_text', 'placeholder',
                'required', 'field_order', 'step_number', 'step_label',
                'min_length', 'max_length', 'min_value', 'max_value',
                'pattern', 'validation_message'
            ];

            const updateFields = [];
            const updateValues = [];
            let paramIndex = 1;

            for (const [key, value] of Object.entries(updates)) {
                if (allowedFields.includes(key)) {
                    updateFields.push(`${key} = $${paramIndex}`);
                    updateValues.push(value);
                    paramIndex++;
                }
            }

            if (updateFields.length > 0) {
                updateFields.push(`updated_at = CURRENT_TIMESTAMP`);
                updateValues.push(fieldId);

                const updateQuery = `
                    UPDATE pe2_fields
                    SET ${updateFields.join(', ')}
                    WHERE id = $${paramIndex}
                    RETURNING *
                `;

                const fieldResult = await client.query(updateQuery, updateValues);
                var updatedField = fieldResult.rows[0];
            } else {
                // No field properties to update, just get current field
                const fieldResult = await client.query(
                    'SELECT * FROM pe2_fields WHERE id = $1',
                    [fieldId]
                );
                var updatedField = fieldResult.rows[0];
            }

            // Handle choices for select/radio/checkbox fields
            if (updates.choices !== undefined) {
                // Delete existing choices
                await client.query(
                    'DELETE FROM pe2_field_choices WHERE field_id = $1',
                    [fieldId]
                );

                // Add new choices
                if (Array.isArray(updates.choices) && updates.choices.length > 0) {
                    for (let i = 0; i < updates.choices.length; i++) {
                        const choice = updates.choices[i];
                        await client.query(
                            `INSERT INTO pe2_field_choices (
                                field_id, choice_value, choice_label, choice_order, is_default
                            ) VALUES ($1, $2, $3, $4, $5)`,
                            [
                                fieldId,
                                typeof choice === 'string' ? choice : choice.value,
                                typeof choice === 'string' ? choice : choice.label,
                                i,
                                typeof choice === 'object' ? (choice.isDefault || false) : false
                            ]
                        );
                    }
                }
            }

            // Get updated field with choices
            const finalResult = await client.query(`
                SELECT f.*,
                       json_agg(
                           json_build_object(
                               'id', fc.id,
                               'value', fc.choice_value,
                               'label', fc.choice_label,
                               'order', fc.choice_order,
                               'isDefault', fc.is_default
                           ) ORDER BY fc.choice_order
                       ) FILTER (WHERE fc.id IS NOT NULL) as choices
                FROM pe2_fields f
                LEFT JOIN pe2_field_choices fc ON fc.field_id = f.id
                WHERE f.id = $1
                GROUP BY f.id
            `, [fieldId]);

            return finalResult.rows[0];
        });

        logger.info(`PE2 field updated: ${fieldId}`, {
            userId: req.user.id,
            fieldId,
            projectId: field.project_id
        });

        res.json({
            success: true,
            data: { field: result },
            message: 'Field updated successfully'
        });

    } catch (error) {
        logger.error('Error updating PE2 field:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update field',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2/projects/:id/test
 * Test project with provided or AI-generated inputs
 */
router.post('/projects/:id/test', authenticate, async (req, res) => {
    try {
        const projectId = parseInt(req.params.id);
        const { testInputs, useAiData = false, generatePdf = false } = req.body;

        // Get project
        const projectResult = await query(
            `SELECT p.*,
                    json_agg(
                        json_build_object(
                            'name', f.name,
                            'label', f.label,
                            'type', f.type
                        ) ORDER BY f.field_order
                    ) FILTER (WHERE f.id IS NOT NULL) as fields
             FROM pe2_projects p
             LEFT JOIN pe2_fields f ON f.project_id = p.id
             WHERE p.id = $1 AND p.user_id = $2
             GROUP BY p.id`,
            [projectId, req.user.id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        const project = projectResult.rows[0];

        // Use provided inputs or generate AI data
        let inputs = testInputs;
        if (useAiData && (!inputs || Object.keys(inputs).length === 0)) {
            // Generate test data
            const testDataResponse = await fetch(`${req.protocol}://${req.get('host')}/api/pe2/generate-test-data`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': req.headers.authorization
                },
                body: JSON.stringify({
                    fields: project.fields || [],
                    toolDescription: project.description,
                    count: 1
                })
            });

            const testDataResult = await testDataResponse.json();
            inputs = testDataResult.data.testSets[0];
        }

        // Build execution prompt
        let executionPrompt = project.execution_template;
        for (const [key, value] of Object.entries(inputs || {})) {
            executionPrompt = executionPrompt.replace(new RegExp(`{{${key}}}`, 'g'), value);
        }

        // Execute with AI
        const startTime = Date.now();
        const message = await anthropic.messages.create({
            model: project.ai_model || MODEL,
            max_tokens: project.max_tokens || MAX_TOKENS,
            system: project.system_prompt,
            messages: [{
                role: 'user',
                content: executionPrompt
            }]
        });

        const executionTime = Date.now() - startTime;
        const output = message.content[0].text;
        const tokensUsed = message.usage.input_tokens + message.usage.output_tokens;
        const costIncurred = (message.usage.input_tokens / 1000) * 0.003 + (message.usage.output_tokens / 1000) * 0.015;

        // Save test run
        await query(
            `INSERT INTO pe2_test_runs (
                project_id, user_id, test_type, test_inputs,
                output_text, execution_time_ms, tokens_used, cost_incurred
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
                projectId, req.user.id,
                useAiData ? 'ai_generated' : 'manual',
                JSON.stringify(inputs),
                output, executionTime, tokensUsed, costIncurred
            ]
        );

        // Generate PDF if requested - use styled PDF with marketing and QR code
        let pdfFile = null;
        if (generatePdf || project.enable_pdf_export) {
            try {
                // Use styled PDF generator (same as PE 2.5) with marketing page and QR code
                const pdfResult = await pe2PdfService.generateStyledPDF({
                    projectName: project.name,
                    toolSlug: project.slug || '',
                    inputs,
                    output,
                    stats: {
                        execution_time_ms: executionTime,
                        tokens_used: tokensUsed,
                        cost_incurred: costIncurred
                    },
                    userId: req.user.id,
                    projectId: projectId,
                    style: req.body.pdfStyle || 'clean-modern',  // Default to clean-modern style
                    qrEnabled: req.body.pdfQrEnabled !== false,  // QR code enabled by default
                    saveToFiles: req.body.pdfSaveToFiles || false
                });

                // Note: We're NOT saving to generated_files table because it references projects table (UUID)
                // PE2 uses pe2_projects table (integer IDs), so we just return the file info
                // Files are stored in user-files/generated/{userId}/ directory

                pdfFile = {
                    filename: pdfResult.filename,
                    fileSize: pdfResult.fileSize,
                    downloadUrl: `/api/storage/download-pe2-pdf/${pdfResult.filename}?userId=${req.user.id}`,
                    mimeType: pdfResult.mimeType,
                    style: pdfResult.style,
                    qrEnabled: pdfResult.qrEnabled
                };

                logger.info('Styled PDF generated for PE2 test', {
                    userId: req.user.id,
                    projectId,
                    filename: pdfResult.filename,
                    style: pdfResult.style,
                    qrEnabled: pdfResult.qrEnabled
                });

            } catch (pdfError) {
                logger.error('PDF generation failed (non-fatal):', pdfError);
                // Don't fail the entire request if PDF generation fails
            }
        }

        res.json({
            success: true,
            data: {
                output,
                inputs,
                execution_time_ms: executionTime,
                tokens_used: tokensUsed,
                cost_incurred: costIncurred,
                pdf: pdfFile
            }
        });

    } catch (error) {
        logger.error('Error testing PE2 project:', error);
        res.status(500).json({
            success: false,
            error: 'Test execution failed',
            message: error.message
        });
    }
});

/**
 * POST /api/pe2/ab-test
 * AI-powered A/B testing for prompt variants
 */
router.post('/ab-test', authenticate, async (req, res) => {
    try {
        const { variantA, variantB, toolDescription, fields = [] } = req.body;

        if (!variantA || !variantB) {
            return res.status(400).json({
                success: false,
                error: 'Both variants are required'
            });
        }

        const prompt = `Compare these two prompt variants for an AI tool and determine which is better.

Tool Description: "${toolDescription}"
Fields: ${JSON.stringify(fields, null, 2)}

Variant A (Original):
System Prompt: ${variantA.systemPrompt}
Execution Template: ${variantA.executionTemplate}

Variant B (Optimized):
System Prompt: ${variantB.systemPrompt}
Execution Template: ${variantB.executionTemplate}

Evaluate both variants based on:
1. Clarity and specificity
2. Completeness of instructions
3. Tone consistency
4. Field variable usage
5. Output format guidance
6. Likely user experience
7. AI execution efficiency

Provide scores (0-100) for each variant and declare a winner.

Respond in JSON format:
{
  "winner": "A" | "B",
  "variantA": {
    "score": 85,
    "strengths": [
      "Clear instructions",
      "Good tone consistency"
    ],
    "weaknesses": [
      "Could be more specific",
      "Missing format guidance"
    ]
  },
  "variantB": {
    "score": 92,
    "strengths": [
      "Excellent specificity",
      "Comprehensive format guidance"
    ],
    "weaknesses": [
      "Slightly verbose"
    ]
  },
  "reasoning": "Variant B wins because it provides more specific instructions and better format guidance, which will lead to more consistent AI outputs. While slightly more verbose, the added clarity is worth it."
}`;

        const optimalModel = await getOptimalModel();
        const message = await anthropic.messages.create({
            model: optimalModel,
            max_tokens: 2048,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const responseText = message.content[0].text;
        const result = parseAIJSON(responseText);

        // Log A/B test to database
        await query(`
            INSERT INTO pe2_ab_tests
            (user_id, project_id, variant_a, variant_b, winner, scores, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, NOW())
        `, [
            req.user.id,
            null, // project_id not available yet in builder
            JSON.stringify(variantA),
            JSON.stringify(variantB),
            result.winner,
            JSON.stringify({
                variantA: result.variantA.score,
                variantB: result.variantB.score
            })
        ]);

        res.json({
            success: true,
            data: result,
            tokensUsed: message.usage.input_tokens + message.usage.output_tokens
        });

    } catch (error) {
        logger.error('Error running A/B test:', error);
        res.status(500).json({
            success: false,
            error: 'A/B test failed',
            message: error.message
        });
    }
});

// ========================================
// DEPLOYMENT ENDPOINTS
// ========================================

/**
 * POST /api/pe2/projects/:id/deploy
 * Deploy a PE2 project to a subdomain
 */
router.post('/projects/:id/deploy', authenticate, async (req, res) => {
    try {
        const projectId = parseInt(req.params.id);
        const { subdomain, custom_domain } = req.body;

        // Validate subdomain
        if (!subdomain || !/^[a-z0-9-]+$/.test(subdomain)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid subdomain format',
                message: 'Subdomain must contain only lowercase letters, numbers, and hyphens'
            });
        }

        // Verify project ownership
        const projectResult = await query(
            'SELECT * FROM pe2_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        const project = projectResult.rows[0];

        // Check if subdomain is available
        const subdomainCheck = await query(
            'SELECT id FROM deployments WHERE subdomain = $1',
            [subdomain]
        );

        if (subdomainCheck.rows.length > 0) {
            return res.status(409).json({
                success: false,
                error: 'Subdomain already in use',
                message: `The subdomain '${subdomain}' is already taken`
            });
        }

        // Use transaction to create both deployment records
        let deployment, pe2Deployment;

        await transaction(async (client) => {
            // Create main deployment record (no user_id column exists)
            const deployResult = await client.query(`
                INSERT INTO deployments (
                    subdomain,
                    custom_domain,
                    version,
                    status,
                    deployment_config
                ) VALUES ($1, $2, $3, $4, $5)
                RETURNING id, subdomain, custom_domain, status, created_at
            `, [
                subdomain,
                custom_domain || null,
                'pe2-v1.0.0',
                'pending', // Set to pending while deploying
                JSON.stringify({
                    source: 'pe2',
                    pe2_project_id: projectId,
                    project_name: project.name,
                    user_id: req.user.id,
                    deployed_at: new Date().toISOString()
                })
            ]);

            deployment = deployResult.rows[0];

            // Create PE2-specific deployment record
            const pe2Result = await client.query(`
                INSERT INTO pe2_deployments (
                    project_id,
                    deployment_id,
                    custom_domain,
                    ssl_enabled,
                    analytics_enabled
                ) VALUES ($1, $2, $3, $4, $5)
                RETURNING id
            `, [
                projectId,
                deployment.id,
                custom_domain || null,
                true,
                true
            ]);

            pe2Deployment = pe2Result.rows[0];
        });

        // Deploy the PE2 tool files
        try {
            const { deployPE2Tool } = require('../services/pe2DeploymentService');
            await deployPE2Tool(deployment.id, project, subdomain);

            // Update status to active
            await query(
                'UPDATE deployments SET status = $1, deployed_at = NOW() WHERE id = $2',
                ['active', deployment.id]
            );

            logger.info(`PE2 project deployed: ${projectId} to ${subdomain}`, {
                userId: req.user.id,
                projectId,
                subdomain,
                deploymentId: deployment.id,
                pe2DeploymentId: pe2Deployment.id
            });

            res.json({
                success: true,
                message: 'Project deployed successfully',
                data: {
                    deploymentId: deployment.id,
                    subdomain: deployment.subdomain,
                    url: `https://${subdomain}.tool.prompt-machine.com`,
                    status: 'active',
                    deployedAt: deployment.created_at
                }
            });

        } catch (deployError) {
            // Update deployment status to failed
            await query(
                'UPDATE deployments SET status = $1, error_log = $2 WHERE id = $3',
                ['failed', deployError.message, deployment.id]
            );

            throw deployError;
        }

    } catch (error) {
        logger.error('PE2 deployment error:', error);
        res.status(500).json({
            success: false,
            error: 'Deployment failed',
            message: error.message
        });
    }
});

/**
 * GET /api/pe2/projects/:id/deployments
 * Get all deployments for a PE2 project
 */
router.get('/projects/:id/deployments', authenticate, async (req, res) => {
    try {
        const projectId = parseInt(req.params.id);

        // Verify project ownership
        const projectResult = await query(
            'SELECT * FROM pe2_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        // Get deployments via pe2_deployments table
        const deploymentsResult = await query(`
            SELECT
                d.id,
                d.subdomain,
                d.custom_domain,
                d.status,
                d.version,
                d.ssl_enabled,
                d.created_at,
                d.updated_at,
                pd.id as pe2_deployment_id,
                pd.analytics_enabled
            FROM pe2_deployments pd
            JOIN deployments d ON pd.deployment_id = d.id
            WHERE pd.project_id = $1
            ORDER BY d.created_at DESC
        `, [projectId]);

        res.json({
            success: true,
            data: {
                deployments: deploymentsResult.rows
            }
        });

    } catch (error) {
        logger.error('Error fetching PE2 deployments:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch deployments',
            message: error.message
        });
    }
});

/**
 * GET /api/pe2/projects/:id/ai-settings
 * Get AI optimization settings for a PE2 project
 */
router.get('/projects/:id/ai-settings', authenticate, async (req, res) => {
    try {
        const projectId = parseInt(req.params.id);

        // Verify project ownership
        const projectResult = await query(
            'SELECT ai_model, ai_provider, cache_enabled, cache_ttl, use_global_ai_settings FROM pe2_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        const project = projectResult.rows[0];

        res.json({
            success: true,
            data: {
                ai_settings: {
                    use_global: project.use_global_ai_settings !== false,
                    model: project.ai_model || null,
                    provider: project.ai_provider || 'anthropic',
                    cache_enabled: project.cache_enabled !== false,
                    cache_ttl: project.cache_ttl || 3600
                }
            }
        });

    } catch (error) {
        logger.error('Error fetching PE2 AI settings:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch AI settings',
            message: error.message
        });
    }
});

/**
 * PUT /api/pe2/projects/:id/ai-settings
 * Update AI optimization settings for a PE2 project
 */
router.put('/projects/:id/ai-settings', authenticate, async (req, res) => {
    try {
        const projectId = parseInt(req.params.id);
        const { use_global, model, provider, cache_enabled, cache_ttl } = req.body;

        // Verify project ownership
        const projectResult = await query(
            'SELECT id FROM pe2_projects WHERE id = $1 AND user_id = $2',
            [projectId, req.user.id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        // Update AI settings
        await query(`
            UPDATE pe2_projects
            SET
                use_global_ai_settings = $1,
                ai_model = $2,
                ai_provider = $3,
                cache_enabled = $4,
                cache_ttl = $5,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $6
        `, [
            use_global !== false,
            use_global ? null : model,
            use_global ? null : (provider || 'anthropic'),
            use_global ? null : (cache_enabled !== false),
            use_global ? null : (cache_ttl || 3600),
            projectId
        ]);

        logger.info(`PE2 AI settings updated: ${projectId}`, {
            userId: req.user.id,
            projectId,
            use_global,
            model,
            provider
        });

        res.json({
            success: true,
            message: 'AI settings updated successfully'
        });

    } catch (error) {
        logger.error('Error updating PE2 AI settings:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update AI settings',
            message: error.message
        });
    }
});

/**
 * PUT /api/pe2/deployments/:deploymentId/toggle
 * Enable or disable a PE2 deployment
 */
router.put('/deployments/:deploymentId/toggle', authenticate, async (req, res) => {
    try {
        const { deploymentId } = req.params;
        const { enabled } = req.body;

        if (enabled === undefined) {
            return res.status(400).json({
                success: false,
                error: 'enabled parameter is required (true/false)'
            });
        }

        // Verify ownership through pe2_deployments and pe2_projects
        const verifyResult = await query(`
            SELECT pd.id, pd.project_id, pp.user_id, d.subdomain, d.status
            FROM pe2_deployments pd
            JOIN pe2_projects pp ON pd.project_id = pp.id
            JOIN deployments d ON pd.deployment_id = d.id
            WHERE pd.deployment_id = $1
        `, [deploymentId]);

        if (verifyResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Deployment not found'
            });
        }

        const deployment = verifyResult.rows[0];

        if (deployment.user_id !== req.user.id) {
            return res.status(403).json({
                success: false,
                error: 'Permission denied'
            });
        }

        // Update deployment status
        const newStatus = enabled ? 'active' : 'inactive';
        await query(
            'UPDATE deployments SET status = $1, updated_at = NOW() WHERE id = $2',
            [newStatus, deploymentId]
        );

        logger.info(`PE2 deployment ${enabled ? 'enabled' : 'disabled'}: ${deploymentId}`, {
            userId: req.user.id,
            deploymentId,
            projectId: deployment.project_id,
            subdomain: deployment.subdomain,
            newStatus
        });

        res.json({
            success: true,
            message: `Deployment ${enabled ? 'enabled' : 'disabled'} successfully`,
            data: {
                status: newStatus,
                subdomain: deployment.subdomain
            }
        });

    } catch (error) {
        logger.error('Error toggling PE2 deployment:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to toggle deployment',
            message: error.message
        });
    }
});

/**
 * DELETE /api/pe2/deployments/:deploymentId
 * Delete a PE2 deployment
 */
router.delete('/deployments/:deploymentId', authenticate, async (req, res) => {
    const fs = require('fs').promises;
    const path = require('path');

    try {
        const { deploymentId } = req.params;

        // Verify ownership through pe2_deployments and pe2_projects
        const verifyResult = await query(`
            SELECT pd.id, pd.project_id, pp.user_id, d.subdomain
            FROM pe2_deployments pd
            JOIN pe2_projects pp ON pd.project_id = pp.id
            JOIN deployments d ON pd.deployment_id = d.id
            WHERE pd.deployment_id = $1
        `, [deploymentId]);

        if (verifyResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Deployment not found'
            });
        }

        const deployment = verifyResult.rows[0];

        if (deployment.user_id !== req.user.id) {
            return res.status(403).json({
                success: false,
                error: 'Permission denied'
            });
        }

        // Delete deployment files
        if (deployment.subdomain) {
            const deploymentsDir = process.env.DEPLOYMENTS_DIR || path.join(__dirname, '../../../deployed-tools');
            const deploymentPath = path.join(deploymentsDir, deployment.subdomain);
            try {
                await fs.rm(deploymentPath, { recursive: true, force: true });
                logger.info(`Deleted deployment files: ${deploymentPath}`);
            } catch (fileError) {
                logger.error(`Failed to delete deployment files for ${deployment.subdomain}:`, fileError);
                // Continue even if file deletion fails
            }
        }

        // Delete deployment (cascades to pe2_deployments)
        await query('DELETE FROM deployments WHERE id = $1', [deploymentId]);

        logger.info(`PE2 deployment deleted: ${deploymentId}`, {
            userId: req.user.id,
            deploymentId,
            projectId: deployment.project_id,
            subdomain: deployment.subdomain
        });

        res.json({
            success: true,
            message: 'Deployment deleted successfully'
        });

    } catch (error) {
        logger.error('Error deleting PE2 deployment:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete deployment',
            message: error.message
        });
    }
});

module.exports = router;
