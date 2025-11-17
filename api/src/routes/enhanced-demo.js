// ========================================
// PM-ENHANCED-DEMO v3.5.0 - API ROUTES
// Revolutionary AI Tool Generation with Self-Optimization
// ========================================
//
// This module showcases the full power of the Prompt Engineer system:
// - Multi-layered prompt architecture (Master, Specialist, Synthesis)
// - AI self-optimization and continuous learning
// - Field-level monetization with premium features
// - Comprehensive analytics and A/B testing
// - Template-based tool generation
// ========================================

const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { query } = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const Anthropic = require('@anthropic-ai/sdk');

// Initialize Anthropic client
const anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || ''
});

// Model configuration
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5-20250929';
const MAX_TOKENS = 4096;

// ========================================
// DEMO SHOWCASE ENDPOINTS
// ========================================

/**
 * GET /api/prompt-engineer/enhanced-demo/
 * Landing page data - showcases module capabilities
 */
router.get('/', authenticate, async (req, res) => {
    try {
        res.json({
            success: true,
            data: {
                module: {
                    name: 'PM-Enhanced-Demo',
                    version: '3.5.0',
                    description: 'Revolutionary AI Tool Generation with Self-Optimization',
                    status: 'production'
                },
                capabilities: [
                    {
                        id: 'multi_layered_prompts',
                        name: 'Multi-Layered Prompt Architecture',
                        description: 'Sophisticated prompt hierarchies with Master, Specialist, and Synthesis layers',
                        icon: 'layers',
                        demo: true
                    },
                    {
                        id: 'self_optimization',
                        name: 'AI Self-Optimization',
                        description: 'System continuously improves its own prompts based on performance metrics',
                        icon: 'auto-fix',
                        demo: true
                    },
                    {
                        id: 'field_monetization',
                        name: 'Field-Level Monetization',
                        description: 'Premium field access control with intelligent upgrade prompts',
                        icon: 'lock',
                        demo: true
                    },
                    {
                        id: 'template_system',
                        name: 'Professional Templates',
                        description: 'Production-ready templates for common use cases',
                        icon: 'template',
                        demo: true
                    },
                    {
                        id: 'ab_testing',
                        name: 'A/B Testing & Experiments',
                        description: 'Test different prompt strategies to find optimal configurations',
                        icon: 'science',
                        demo: true
                    },
                    {
                        id: 'advanced_analytics',
                        name: 'Advanced Analytics',
                        description: 'Comprehensive insights into tool performance and user behavior',
                        icon: 'analytics',
                        demo: true
                    }
                ],
                quickStart: {
                    steps: [
                        'Choose from professional templates or describe your tool',
                        'AI analyzes and designs optimal architecture',
                        'Review multi-layered prompt structure',
                        'Configure premium fields for monetization',
                        'Deploy with built-in analytics'
                    ],
                    estimatedTime: '5-10 minutes',
                    complexity: 'Advanced (but guided)'
                }
            }
        });
    } catch (error) {
        logger.error('Enhanced demo info error:', error);
        res.status(500).json({
            error: 'Failed to retrieve module information',
            message: 'Could not load Enhanced Demo data'
        });
    }
});

/**
 * POST /api/prompt-engineer/enhanced-demo/analyze-deep
 * Deep analysis with multi-layered architecture recommendation
 */
router.post('/analyze-deep', authenticate, async (req, res) => {
    try {
        const { description, complexity, features, monetization } = req.body;
        const userId = req.user.id;

        if (!description) {
            return res.status(400).json({
                error: 'Description required',
                message: 'Please provide a tool description'
            });
        }

        // Advanced AI analysis
        const analysisPrompt = `You are an expert AI architect analyzing a tool request for the PM-Enhanced-Demo system (Prompt Engineer v3.5.0).

Tool Request: "${description}"
Desired Complexity: ${complexity || 'auto-detect'}
Key Features: ${features ? features.join(', ') : 'standard'}
Monetization Intent: ${monetization ? 'yes' : 'no'}

Provide a comprehensive architectural analysis as JSON with the following structure:

{
  "architecture": {
    "approach": "multi-layered|single-prompt|assessment-based",
    "layers": number (1-5),
    "reasoning": "Explanation of why this architecture fits the tool",
    "category": "assessment|creative|utility|business|educational"
  },

  "promptStrategy": {
    "master": {
      "description": "Overview of the master coordination prompt",
      "purpose": "What the master prompt accomplishes"
    },
    "specialists": [
      {
        "role": "Specialist name (e.g., Content Analyzer, Creative Writer)",
        "expertise": "Area of specialization",
        "prompt_focus": "What this specialist focuses on"
      }
    ],
    "synthesis": {
      "purpose": "How specialist outputs are combined (optional for simple tools)"
    }
  },

  "fieldDesign": [
    {
      "label": "Field display name",
      "name": "field_internal_name",
      "type": "text|textarea|select|number|checkbox",
      "required": boolean,
      "helpText": "User guidance",
      "placeholder": "Example input",
      "isPremium": boolean (true for advanced/monetizable fields),
      "weight": number (0-100, importance for calculations),
      "choices": [ {value: "val", label: "Label"} ] // For select fields only
    }
  ],

  "monetizationOpportunities": [
    {
      "field": "Premium field name or feature",
      "estimated_value": "$X/month or $X per use",
      "strategy": "How to monetize this feature"
    }
  ],

  "estimatedMetrics": {
    "developmentTime": "X minutes/hours",
    "complexity": number (1-5),
    "aiCostPerExecution": "$X.XX",
    "recommendedPricing": "$X/use or $X/month"
  },

  "optimizationPotential": {
    "score": number (0-100),
    "suggestions": ["Optimization suggestion 1", "Optimization suggestion 2"]
  }
}

IMPORTANT GUIDELINES:
- For simple tools (facts, jokes), use 1-2 layers with minimal fields
- For assessment tools, include multiple weighted fields (weight: 50-100)
- For creative tools, include customization fields (tone, style, length)
- Mark advanced/specialized fields as isPremium: true
- Provide 2-5 monetization opportunities if monetization: true
- Be realistic with cost estimates ($0.01-$0.50 per execution typically)

Return ONLY valid JSON. No markdown, no explanations outside JSON.`;

        const response = await anthropic.messages.create({
            model: MODEL,
            max_tokens: MAX_TOKENS,
            temperature: 0.5,
            messages: [{ role: 'user', content: analysisPrompt }]
        });

        const content = response.content[0].text;

        // Parse JSON response
        let analysis;
        try {
            const jsonMatch = content.match(/{[\s\S]*}/);
            if (jsonMatch) {
                analysis = JSON.parse(jsonMatch[0]);
            } else {
                throw new Error('No valid JSON in response');
            }
        } catch (parseError) {
            logger.error('Failed to parse AI analysis:', parseError);
            return res.status(500).json({
                error: 'Analysis parsing failed',
                message: 'AI generated invalid analysis format'
            });
        }

        // Log the analysis
        await query(
            `INSERT INTO ai_generation_logs
            (user_id, generation_type, prompt_used, model_used, tokens_input, tokens_output, cost_estimate, response_metadata, success, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())`,
            [
                userId,
                'deep_analysis',
                analysisPrompt,
                MODEL,
                response.usage?.input_tokens || 0,
                response.usage?.output_tokens || 0,
                calculateCost(response.usage),
                JSON.stringify(analysis),
                true
            ]
        );

        res.json({
            success: true,
            data: {
                analysis,
                aiModel: MODEL,
                tokensUsed: response.usage?.total_tokens || 0,
                estimatedCost: calculateCost(response.usage)
            }
        });

    } catch (error) {
        logger.error('Deep analysis error:', error);
        res.status(500).json({
            error: 'Analysis failed',
            message: error.message || 'Could not analyze tool request'
        });
    }
});

/**
 * POST /api/prompt-engineer/enhanced-demo/generate-public-description
 * Generate an SEO-optimized public description for a tool
 * SECURITY: Requires authentication - accessible to all authenticated users
 */
router.post('/generate-public-description', authenticate, async (req, res) => {
    try {
        // Log the request for debugging
        logger.info(`Public description generation requested by user ${req.user.id} (${req.user.email})`);

        const { name, description, targetAudience } = req.body;

        if (!name || !description) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'Tool name and description are required'
            });
        }

        const prompt = `You are an SEO expert and technical writer. Generate a compelling, SEO-friendly public description for this AI tool.

Tool Name: ${name}
Internal Description: ${description}
Target Audience: ${targetAudience || 'general'}

Requirements:
1. Keep it between 120-160 characters (optimal for meta descriptions)
2. Include relevant keywords naturally
3. Make it engaging and action-oriented
4. Focus on benefits to the user
5. Avoid technical jargon unless targeting professionals
6. Include a subtle call-to-action
7. Do NOT mention that this is an AI tool or use phrases like "AI-powered" unless absolutely necessary

Generate ONLY the description text, nothing else.`;

        const response = await anthropic.messages.create({
            model: MODEL,
            max_tokens: 200,
            temperature: 0.7,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const publicDescription = response.content[0].text.trim();

        // Log the generation
        const inputTokens = response.usage?.input_tokens || 0;
        const outputTokens = response.usage?.output_tokens || 0;
        const costEstimate = (inputTokens * 0.000003) + (outputTokens * 0.000015); // Claude pricing

        await query(
            `INSERT INTO ai_generation_logs (
                user_id, generation_type, model_used,
                tokens_input, tokens_output, cost_estimate,
                response_metadata, success, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())`,
            [
                req.user.id,
                'generate_public_description',
                MODEL,
                inputTokens,
                outputTokens,
                costEstimate,
                JSON.stringify({
                    name,
                    description,
                    targetAudience,
                    publicDescription,
                    usage: response.usage
                }),
                true
            ]
        );

        res.json({
            success: true,
            publicDescription
        });

    } catch (error) {
        logger.error('Error generating public description:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: 'Failed to generate public description'
        });
    }
});

/**
 * POST /api/prompt-engineer/enhanced-demo/collaborate
 * Process user selections from collaboration step and generate final tool
 */
router.post('/collaborate', authenticate, async (req, res) => {
    try {
        const {
            name,
            description,
            public_description, // SEO-friendly public description
            analysis, // AI analysis from step 1
            userSelections, // User's choices from collaboration UI
            enable_public_gallery = false, // Gallery setting
            toolIsPublic = true, // Privacy setting (default: public)
            enablePdfDownload = false, // PDF export/storage
            enableImageGeneration = false // Image generation capability
        } = req.body;

        const userId = req.user.id;

        if (!name || !description || !analysis || !userSelections) {
            return res.status(400).json({
                error: 'Missing required fields',
                message: 'Name, description, analysis, and user selections are required'
            });
        }

        // Generate the ACTUAL functional tool based on user selections
        const toolGenerationPrompt = `You are creating a fully functional AI tool based on these requirements:

Tool Name: ${name}
Tool Purpose: ${description}

User Selected Configuration:
- Input Fields: ${JSON.stringify(userSelections.selectedFields || [])}
- Complexity Level: ${userSelections.complexity || 'moderate'}
- Features: ${JSON.stringify(userSelections.features || [])}
- Output Style: ${userSelections.outputStyle || 'detailed'}

CRITICAL INSTRUCTIONS:
1. Create a prompt_system that defines what the tool DOES, not how it works internally
2. Create a prompt_template with {{placeholders}} for the actual tool execution
3. The tool should PERFORM its intended function, not explain its architecture

For a "Random Fact Generator", the prompt should generate random facts.
For a "Story Writer", the prompt should write stories.
For a "Code Assistant", the prompt should help with code.

Return a JSON object with:
{
    "prompt_system": "The AI's role and behavior for DOING the task",
    "prompt_template": "Template with {{placeholders}} for execution",
    "execution_prompt": "What the AI should actually do when run"
}

Be specific and functional. The tool must DO its job, not describe how it would do it.`;

        const response = await anthropic.messages.create({
            model: MODEL,
            max_tokens: 2000,
            temperature: 0.5,
            messages: [{ role: 'user', content: toolGenerationPrompt }]
        });

        const content = response.content[0].text;
        let generatedPrompts;

        try {
            const jsonMatch = content.match(/{[\s\S]*}/);
            if (jsonMatch) {
                generatedPrompts = JSON.parse(jsonMatch[0]);
            } else {
                throw new Error('No valid JSON in response');
            }
        } catch (parseError) {
            logger.error('Failed to parse prompts:', parseError);
            // Fallback to functional prompts
            generatedPrompts = {
                prompt_system: `You are a ${name}. ${description}. Provide direct, functional responses based on user input.`,
                prompt_template: `Based on the input provided, generate appropriate output for: {{user_input}}`,
                execution_prompt: `Execute the ${name} functionality directly without meta-commentary.`
            };
        }

        // Generate slug
        const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-' + Date.now();

        const projectId = uuidv4();

        // Create the project with FUNCTIONAL prompts and new feature flags
        // CRITICAL FIX: Save all feature settings to metadata JSONB column
        // (enable_public_gallery, enable_pdf_download, enable_image_generation are NOT database columns)
        await query(
            `INSERT INTO projects (
                id, user_id, name, slug, description,
                prompt_system, prompt_template,
                version, category, metadata, is_published, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())`,
            [
                projectId,
                userId,
                name,
                slug,
                description,
                generatedPrompts.prompt_system,
                generatedPrompts.prompt_template,
                '3.5.0',
                analysis.suggestedCategory || 'utility',
                JSON.stringify({
                    enhanced_demo: true,
                    publicDescription: public_description || description,
                    analysis,
                    userSelections,
                    generatedPrompts,
                    created_via: 'enhanced-demo-collaborate-v3.5.0',
                    enable_public_gallery: enable_public_gallery,
                    enable_pdf_download: enablePdfDownload,
                    enable_image_generation: enableImageGeneration,
                    is_public: toolIsPublic,
                    features: {
                        pdf_export: enablePdfDownload,
                        image_generation: enableImageGeneration,
                        public_gallery: enable_public_gallery,
                        privacy: toolIsPublic ? 'public' : 'private'
                    }
                }),
                toolIsPublic // Set is_published based on privacy setting
            ]
        );

        // Create the selected fields
        const createdFields = [];
        const selectedFields = userSelections.selectedFields || [];

        for (let i = 0; i < selectedFields.length; i++) {
            const field = selectedFields[i];
            const fieldId = uuidv4();

            await query(
                `INSERT INTO project_fields (
                    id, project_id, field_type, field_name, field_label,
                    field_placeholder, field_description, field_required,
                    sort_order, metadata, created_at, updated_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())`,
                [
                    fieldId,
                    projectId,
                    field.type || 'text',
                    field.name,
                    field.label,
                    field.placeholder || `Enter ${field.label.toLowerCase()}`,
                    field.helpText || '',
                    field.required || false,
                    i,
                    JSON.stringify({
                        weight: field.weight || 50,
                        isPremium: field.isPremium || false
                    })
                ]
            );

            // Add choices for select/radio/checkbox fields
            if ((field.type === 'select' || field.type === 'radio' || field.type === 'checkbox') && field.choices) {
                for (let j = 0; j < field.choices.length; j++) {
                    const choice = field.choices[j];
                    await query(
                        `INSERT INTO project_choices (
                            id, field_id, choice_value, choice_label,
                            choice_weight, sort_order, created_at
                        ) VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
                        [
                            uuidv4(),
                            fieldId,
                            typeof choice === 'string' ? choice.toLowerCase().replace(/\s+/g, '_') : choice.value,
                            typeof choice === 'string' ? choice : choice.label,
                            1.0,
                            j
                        ]
                    );
                }
            }

            createdFields.push({ id: fieldId, ...field });
        }

        // Log the generation
        await query(
            `INSERT INTO ai_generation_logs (
                user_id, project_id, generation_type, model_used,
                tokens_input, tokens_output, success, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, TRUE, NOW())`,
            [userId, projectId, 'enhanced_demo_collaboration', MODEL,
             response.usage?.input_tokens || 0, response.usage?.output_tokens || 0]
        );

        res.json({
            success: true,
            data: {
                project: {
                    id: projectId,
                    name,
                    slug,
                    url: `/tools/${slug}`
                },
                prompts: generatedPrompts,
                fields: createdFields,
                message: 'Tool successfully generated with functional capabilities!'
            }
        });

    } catch (error) {
        logger.error('Collaboration generation error:', error);
        res.status(500).json({
            error: 'Generation failed',
            message: error.message || 'Could not generate tool from collaboration'
        });
    }
});

/**
 * POST /api/prompt-engineer/enhanced-demo/suggest-fields
 * AI-powered field recommendation based on tool description and existing fields
 */
router.post('/suggest-fields', authenticate, async (req, res) => {
    try {
        const { description, existingFields = [], toolType = 'general' } = req.body;
        const userId = req.user.id;

        // Validation
        if (!description || typeof description !== 'string' || description.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'Tool description is required and must be a non-empty string'
            });
        }

        if (!Array.isArray(existingFields)) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'existingFields must be an array'
            });
        }

        // Build existing fields summary for AI context
        const existingFieldsSummary = existingFields.length > 0
            ? existingFields.map(f => `- ${f.label} (${f.type}): ${f.helpText || 'No description'}`).join('\n')
            : 'No existing fields yet';

        const suggestionPrompt = `You are an expert UX designer and AI tool architect analyzing a tool to suggest additional input fields.

Tool Description: "${description}"
Tool Type: ${toolType}
Existing Fields:
${existingFieldsSummary}

Your task: Analyze this tool and suggest 2-4 additional input fields that would enhance its functionality, user experience, or output quality.

CRITICAL GUIDELINES:
1. DO NOT suggest fields that already exist (check the existing fields list carefully)
2. Suggest fields that are TRULY valuable and not redundant
3. Consider fields that would provide:
   - Better context for AI processing
   - More personalized results
   - Enhanced output quality
   - Better user targeting
4. If the tool already has comprehensive field coverage, suggest ONLY 1-2 highly valuable additions (or return empty array)
5. Mark fields as premium if they provide advanced/specialized capabilities worth monetizing

Return a JSON object with this EXACT structure:
{
  "suggestedFields": [
    {
      "label": "Field Display Name",
      "name": "field_internal_name",
      "type": "text|textarea|select|number|checkbox|radio",
      "required": boolean,
      "helpText": "Clear user guidance explaining what to enter",
      "placeholder": "Example input",
      "isPremium": boolean,
      "weight": number (0-100, for calculation-based tools),
      "choices": [{value: "val", label: "Label"}] // ONLY for select/radio/checkbox
    }
  ],
  "reasoning": "Brief explanation of why these fields add value"
}

Field Type Guidelines:
- text: Short inputs (name, title, keyword)
- textarea: Long-form content (descriptions, paragraphs)
- select: Choose one from predefined options
- number: Numeric inputs (age, budget, rating)
- checkbox: Multiple selections from options
- radio: Single selection with explicit options

Return ONLY valid JSON. No markdown, no code blocks, no explanations outside JSON.`;

        const response = await anthropic.messages.create({
            model: MODEL,
            max_tokens: 2000,
            temperature: 0.6,
            messages: [{ role: 'user', content: suggestionPrompt }]
        });

        const content = response.content[0].text;

        // Parse AI response
        let suggestions;
        try {
            const jsonMatch = content.match(/{[\s\S]*}/);
            if (jsonMatch) {
                suggestions = JSON.parse(jsonMatch[0]);
            } else {
                throw new Error('No valid JSON in AI response');
            }
        } catch (parseError) {
            logger.error('Failed to parse field suggestions:', parseError);
            return res.status(500).json({
                success: false,
                error: 'AI response parsing failed',
                message: 'AI generated invalid field suggestion format. Please try again.'
            });
        }

        // Validate response structure
        if (!suggestions.suggestedFields || !Array.isArray(suggestions.suggestedFields)) {
            return res.status(500).json({
                success: false,
                error: 'Invalid AI response',
                message: 'AI did not return valid field suggestions'
            });
        }

        // Validate each suggested field
        const validatedFields = [];
        for (const field of suggestions.suggestedFields) {
            // Required field properties
            if (!field.label || !field.name || !field.type) {
                logger.warn('Skipping invalid field suggestion:', field);
                continue;
            }

            // Validate field type
            const validTypes = ['text', 'textarea', 'select', 'number', 'checkbox', 'radio'];
            if (!validTypes.includes(field.type)) {
                logger.warn(`Invalid field type "${field.type}", defaulting to "text"`);
                field.type = 'text';
            }

            // Ensure choices exist for select/radio/checkbox
            if (['select', 'radio', 'checkbox'].includes(field.type) && (!field.choices || !Array.isArray(field.choices))) {
                logger.warn(`Field "${field.name}" of type "${field.type}" missing choices, skipping`);
                continue;
            }

            validatedFields.push({
                label: field.label,
                name: field.name,
                type: field.type,
                required: field.required || false,
                helpText: field.helpText || '',
                placeholder: field.placeholder || '',
                isPremium: field.isPremium || false,
                weight: field.weight || 50,
                choices: field.choices || []
            });
        }

        // Log the AI generation
        await query(
            `INSERT INTO ai_generation_logs (
                user_id, generation_type, prompt_used, model_used,
                tokens_input, tokens_output, cost_estimate,
                response_metadata, success, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())`,
            [
                userId,
                'field_suggestions',
                suggestionPrompt,
                MODEL,
                response.usage?.input_tokens || 0,
                response.usage?.output_tokens || 0,
                calculateCost(response.usage),
                JSON.stringify({ suggestions, validatedCount: validatedFields.length }),
                true
            ]
        );

        res.json({
            success: true,
            data: {
                suggestedFields: validatedFields,
                reasoning: suggestions.reasoning || 'AI-recommended fields to enhance tool functionality',
                metadata: {
                    aiModel: MODEL,
                    tokensUsed: response.usage?.total_tokens || 0,
                    estimatedCost: calculateCost(response.usage)
                }
            }
        });

    } catch (error) {
        logger.error('Field suggestion error:', error);
        res.status(500).json({
            success: false,
            error: 'Field suggestion failed',
            message: error.message || 'Could not generate field suggestions'
        });
    }
});

/**
 * POST /api/prompt-engineer/enhanced-demo/create-custom-field
 * AI-powered custom field creation from user description
 */
router.post('/create-custom-field', authenticate, async (req, res) => {
    try {
        const {
            toolDescription,
            fieldSuggestion,
            isPremium = false,
            existingFields = []
        } = req.body;
        const userId = req.user.id;

        // Validation
        if (!toolDescription || typeof toolDescription !== 'string' || toolDescription.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'toolDescription is required and must be a non-empty string'
            });
        }

        if (!fieldSuggestion || typeof fieldSuggestion !== 'string' || fieldSuggestion.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'fieldSuggestion is required and must be a non-empty string'
            });
        }

        if (typeof isPremium !== 'boolean') {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'isPremium must be a boolean'
            });
        }

        if (!Array.isArray(existingFields)) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'existingFields must be an array'
            });
        }

        // Build existing fields summary
        const existingFieldsSummary = existingFields.length > 0
            ? existingFields.map(f => `- ${f.label} (${f.type})`).join('\n')
            : 'No existing fields';

        const creationPrompt = `You are an expert UX designer creating a custom input field for an AI tool based on a user's description.

Tool Purpose: "${toolDescription}"
User's Field Request: "${fieldSuggestion}"
Premium Field: ${isPremium ? 'YES - this should be a high-value, advanced field' : 'NO - standard field'}

Existing Fields (do NOT duplicate):
${existingFieldsSummary}

Your task: Create a single, perfectly configured field based on the user's request.

CRITICAL INSTRUCTIONS:
1. Choose the MOST appropriate field type for what the user described
2. Create clear, professional labels and help text
3. If field type requires choices (select/radio/checkbox), provide 3-7 meaningful options
4. Ensure the field integrates well with the tool's purpose
5. Set appropriate weight (0-100) based on field importance
6. Provide helpful placeholder text
7. Use snake_case for internal field name (e.g., "target_audience" not "targetAudience")

Return a JSON object with this EXACT structure:
{
  "field": {
    "label": "Field Display Name",
    "name": "field_internal_name",
    "type": "text|textarea|select|number|checkbox|radio",
    "required": boolean (true if essential to tool function),
    "helpText": "Clear guidance explaining what to enter and why it's useful",
    "placeholder": "Example input to guide the user",
    "isPremium": ${isPremium},
    "weight": number (0-100, higher for more important fields),
    "choices": [{value: "option_value", label: "Option Label"}] // ONLY include if type is select/radio/checkbox
  },
  "integrationSuggestion": "Brief note on how this field enhances the tool"
}

Field Type Selection Guide:
- text: Short inputs (1-2 words) - names, keywords, titles
- textarea: Long-form content (sentences/paragraphs) - descriptions, stories, articles
- select: Choose ONE from predefined options - dropdown selection
- number: Numeric values - age, budget, quantity, rating
- checkbox: Select MULTIPLE from options - multiple choices allowed
- radio: Choose ONE from visible options - single selection with all options shown

IMPORTANT: If type is select/radio/checkbox, you MUST include "choices" array with at least 3 options.
IMPORTANT: Each choice must have both "value" (internal) and "label" (display) properties.

Return ONLY valid JSON. No markdown, no code blocks, no explanations outside JSON.`;

        const response = await anthropic.messages.create({
            model: MODEL,
            max_tokens: 1500,
            temperature: 0.5,
            messages: [{ role: 'user', content: creationPrompt }]
        });

        const content = response.content[0].text;

        // Parse AI response
        let fieldData;
        try {
            const jsonMatch = content.match(/{[\s\S]*}/);
            if (jsonMatch) {
                fieldData = JSON.parse(jsonMatch[0]);
            } else {
                throw new Error('No valid JSON in AI response');
            }
        } catch (parseError) {
            logger.error('Failed to parse custom field:', parseError);
            return res.status(500).json({
                success: false,
                error: 'AI response parsing failed',
                message: 'AI generated invalid field format. Please try again with a clearer description.'
            });
        }

        // Validate response structure
        if (!fieldData.field) {
            return res.status(500).json({
                success: false,
                error: 'Invalid AI response',
                message: 'AI did not return a valid field definition'
            });
        }

        const field = fieldData.field;

        // Validate required field properties
        if (!field.label || !field.name || !field.type) {
            return res.status(500).json({
                success: false,
                error: 'Incomplete field definition',
                message: 'AI-generated field is missing required properties (label, name, or type)'
            });
        }

        // Validate field type
        const validTypes = ['text', 'textarea', 'select', 'number', 'checkbox', 'radio'];
        if (!validTypes.includes(field.type)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid field type',
                message: `Field type must be one of: ${validTypes.join(', ')}`
            });
        }

        // Validate choices for select/radio/checkbox
        if (['select', 'radio', 'checkbox'].includes(field.type)) {
            if (!field.choices || !Array.isArray(field.choices) || field.choices.length < 2) {
                return res.status(500).json({
                    success: false,
                    error: 'Invalid field configuration',
                    message: `Fields of type "${field.type}" require at least 2 choices`
                });
            }

            // Validate each choice
            for (const choice of field.choices) {
                if (!choice.value || !choice.label) {
                    return res.status(500).json({
                        success: false,
                        error: 'Invalid choice format',
                        message: 'Each choice must have both "value" and "label" properties'
                    });
                }
            }
        }

        // Build validated field object
        const validatedField = {
            label: field.label,
            name: field.name,
            type: field.type,
            required: field.required || false,
            helpText: field.helpText || '',
            placeholder: field.placeholder || '',
            isPremium: isPremium, // Use the user-specified value, not AI's suggestion
            weight: Math.min(Math.max(field.weight || 50, 0), 100), // Clamp between 0-100
            choices: field.choices || []
        };

        // Log the AI generation
        await query(
            `INSERT INTO ai_generation_logs (
                user_id, generation_type, prompt_used, model_used,
                tokens_input, tokens_output, cost_estimate,
                response_metadata, success, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())`,
            [
                userId,
                'custom_field_creation',
                creationPrompt,
                MODEL,
                response.usage?.input_tokens || 0,
                response.usage?.output_tokens || 0,
                calculateCost(response.usage),
                JSON.stringify({ field: validatedField, integrationSuggestion: fieldData.integrationSuggestion }),
                true
            ]
        );

        res.json({
            success: true,
            data: {
                field: validatedField,
                integrationSuggestion: fieldData.integrationSuggestion || 'This field enhances your tool based on your specifications',
                metadata: {
                    aiModel: MODEL,
                    tokensUsed: response.usage?.total_tokens || 0,
                    estimatedCost: calculateCost(response.usage)
                }
            }
        });

    } catch (error) {
        logger.error('Custom field creation error:', error);
        res.status(500).json({
            success: false,
            error: 'Custom field creation failed',
            message: error.message || 'Could not create custom field'
        });
    }
});

/**
 * POST /api/prompt-engineer/enhanced-demo/generate-layered
 * Generate tool with multi-layered prompt architecture
 */
router.post('/generate-layered', authenticate, async (req, res) => {
    try {
        const {
            name,
            description,
            architecture, // from analysis
            fields,
            enableCalculations,
            enableMonetization,
            enablePublicGallery = false,
            enablePdfDownload = false,
            toolIsPublic = true // Default to public for backward compatibility
        } = req.body;

        const userId = req.user.id;

        if (!name || !description) {
            return res.status(400).json({
                error: 'Missing required fields',
                message: 'Name and description are required'
            });
        }

        // Generate slug
        const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '-');

        // Check if slug exists
        const slugCheck = await query(
            'SELECT id FROM projects WHERE slug = $1 AND user_id = $2',
            [slug, userId]
        );

        if (slugCheck.rows.length > 0) {
            return res.status(400).json({
                error: 'Tool name already exists',
                message: 'Please choose a different name'
            });
        }

        const projectId = uuidv4();

        // Generate multi-layered prompts
        const prompts = await generateMultiLayeredPrompts({
            name,
            description,
            architecture: architecture || { approach: 'multi-layered', layers: 3 },
            fields: fields || []
        });

        // Create project with PDF download capability and privacy metadata
        // CRITICAL FIX: Save all feature settings to metadata JSONB column
        // (enable_public_gallery is NOT a database column)
        await query(
            `INSERT INTO projects (
                id, user_id, name, slug, description,
                prompt_system, prompt_template,
                version, category, metadata, is_published, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())`,
            [
                projectId,
                userId,
                name,
                slug,
                description,
                prompts.master,
                prompts.template,
                '3.5.0',
                architecture?.category || 'utility',
                JSON.stringify({
                    enhanced_demo: true,
                    architecture,
                    prompts_layered: prompts,
                    created_via: 'enhanced-demo-v3.5.0',
                    enable_public_gallery: enablePublicGallery,
                    enable_pdf_download: enablePdfDownload,
                    is_public: toolIsPublic,
                    features: {
                        pdf_export: enablePdfDownload,
                        calculations: enableCalculations,
                        monetization: enableMonetization,
                        public_gallery: enablePublicGallery,
                        privacy: toolIsPublic ? 'public' : 'private'
                    }
                }),
                toolIsPublic // Set is_published based on privacy setting
            ]
        );

        // Create fields
        const createdFields = [];
        for (let i = 0; i < fields.length; i++) {
            const field = fields[i];
            const fieldId = uuidv4();

            await query(
                `INSERT INTO project_fields (
                    id, project_id, field_type, field_name, field_label,
                    field_placeholder, field_description, field_required,
                    sort_order, metadata, created_at, updated_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())`,
                [
                    fieldId,
                    projectId,
                    field.type || 'text',
                    field.name,
                    field.label,
                    field.placeholder || '',
                    field.helpText || '',
                    field.required || false,
                    i,
                    JSON.stringify({
                        weight: field.weight || 50,
                        isPremium: field.isPremium || false,
                        monetizationValue: field.monetizationValue || 'standard'
                    })
                ]
            );

            // CRITICAL FIX: Create choices for select/checkbox/radio fields
            if (field.type === 'select' || field.type === 'checkbox' || field.type === 'radio') {
                // Support both "choices" (new format) and "options" (legacy format)
                const choicesArray = field.choices || field.options;

                if (choicesArray && Array.isArray(choicesArray)) {
                    for (let j = 0; j < choicesArray.length; j++) {
                        const choice = choicesArray[j];
                        // Handle both object format {value, label} and string format
                        const choiceLabel = typeof choice === 'string' ? choice : (choice.label || choice);
                        const choiceValue = typeof choice === 'string'
                            ? choice.toLowerCase().replace(/[^a-z0-9]/g, '_')
                            : (choice.value || choiceLabel.toLowerCase().replace(/[^a-z0-9]/g, '_'));

                        await query(
                            `INSERT INTO project_choices (
                                id, field_id, choice_value, choice_label,
                                choice_weight, sort_order, created_at
                            ) VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
                            [
                                uuidv4(),
                                fieldId,
                                choiceValue,
                                choiceLabel,
                                (typeof choice === 'object' ? choice.weight : null) || 1.0,
                                j
                            ]
                        );
                    }
                } else {
                    // Log warning if choices are missing for these field types
                    logger.warn(`Field "${field.name}" of type "${field.type}" is missing choices/options array`);
                }
            }

            // Create field permissions if premium
            if (field.isPremium && enableMonetization) {
                await query(
                    `INSERT INTO field_permissions (
                        id, field_id, access_level, upgrade_prompt, created_at, updated_at
                    ) VALUES ($1, $2, $3, $4, NOW(), NOW())`,
                    [
                        uuidv4(),
                        fieldId,
                        'premium',
                        `Unlock "${field.label}" with Premium access for enhanced ${field.monetizationValue} capabilities`
                    ]
                );
            }

            createdFields.push({ id: fieldId, ...field });
        }

        // Create calculation rules if enabled
        if (enableCalculations && architecture?.calculationStrategy) {
            const calcStrategy = architecture.calculationStrategy;
            await query(
                `INSERT INTO calculation_rules (
                    id, project_id, rule_name, rule_type, base_score,
                    score_ranges, factor_weights, is_active, created_at, updated_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, NOW(), NOW())`,
                [
                    uuidv4(),
                    projectId,
                    `${name} Calculation Rules`,
                    calcStrategy.type || 'weighted',
                    calcStrategy.baseScore || 50,
                    JSON.stringify(calcStrategy.interpretation?.ranges || []),
                    JSON.stringify(calcStrategy.factors || {})
                ]
            );
        }

        // Store layered prompts
        if (prompts.layers) {
            for (const layer of prompts.layers) {
                await query(
                    `INSERT INTO tool_prompts_layered (
                        id, project_id, layer_type, layer_name, layer_order,
                        prompt_text, system_context, model, temperature, max_tokens,
                        is_active, created_at, updated_at
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, TRUE, NOW(), NOW())`,
                    [
                        uuidv4(),
                        projectId,
                        layer.type,
                        layer.name,
                        layer.order,
                        layer.prompt,
                        layer.context || '',
                        MODEL,
                        layer.temperature || 0.7,
                        layer.maxTokens || 2000
                    ]
                );
            }
        }

        // Log generation
        await query(
            `INSERT INTO ai_generation_logs (
                user_id, project_id, generation_type, model_used, success, created_at
            ) VALUES ($1, $2, $3, $4, TRUE, NOW())`,
            [userId, projectId, 'enhanced_demo_generation', MODEL]
        );

        res.json({
            success: true,
            data: {
                project: {
                    id: projectId,
                    name,
                    slug,
                    url: `/tools/${slug}`
                },
                prompts,
                fields: createdFields,
                architecture,
                message: 'Enhanced tool generated successfully with multi-layered architecture'
            }
        });

    } catch (error) {
        logger.error('Layered generation error:', error);
        res.status(500).json({
            error: 'Generation failed',
            message: error.message || 'Could not generate tool'
        });
    }
});

/**
 * GET /api/prompt-engineer/enhanced-demo/templates
 * Get professional templates
 */
router.get('/templates', authenticate, async (req, res) => {
    try {
        const { category, complexity } = req.query;

        let templatesQuery = 'SELECT * FROM tool_templates WHERE is_active = TRUE';
        const params = [];

        if (category) {
            params.push(category);
            templatesQuery += ` AND category = $${params.length}`;
        }

        if (complexity) {
            params.push(complexity);
            templatesQuery += ` AND complexity_level = $${params.length}`;
        }

        templatesQuery += ' ORDER BY is_featured DESC, usage_count DESC LIMIT 20';

        const result = await query(templatesQuery, params);

        res.json({
            success: true,
            data: {
                templates: result.rows,
                total: result.rows.length
            }
        });

    } catch (error) {
        logger.error('Templates retrieval error:', error);
        res.status(500).json({
            error: 'Failed to retrieve templates',
            message: 'Could not load templates'
        });
    }
});

/**
 * GET /api/prompt-engineer/enhanced-demo/project/:id/architecture
 * View complete multi-layered architecture
 */
router.get('/project/:id/architecture', authenticate, async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        // Get project
        const projectResult = await query(
            'SELECT * FROM projects WHERE id = $1 AND user_id = $2',
            [id, userId]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Project not found',
                message: 'Tool does not exist or access denied'
            });
        }

        const project = projectResult.rows[0];

        // Get layered prompts
        const promptsResult = await query(
            `SELECT * FROM tool_prompts_layered
             WHERE project_id = $1
             ORDER BY layer_order`,
            [id]
        );

        // Get fields
        const fieldsResult = await query(
            `SELECT pf.*, fp.access_level, fp.upgrade_prompt
             FROM project_fields pf
             LEFT JOIN field_permissions fp ON fp.field_id = pf.id
             WHERE pf.project_id = $1
             ORDER BY pf.sort_order`,
            [id]
        );

        // Get calculation rules
        const calcResult = await query(
            'SELECT * FROM calculation_rules WHERE project_id = $1 AND is_active = TRUE',
            [id]
        );

        res.json({
            success: true,
            data: {
                project,
                prompts: {
                    layers: promptsResult.rows,
                    master: project.prompt_system,
                    template: project.prompt_template
                },
                fields: fieldsResult.rows,
                calculations: calcResult.rows[0] || null,
                metadata: project.metadata
            }
        });

    } catch (error) {
        logger.error('Architecture retrieval error:', error);
        res.status(500).json({
            error: 'Failed to retrieve architecture',
            message: 'Could not load tool architecture'
        });
    }
});

/**
 * POST /api/prompt-engineer/enhanced-demo/project/:id/optimize
 * AI-powered optimization of existing tool
 */
router.post('/project/:id/optimize', authenticate, async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        // Verify ownership
        const projectResult = await query(
            'SELECT * FROM projects WHERE id = $1 AND user_id = $2',
            [id, userId]
        );

        if (projectResult.rows.length === 0) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to optimize this tool'
            });
        }

        const project = projectResult.rows[0];

        // Get current analytics
        const analyticsResult = await query(
            `SELECT
                COUNT(*) as total_uses,
                AVG(time_spent_seconds) as avg_time,
                AVG(CASE WHEN completed THEN 1 ELSE 0 END) as completion_rate,
                AVG(satisfaction_rating) as avg_satisfaction
             FROM tool_analytics_v2
             WHERE project_id = $1`,
            [id]
        );

        const analytics = analyticsResult.rows[0];

        // AI optimization analysis
        const optimizationPrompt = `Analyze this AI tool and recommend optimizations:

Tool Name: ${project.name}
Description: ${project.description}
System Prompt: ${project.prompt_system}

Performance Metrics:
- Total Uses: ${analytics.total_uses || 0}
- Avg Completion Time: ${Math.round(analytics.avg_time || 0)} seconds
- Completion Rate: ${Math.round((analytics.completion_rate || 0) * 100)}%
- Satisfaction: ${(analytics.avg_satisfaction || 0).toFixed(1)}/5

Provide optimization recommendations as JSON with:
1. promptImprovements: [{current, suggested, reasoning}]
2. fieldOptimizations: [{field, suggestion, impact}]
3. architectureChanges: [{component, change, benefit}]
4. abTestSuggestions: [{test_name, variants, hypothesis}]
5. overallScore: number (0-100) - current optimization level
6. estimatedImpact: {completion_rate_delta: "+X%", satisfaction_delta: "+X%"}

Return ONLY valid JSON.`;

        const response = await anthropic.messages.create({
            model: MODEL,
            max_tokens: MAX_TOKENS,
            temperature: 0.4,
            messages: [{ role: 'user', content: optimizationPrompt }]
        });

        const content = response.content[0].text;
        const jsonMatch = content.match(/{[\s\S]*}/);

        let optimizations;
        if (jsonMatch) {
            optimizations = JSON.parse(jsonMatch[0]);
        } else {
            throw new Error('Invalid optimization response');
        }

        // Log optimization analysis
        await query(
            `INSERT INTO ai_optimization_metrics (
                project_id, optimization_type, status, before_state,
                improvement_metrics, ai_confidence, recommendation,
                started_at, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())`,
            [
                id,
                'full_optimization',
                'completed',
                JSON.stringify({ project, analytics }),
                JSON.stringify(optimizations.estimatedImpact || {}),
                optimizations.overallScore || 0,
                JSON.stringify(optimizations)
            ]
        );

        res.json({
            success: true,
            data: {
                optimizations,
                currentPerformance: analytics,
                aiModel: MODEL,
                message: 'Optimization analysis complete'
            }
        });

    } catch (error) {
        logger.error('Optimization error:', error);
        res.status(500).json({
            error: 'Optimization failed',
            message: error.message || 'Could not optimize tool'
        });
    }
});

/**
 * GET /api/prompt-engineer/enhanced-demo/stats
 * Dashboard statistics for Enhanced Demo landing page
 */
router.get('/stats', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;

        // Get total tools created via Enhanced Demo
        const toolsResult = await query(
            `SELECT COUNT(*) as total
             FROM projects
             WHERE user_id = $1 AND metadata->>'enhanced_demo' = 'true'`,
            [userId]
        );

        // Get deployments count
        const deploymentsResult = await query(
            `SELECT COUNT(*) as total
             FROM deployments d
             JOIN projects p ON p.id = d.project_id
             WHERE p.user_id = $1 AND p.metadata->>'enhanced_demo' = 'true'
               AND d.status = 'active'`,
            [userId]
        );

        // Get average layer count
        const layersResult = await query(
            `SELECT AVG(layer_count) as avg_layers
             FROM (
                 SELECT project_id, COUNT(*) as layer_count
                 FROM tool_prompts_layered tpl
                 JOIN projects p ON p.id = tpl.project_id
                 WHERE p.user_id = $1 AND p.metadata->>'enhanced_demo' = 'true'
                 GROUP BY project_id
             ) subq`,
            [userId]
        );

        // Get optimization score (average from ai_optimization_metrics)
        const optimizationResult = await query(
            `SELECT AVG(ai_confidence) as avg_score
             FROM ai_optimization_metrics aom
             JOIN projects p ON p.id = aom.project_id
             WHERE p.user_id = $1 AND p.metadata->>'enhanced_demo' = 'true'
               AND aom.status = 'completed'`,
            [userId]
        );

        res.json({
            success: true,
            data: {
                totalTools: parseInt(toolsResult.rows[0]?.total || 0),
                deployments: parseInt(deploymentsResult.rows[0]?.total || 0),
                avgLayers: parseFloat(layersResult.rows[0]?.avg_layers || 0).toFixed(1),
                optimizationScore: parseFloat(optimizationResult.rows[0]?.avg_score || 0).toFixed(0)
            }
        });
    } catch (error) {
        logger.error('Stats retrieval error:', error);
        res.status(500).json({
            error: 'Failed to retrieve statistics',
            message: 'Could not load dashboard stats'
        });
    }
});

/**
 * GET /api/prompt-engineer/enhanced-demo/tools
 * List user's Enhanced Demo tools with filtering and pagination
 */
router.get('/tools', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role;
        const { search, category, status, page = 1, limit = 12, scope = 'own' } = req.query;

        let toolsQuery = `
            SELECT
                p.id,
                p.name,
                p.slug,
                p.description,
                p.category,
                p.metadata,
                p.is_published,
                p.created_at,
                p.updated_at,
                p.user_id,
                u.email as creator_email,
                COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), u.email) as creator_name,
                (SELECT COUNT(*) FROM tool_prompts_layered WHERE project_id = p.id) as layer_count,
                (SELECT COUNT(*) FROM project_fields WHERE project_id = p.id) as field_count,
                (SELECT COUNT(*) FROM deployments WHERE project_id = p.id AND status = 'active') as deployment_count,
                (SELECT COUNT(*) FROM tool_analytics_v2 WHERE project_id = p.id) as usage_count,
                d.id as deployment_id,
                d.subdomain as deployment_subdomain,
                d.status as deployment_status
            FROM projects p
            LEFT JOIN deployments d ON d.project_id = p.id AND d.status = 'active'
            LEFT JOIN users u ON u.id = p.user_id
            WHERE p.metadata->>'enhanced_demo' = 'true'
        `;
        const params = [];
        let paramIndex = 1;

        // Scope-based filtering
        if (scope === 'own') {
            // my-tool-manager.html: Only show user's own tools
            toolsQuery += ` AND p.user_id = $${paramIndex}`;
            params.push(userId);
            paramIndex++;
        } else if (scope === 'managed') {
            // system-tool-manager.html: Show tools based on role
            if (userRole === 'superadmin') {
                // SUPERADMIN BYPASS: See ALL tools in the system (no filter added)
                logger.debug('Superadmin accessing managed scope - showing all tools');
            } else if (userRole === 'admin') {
                // Admin sees tools from their client's users only
                toolsQuery += ` AND p.user_id IN (
                    SELECT id FROM users WHERE client_id = (
                        SELECT client_id FROM users WHERE id = $${paramIndex}
                    )
                )`;
                params.push(userId);
                paramIndex++;
            } else {
                // Regular users shouldn't access system-tool-manager
                // Fallback to own tools only
                logger.warn(`Regular user ${userId} attempting to access managed scope - restricting to own tools`);
                toolsQuery += ` AND p.user_id = $${paramIndex}`;
                params.push(userId);
                paramIndex++;
            }
        } else {
            // Default scope: own tools only
            toolsQuery += ` AND p.user_id = $${paramIndex}`;
            params.push(userId);
            paramIndex++;
        }

        if (search) {
            params.push(`%${search}%`);
            toolsQuery += ` AND (p.name ILIKE $${paramIndex} OR p.description ILIKE $${paramIndex})`;
            paramIndex++;
        }

        if (category) {
            params.push(category);
            toolsQuery += ` AND p.category = $${paramIndex}`;
            paramIndex++;
        }

        if (status === 'published') {
            toolsQuery += ` AND p.is_published = true`;
        } else if (status === 'unpublished') {
            toolsQuery += ` AND p.is_published = false`;
        }

        // Get total count
        const countQuery = toolsQuery.replace(/SELECT[\s\S]*FROM/, 'SELECT COUNT(*) as total FROM');
        const countResult = await query(countQuery, params);
        const totalTools = parseInt(countResult.rows[0]?.total || 0);

        // Add pagination
        const offset = (parseInt(page) - 1) * parseInt(limit);
        toolsQuery += ` ORDER BY p.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
        params.push(parseInt(limit), offset);

        const result = await query(toolsQuery, params);

        res.json({
            success: true,
            data: {
                tools: result.rows,
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total: totalTools,
                    totalPages: Math.ceil(totalTools / parseInt(limit))
                }
            }
        });
    } catch (error) {
        logger.error('Tools retrieval error:', error);
        res.status(500).json({
            error: 'Failed to retrieve tools',
            message: 'Could not load tools list'
        });
    }
});

/**
 * GET /api/prompt-engineer/enhanced-demo/tools/:id
 * Get individual Enhanced Demo tool details
 */
router.get('/tools/:id', authenticate, async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        // Get tool details
        // CRITICAL FIX: enable_public_gallery and gallery_settings are in metadata, NOT direct columns
        const toolResult = await query(
            `SELECT
                p.id,
                p.name,
                p.slug,
                p.description,
                p.category,
                p.metadata,
                p.is_published,
                p.created_at,
                p.updated_at,
                (SELECT COUNT(*) FROM tool_prompts_layered WHERE project_id = p.id) as layer_count,
                (SELECT COUNT(*) FROM project_fields WHERE project_id = p.id) as field_count,
                (SELECT COUNT(*) FROM deployments WHERE project_id = p.id AND status = 'active') as deployment_count,
                (SELECT COUNT(*) FROM tool_analytics_v2 WHERE project_id = p.id) as usage_count,
                d.id as deployment_id,
                d.subdomain as deployment_subdomain,
                d.status as deployment_status
            FROM projects p
            LEFT JOIN deployments d ON d.project_id = p.id AND d.status = 'active'
            WHERE p.id = $1 AND p.user_id = $2`,
            [id, userId]
        );

        if (toolResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found',
                message: 'Tool does not exist or access denied'
            });
        }

        res.json({
            success: true,
            data: {
                tool: toolResult.rows[0]
            }
        });
    } catch (error) {
        logger.error('Tool retrieval error:', error);
        res.status(500).json({
            error: 'Failed to retrieve tool',
            message: 'Could not load tool details'
        });
    }
});

/**
 * PUT /api/prompt-engineer/enhanced-demo/tools/:id
 * Update Enhanced Demo tool
 */
router.put('/tools/:id', authenticate, async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { name, description, category, is_published, enable_public_gallery, gallery_settings } = req.body;

        // Verify ownership and get current metadata
        const ownershipCheck = await query(
            'SELECT id, metadata FROM projects WHERE id = $1 AND user_id = $2',
            [id, userId]
        );

        if (ownershipCheck.rows.length === 0) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to update this tool'
            });
        }

        // Build update query dynamically
        const updates = [];
        const params = [id];
        let paramIndex = 2;

        // Track if metadata needs updating
        let metadataUpdates = {};
        const currentMetadata = ownershipCheck.rows[0].metadata || {};

        if (name !== undefined) {
            updates.push(`name = $${paramIndex}`);
            params.push(name);
            paramIndex++;

            // Update slug if name changes
            const newSlug = name.toLowerCase().replace(/[^a-z0-9]/g, '-');
            updates.push(`slug = $${paramIndex}`);
            params.push(newSlug);
            paramIndex++;
        }

        if (description !== undefined) {
            updates.push(`description = $${paramIndex}`);
            params.push(description);
            paramIndex++;
        }

        if (category !== undefined) {
            updates.push(`category = $${paramIndex}`);
            params.push(category);
            paramIndex++;
        }

        if (is_published !== undefined) {
            updates.push(`is_published = $${paramIndex}`);
            params.push(is_published);
            paramIndex++;
        }

        // CRITICAL FIX: enable_public_gallery and gallery_settings go into metadata, NOT direct columns
        if (enable_public_gallery !== undefined) {
            metadataUpdates.enable_public_gallery = enable_public_gallery;
        }

        if (gallery_settings !== undefined) {
            metadataUpdates.gallery_settings = gallery_settings;
        }

        // If metadata needs updating, merge with existing metadata
        if (Object.keys(metadataUpdates).length > 0) {
            const updatedMetadata = {
                ...currentMetadata,
                ...metadataUpdates
            };
            updates.push(`metadata = $${paramIndex}`);
            params.push(JSON.stringify(updatedMetadata));
            paramIndex++;
        }

        if (updates.length === 0) {
            return res.status(400).json({
                error: 'No updates provided',
                message: 'Please provide at least one field to update'
            });
        }

        updates.push(`updated_at = NOW()`);

        const updateQuery = `
            UPDATE projects
            SET ${updates.join(', ')}
            WHERE id = $1
            RETURNING *
        `;

        const result = await query(updateQuery, params);

        res.json({
            success: true,
            data: {
                tool: result.rows[0],
                message: 'Tool updated successfully'
            }
        });
    } catch (error) {
        logger.error('Tool update error:', error);
        res.status(500).json({
            error: 'Update failed',
            message: error.message || 'Could not update tool'
        });
    }
});

/**
 * DELETE /api/prompt-engineer/enhanced-demo/tools/:id
 * Delete Enhanced Demo tool
 */
router.delete('/tools/:id', authenticate, async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        // Verify ownership
        const ownershipCheck = await query(
            'SELECT id, name FROM projects WHERE id = $1 AND user_id = $2',
            [id, userId]
        );

        if (ownershipCheck.rows.length === 0) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to delete this tool'
            });
        }

        const toolName = ownershipCheck.rows[0].name;

        // Get all deployments for this tool to delete the physical files
        const deploymentsResult = await query(
            'SELECT subdomain FROM deployments WHERE project_id = $1',
            [id]
        );

        // Delete deployed files from filesystem
        const fs = require('fs').promises;
        const path = require('path');
        const DEPLOYMENTS_DIR = process.env.DEPLOYMENTS_DIR || path.join(__dirname, '../../deployed-tools');

        for (const deployment of deploymentsResult.rows) {
            const deploymentPath = path.join(DEPLOYMENTS_DIR, deployment.subdomain);
            try {
                await fs.rm(deploymentPath, { recursive: true, force: true });
                logger.info(`Deleted deployed files for subdomain: ${deployment.subdomain}`);
            } catch (fsError) {
                logger.warn(`Failed to delete deployment directory ${deploymentPath}:`, fsError.message);
                // Continue with database cleanup even if file deletion fails
            }
        }

        // Delete related records (cascading delete)
        // Note: Database should have CASCADE rules, but we'll explicitly delete for safety

        // Delete layered prompts
        await query('DELETE FROM tool_prompts_layered WHERE project_id = $1', [id]);

        // Delete field permissions (via fields)
        await query(
            `DELETE FROM field_permissions
             WHERE field_id IN (SELECT id FROM project_fields WHERE project_id = $1)`,
            [id]
        );

        // Delete project choices (via fields)
        await query(
            `DELETE FROM project_choices
             WHERE field_id IN (SELECT id FROM project_fields WHERE project_id = $1)`,
            [id]
        );

        // Delete fields
        await query('DELETE FROM project_fields WHERE project_id = $1', [id]);

        // Delete calculation rules
        await query('DELETE FROM calculation_rules WHERE project_id = $1', [id]);

        // Delete project expertise relationships
        await query('DELETE FROM project_expertise WHERE project_id = $1', [id]);

        // Delete deployments
        await query('DELETE FROM deployments WHERE project_id = $1', [id]);

        // Delete analytics
        await query('DELETE FROM tool_analytics_v2 WHERE project_id = $1', [id]);

        // Delete optimization metrics
        await query('DELETE FROM ai_optimization_metrics WHERE project_id = $1', [id]);

        // Delete AI generation logs
        await query('DELETE FROM ai_generation_logs WHERE project_id = $1', [id]);

        // Delete advertising configuration
        await query('DELETE FROM tool_advertising WHERE tool_id = $1', [id]);

        // Delete advertising analytics
        await query('DELETE FROM advertising_analytics WHERE tool_id = $1', [id]);

        // Finally, delete the project
        await query('DELETE FROM projects WHERE id = $1', [id]);

        res.json({
            success: true,
            data: {
                message: `Tool "${toolName}" deleted successfully`,
                deletedId: id
            }
        });
    } catch (error) {
        logger.error('Tool deletion error:', error);
        res.status(500).json({
            error: 'Deletion failed',
            message: error.message || 'Could not delete tool'
        });
    }
});

// ========================================
// HELPER FUNCTIONS
// ========================================

/**
 * Generate multi-layered prompts
 */
async function generateMultiLayeredPrompts({ name, description, architecture, fields }) {
    const layerCount = architecture.layers || 3;

    const prompts = {
        master: '',
        template: '',
        layers: []
    };

    // Master orchestrator prompt
    prompts.master = `You are the Master AI Orchestrator for "${name}".

Your role: ${description}

Architecture: ${layerCount}-layer processing with ${architecture.approach} approach

Core Responsibilities:
1. Analyze user inputs holistically across all ${fields.length} fields
2. Coordinate processing through ${layerCount} specialized layers
3. Synthesize insights into comprehensive responses
4. Continuously optimize based on user feedback
5. Maintain consistency and quality across all interactions

Processing Strategy:
- Layer 1 (Input Analysis): Parse and validate user data
- Layer 2 (Domain Processing): Apply specialized expertise
- Layer 3 (Synthesis): Generate final coherent response

Quality Standards: Accuracy, Relevance, Clarity, Actionability`;

    // Template for user-facing execution
    const fieldPlaceholders = fields.map(f => `{{${f.name}}}`).join(', ');
    prompts.template = `Based on these inputs: ${fieldPlaceholders}

Provide a comprehensive analysis addressing:
1. Key insights from the provided data
2. Domain-specific recommendations
3. Action items and next steps
4. Relevant considerations or warnings

Structure your response clearly and professionally.`;

    // Generate layer-specific prompts
    prompts.layers = [
        {
            type: 'master',
            name: 'Master Orchestrator',
            order: 0,
            prompt: prompts.master,
            context: 'Coordinates overall tool behavior',
            temperature: 0.7,
            maxTokens: 3000
        }
    ];

    if (layerCount >= 2) {
        prompts.layers.push({
            type: 'specialist',
            name: 'Domain Specialist',
            order: 1,
            prompt: `You are a domain expert specializing in ${architecture.category || 'utility'} tools.
Analyze inputs with deep expertise and provide specialized insights.
Focus on accuracy, best practices, and actionable guidance.`,
            context: 'Provides expert domain analysis',
            temperature: 0.5,
            maxTokens: 2000
        });
    }

    if (layerCount >= 3) {
        prompts.layers.push({
            type: 'synthesis',
            name: 'Synthesis Layer',
            order: 2,
            prompt: `You synthesize outputs from specialist layers into unified, coherent responses.
Combine insights intelligently, resolve contradictions, and present clear conclusions.
Ensure output is well-structured, professional, and user-friendly.`,
            context: 'Combines and refines outputs',
            temperature: 0.6,
            maxTokens: 2500
        });
    }

    if (layerCount >= 4) {
        prompts.layers.push({
            type: 'validation',
            name: 'Quality Validation',
            order: 3,
            prompt: `You validate final outputs for quality, accuracy, and completeness.
Check for errors, inconsistencies, or missing information.
Suggest improvements or flag issues before delivery.`,
            context: 'Validates output quality',
            temperature: 0.3,
            maxTokens: 1000
        });
    }

    return prompts;
}

/**
 * Calculate API cost
 */
function calculateCost(usage) {
    if (!usage) return 0;

    const costs = {
        'claude-sonnet-4-5-20250929': { input: 0.003, output: 0.015 },
        'claude-3-5-sonnet-20241022': { input: 0.003, output: 0.015 },
        'claude-opus-4-1-20250805': { input: 0.015, output: 0.075 }
    };

    const modelCosts = costs[MODEL] || { input: 0.003, output: 0.015 };
    const inputCost = (usage.input_tokens || 0) * modelCosts.input / 1000;
    const outputCost = (usage.output_tokens || 0) * modelCosts.output / 1000;

    return inputCost + outputCost;
}

/**
 * POST /api/prompt-engineer/enhanced-demo/update-all-descriptions
 * Admin endpoint to update all tools with AI-generated public descriptions
 */
router.post('/update-all-descriptions', authenticate, authorize('admin', 'superadmin'), async (req, res) => {
    try {
        logger.info('Starting bulk public description update...');

        // Get all projects
        const result = await query(
            `SELECT id, name, description, metadata, user_id
             FROM projects
             WHERE user_id IS NOT NULL
             ORDER BY created_at DESC`
        );

        const updates = [];
        const skipped = [];
        const errors = [];

        for (const project of result.rows) {
            try {
                const metadata = project.metadata || {};

                // Check if already has a custom public description
                if (metadata.publicDescription &&
                    metadata.publicDescription !== project.description) {
                    skipped.push({
                        id: project.id,
                        name: project.name,
                        reason: 'Already has custom description'
                    });
                    continue;
                }

                // Generate public description
                const prompt = `You are an SEO expert and technical writer. Generate a compelling, SEO-friendly public description for this AI tool.

Tool Name: ${project.name}
Internal Description: ${project.description}
Target Audience: general

Requirements:
1. Keep it between 120-160 characters (optimal for meta descriptions)
2. Include relevant keywords naturally
3. Make it engaging and action-oriented
4. Focus on benefits to the user
5. Avoid technical jargon unless targeting professionals
6. Include a subtle call-to-action
7. Do NOT mention that this is an AI tool or use phrases like "AI-powered" unless absolutely necessary

Generate ONLY the description text, nothing else.`;

                const response = await anthropic.messages.create({
                    model: MODEL,
                    max_tokens: 200,
                    temperature: 0.7,
                    messages: [{
                        role: 'user',
                        content: prompt
                    }]
                });

                const publicDescription = response.content[0].text.trim();

                // Update metadata
                const updatedMetadata = {
                    ...metadata,
                    publicDescription
                };

                await query(
                    `UPDATE projects
                     SET metadata = $1, updated_at = NOW()
                     WHERE id = $2`,
                    [JSON.stringify(updatedMetadata), project.id]
                );

                updates.push({
                    id: project.id,
                    name: project.name,
                    publicDescription
                });

                // Log the generation
                await query(
                    `INSERT INTO ai_generation_logs (user_id, operation_type, input_data, output_data, tokens_used, model_used, created_at)
                     VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
                    [
                        project.user_id,
                        'bulk_generate_public_description',
                        JSON.stringify({ name: project.name, description: project.description }),
                        JSON.stringify({ publicDescription }),
                        JSON.stringify(response.usage),
                        MODEL
                    ]
                );

                // Small delay to avoid rate limiting
                await new Promise(resolve => setTimeout(resolve, 1000));

            } catch (error) {
                logger.error(`Error updating project ${project.id}:`, error);
                errors.push({
                    id: project.id,
                    name: project.name,
                    error: error.message
                });
            }
        }

        logger.info(`Bulk update complete. Updated: ${updates.length}, Skipped: ${skipped.length}, Errors: ${errors.length}`);

        res.json({
            success: true,
            summary: {
                total: result.rows.length,
                updated: updates.length,
                skipped: skipped.length,
                errors: errors.length
            },
            updates,
            skipped,
            errors
        });

    } catch (error) {
        logger.error('Bulk update error:', error);
        res.status(500).json({
            success: false,
            error: 'Bulk update failed',
            message: error.message
        });
    }
});

// ========================================
// ADVERTISING SETTINGS
// ========================================

/**
 * GET /api/prompt-engineer/enhanced-demo/projects/:id/advertising
 * Get advertising settings for a project
 */
router.get('/projects/:id/advertising', authenticate, async (req, res) => {
    try {
        const projectId = req.params.id;
        const userId = req.user.id;

        // Get project with ownership check
        const result = await query(
            'SELECT id, metadata, user_id FROM projects WHERE id = $1',
            [projectId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        const project = result.rows[0];

        // Check ownership (superadmin can access all)
        if (req.user.role !== 'superadmin' && project.user_id !== userId) {
            return res.status(403).json({
                success: false,
                error: 'Not authorized to access this project'
            });
        }

        // Get advertising settings from metadata with defaults
        const defaultSettings = {
            main_tool_page: {
                enabled: false,
                topAdCode: '',
                bottomAdCode: '',
                sidebarAdCode: ''
            },
            gallery_output_page: {
                enabled: false,
                topAdCode: '',
                bottomAdCode: ''
            },
            gallery_feed_page: {
                enabled: false,
                overlayAdCode: ''
            }
        };

        const advertising = project.metadata?.advertising || defaultSettings;

        res.json({
            success: true,
            advertising
        });

    } catch (error) {
        logger.error('Error getting advertising settings:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get advertising settings',
            message: error.message
        });
    }
});

/**
 * PUT /api/prompt-engineer/enhanced-demo/projects/:id/advertising
 * Update advertising settings for a project
 */
router.put('/projects/:id/advertising', authenticate, async (req, res) => {
    try {
        const projectId = req.params.id;
        const userId = req.user.id;
        const { advertising } = req.body;

        if (!advertising) {
            return res.status(400).json({
                success: false,
                error: 'Missing advertising settings'
            });
        }

        // Get project with ownership check
        const result = await query(
            'SELECT id, metadata, user_id FROM projects WHERE id = $1',
            [projectId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found'
            });
        }

        const project = result.rows[0];

        // Check ownership (superadmin can update all)
        if (req.user.role !== 'superadmin' && project.user_id !== userId) {
            return res.status(403).json({
                success: false,
                error: 'Not authorized to update this project'
            });
        }

        // Validate advertising structure
        const validPageTypes = ['main_tool_page', 'gallery_output_page', 'gallery_feed_page'];
        for (const pageType of Object.keys(advertising)) {
            if (!validPageTypes.includes(pageType)) {
                return res.status(400).json({
                    success: false,
                    error: `Invalid page type: ${pageType}`,
                    message: `Valid page types are: ${validPageTypes.join(', ')}`
                });
            }

            // Validate enabled is boolean
            if (advertising[pageType].enabled !== undefined && typeof advertising[pageType].enabled !== 'boolean') {
                return res.status(400).json({
                    success: false,
                    error: `Invalid enabled value for ${pageType}`,
                    message: 'enabled must be a boolean'
                });
            }
        }

        // Update metadata with new advertising settings
        const updatedMetadata = {
            ...(project.metadata || {}),
            advertising
        };

        await query(
            'UPDATE projects SET metadata = $1, updated_at = NOW() WHERE id = $2',
            [JSON.stringify(updatedMetadata), projectId]
        );

        logger.info(`Advertising settings updated for project ${projectId} by user ${userId}`);

        res.json({
            success: true,
            message: 'Advertising settings updated successfully',
            advertising
        });

    } catch (error) {
        logger.error('Error updating advertising settings:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update advertising settings',
            message: error.message
        });
    }
});

/**
 * GET /api/prompt-engineer/enhanced-demo/projects/:id
 * Retrieve a project by ID for editing
 */
router.get('/projects/:id', authenticate, async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        // Get project with fields
        const projectResult = await query(
            `SELECT p.*,
                    json_agg(
                        json_build_object(
                            'id', pf.id,
                            'field_name', pf.field_name,
                            'field_label', pf.field_label,
                            'field_type', pf.field_type,
                            'field_placeholder', pf.field_placeholder,
                            'field_description', pf.field_description,
                            'field_required', pf.field_required,
                            'field_options', pf.field_options,
                            'field_default_value', pf.field_default_value,
                            'sort_order', pf.sort_order,
                            'metadata', pf.metadata
                        ) ORDER BY pf.sort_order
                    ) FILTER (WHERE pf.id IS NOT NULL) as fields
             FROM projects p
             LEFT JOIN project_fields pf ON pf.project_id = p.id
             WHERE p.id = $1 AND p.user_id = $2
             GROUP BY p.id`,
            [id, userId]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Project not found',
                message: 'Project does not exist or you do not have permission to access it'
            });
        }

        const project = projectResult.rows[0];

        // Format response for enhanced-demo-builder-v2.html
        res.json({
            success: true,
            project: {
                id: project.id,
                name: project.name,
                slug: project.slug,
                description: project.description,
                prompt_system: project.prompt_system,
                prompt_template: project.prompt_template,
                category: project.category,
                version: project.version,
                is_published: project.is_published,
                metadata: project.metadata || {},
                fields: project.fields || [],
                created_at: project.created_at,
                updated_at: project.updated_at
            }
        });

    } catch (error) {
        logger.error('Error retrieving project for editing:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to retrieve project',
            message: error.message
        });
    }
});

module.exports = router;
