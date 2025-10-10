// ========================================
// UNIVERSAL GENERATOR SERVICE v2.0.0
// AI-Powered Tool Generation Engine
// ========================================

const { generateToolFromAI, optimizePrompt } = require('./aiService');
const { db, query } = require('../config/database');
const { v4: uuidv4 } = require('uuid');
const { logger, logAI } = require('../utils/logger');
const Anthropic = require('@anthropic-ai/sdk');

// Check if API key is available
const hasApiKey = () => {
    return !!(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim());
};

// Initialize Anthropic client only if API key exists
let anthropic = null;
if (hasApiKey()) {
    anthropic = new Anthropic({
        apiKey: process.env.ANTHROPIC_API_KEY
    });
} else {
    logger.warn('⚠️ No Anthropic API key detected - Running in MOCK/Development mode');
}

class UniversalGeneratorService {
    constructor() {
        this.model = process.env.ANTHROPIC_MODEL || 'claude-3-opus-20240229';
        this.maxTokens = 4096;
        this.isMockMode = !hasApiKey();
        
        // Tool category definitions
        this.toolCategories = {
            assessment: {
                name: 'Assessment Tools',
                description: 'Professional evaluation and risk assessment tools',
                examples: ['Health Risk Calculator', 'Business Viability Assessment', 'Career Aptitude Test'],
                defaultCalculationType: 'weighted',
                typicalComplexity: 3
            },
            creative: {
                name: 'Creative Tools',
                description: 'Content generation and creative assistance tools',
                examples: ['Story Generator', 'Joke Creator', 'Poetry Builder'],
                defaultCalculationType: 'none',
                typicalComplexity: 2
            },
            utility: {
                name: 'Utility Applications',
                description: 'Practical tools and calculators',
                examples: ['Currency Converter', 'To-Do List', 'Timer'],
                defaultCalculationType: 'none',
                typicalComplexity: 1
            },
            business: {
                name: 'Business Tools',
                description: 'Professional business analysis and planning tools',
                examples: ['Market Analysis', 'ROI Calculator', 'Project Planner'],
                defaultCalculationType: 'scoring',
                typicalComplexity: 4
            },
            educational: {
                name: 'Educational Tools',
                description: 'Learning and assessment tools',
                examples: ['Quiz Builder', 'Flashcard System', 'Learning Path Guide'],
                defaultCalculationType: 'scoring',
                typicalComplexity: 2
            }
        };
    }

    /**
     * Analyzes a tool request and determines the best approach
     */
    async analyzeToolRequest({ description, toolType, targetAudience, complexity, features }) {
        try {
            // Use mock mode if no API key is available
            if (this.isMockMode) {
                logger.info('Using mock mode for tool analysis');
                const analysis = await this.generateMockAnalysis({
                    description,
                    toolType,
                    targetAudience,
                    complexity,
                    features
                });
                return this.validateAndEnhanceAnalysis(analysis);
            }

            // Check for user-specific API key
            const userApiKey = await this.getUserApiKey();
            const apiClient = userApiKey ? new Anthropic({ apiKey: userApiKey }) : anthropic;

            if (!apiClient) {
                logger.warn('No API client available, falling back to mock mode');
                const analysis = await this.generateMockAnalysis({
                    description,
                    toolType,
                    targetAudience,
                    complexity,
                    features
                });
                return this.validateAndEnhanceAnalysis(analysis);
            }

            const prompt = `You are an expert AI tool architect. Analyze this tool request and provide structured recommendations.

Tool Request: "${description}"
Specified Type: ${toolType || 'auto-detect'}
Target Audience: ${targetAudience || 'general public'}
Key Features: ${features ? features.join(', ') : 'standard features'}
Complexity Preference: ${complexity || 'auto'}

Analyze this request and respond with a JSON object containing:
1. suggestedCategory: One of [assessment, creative, utility, business, educational]
2. complexity: Integer 1-5 (1=very simple, 5=very complex)
3. calculationType: One of [weighted, scoring, probability, decision_tree, none]
4. suggestedFields: Array of field objects with:
   - name: Field identifier (snake_case)
   - label: Display label
   - type: One of [text, textarea, select, number, date, checkbox]
   - required: Boolean
   - weight: Number (0-100) for calculation importance
   - isPremium: Boolean (true for advanced fields)
   - helpText: Brief help text
5. systemPrompt: Suggested AI system prompt for this tool (100-300 words)
6. estimatedDevelopmentTime: String like "5 minutes", "30 minutes"
7. feasibility: Object with isFeasi ble (boolean) and recommendations (array)

Important: For assessment tools, include weighted fields. For creative tools, focus on customization.
Respond ONLY with valid JSON. Do not include any other text or markdown formatting.`;

            const response = await apiClient.messages.create({
                model: this.model,
                max_tokens: 2000,
                temperature: 0.3,
                messages: [{ role: 'user', content: prompt }]
            });

            const content = response.content[0].text;
            
            // Parse JSON response
            let analysis;
            try {
                // Clean response to extract JSON
                const jsonMatch = content.match(/{[\s\S]*}/);
                if (jsonMatch) {
                    analysis = JSON.parse(jsonMatch[0]);
                } else {
                    throw new Error('No valid JSON found in response');
                }
            } catch (parseError) {
                logger.error('Failed to parse AI response:', parseError);
                // Fallback to default analysis
                analysis = this.getDefaultAnalysis(description);
            }

            // Log AI usage
            await this.logAIUsage('analyze_tool', response, { tool_type: toolType });

            // Validate and enhance analysis
            return this.validateAndEnhanceAnalysis(analysis);

        } catch (error) {
            logger.error('Tool analysis error:', error);
            // Fall back to mock mode on error
            const analysis = await this.generateMockAnalysis({
                description,
                toolType,
                targetAudience,
                complexity,
                features
            });
            return this.validateAndEnhanceAnalysis(analysis);
        }
    }

    /**
     * Determines optimal AI prompting strategy
     */
    async determineOptimalStrategy(toolConfig) {
        const { category, complexity, targetAudience } = toolConfig;
        
        const strategies = {
            simple: {
                layers: 1,
                approach: 'direct',
                promptChaining: false,
                iterations: 1
            },
            moderate: {
                layers: 2,
                approach: 'guided',
                promptChaining: true,
                iterations: 2
            },
            complex: {
                layers: 3,
                approach: 'multi-agent',
                promptChaining: true,
                iterations: 3
            }
        };

        // Determine strategy based on complexity
        if (complexity <= 2) return strategies.simple;
        if (complexity <= 4) return strategies.moderate;
        return strategies.complex;
    }

    /**
     * Generates multi-layered prompts for sophisticated AI interactions
     */
    async generateMultiLayeredPrompts(project, strategy) {
        const prompts = {
            master: '',
            specialist: [],
            synthesis: ''
        };

        // Master prompt - orchestrates the overall AI behavior
        prompts.master = `You are the master AI orchestrator for "${project.name}".
Your role is to coordinate and synthesize inputs to provide comprehensive, intelligent responses.
Tool Type: ${project.tool_type}
Core Functionality: ${project.description}
Strategy: Use ${strategy.approach} approach with ${strategy.layers} processing layers.

Guidelines:
1. Analyze user inputs holistically
2. Apply domain expertise appropriately
3. Ensure consistency across responses
4. Optimize for user satisfaction
5. Self-improve based on interaction patterns`;

        // Generate specialist prompts based on tool type
        if (strategy.layers >= 2) {
            prompts.specialist = await this.generateSpecialistPrompts(project);
        }

        // Synthesis prompt for combining multi-agent outputs
        if (strategy.layers >= 3) {
            prompts.synthesis = `You are the synthesis AI responsible for combining multiple expert perspectives.
Take the outputs from specialist agents and create a unified, coherent response that:
1. Incorporates the best insights from each specialist
2. Resolves any contradictions intelligently
3. Provides a comprehensive final output
4. Maintains consistency with the tool's purpose`;
        }

        return prompts;
    }

    /**
     * Constructs complete tool architecture with AI optimization
     */
    async constructToolArchitecture(project, template) {
        try {
            const architecture = {
                id: project.id,
                name: project.name,
                version: '2.0.0',
                layers: [],
                fields: [],
                calculations: null,
                aiChains: []
            };

            // Define processing layers
            architecture.layers = [
                {
                    name: 'input',
                    description: 'User input collection and validation',
                    fields: await this.generateInputFields(project, template)
                },
                {
                    name: 'processing',
                    description: 'AI processing and calculation',
                    chains: await this.generateAIChains(project)
                },
                {
                    name: 'output',
                    description: 'Result generation and presentation',
                    format: await this.generateOutputFormat(project)
                }
            ];

            // Set up calculation rules if applicable
            if (project.calculation_enabled) {
                architecture.calculations = await this.generateCalculationRules(project);
            }

            // Generate field structure
            architecture.fields = architecture.layers[0].fields;

            // Define AI interaction chains
            architecture.aiChains = architecture.layers[1].chains;

            return architecture;

        } catch (error) {
            logger.error('Tool architecture construction error:', error);
            throw error;
        }
    }

    /**
     * Enhances tool with self-improving capabilities
     */
    async enhanceWithIntelligence(project, architecture) {
        const enhancements = {
            learning: {
                enabled: true,
                mechanism: 'interaction_tracking',
                optimizationCycle: 100, // Optimize after every 100 uses
                metrics: ['completion_rate', 'user_satisfaction', 'accuracy']
            },
            adaptation: {
                enabled: true,
                parameters: ['prompt_refinement', 'field_ordering', 'calculation_weights'],
                threshold: 0.7 // Trigger adaptation when performance < 70%
            },
            personalization: {
                enabled: project.tool_type !== 'utility',
                factors: ['user_history', 'preferences', 'context'],
                depth: 'moderate'
            }
        };

        // Store enhancement configuration
        await query(
            `UPDATE projects 
             SET ai_metadata = ai_metadata || $1::jsonb 
             WHERE id = $2`,
            [JSON.stringify({ enhancements }), project.id]
        );

        return { ...architecture, enhancements };
    }

    /**
     * Validates and optimizes the tool configuration
     */
    async validateAndOptimize(toolConfig) {
        const validationResults = {
            isValid: true,
            optimizations: [],
            warnings: [],
            errors: []
        };

        // Check for required fields
        if (!toolConfig.fields || toolConfig.fields.length === 0) {
            validationResults.errors.push('No input fields defined');
            validationResults.isValid = false;
        }

        // Validate AI prompts
        if (!toolConfig.aiChains || toolConfig.aiChains.length === 0) {
            validationResults.warnings.push('No AI chains defined - adding default');
            toolConfig.aiChains = await this.generateDefaultAIChains();
        }

        // Optimize field ordering
        if (toolConfig.fields && toolConfig.fields.length > 5) {
            const optimizedOrder = await this.optimizeFieldOrder(toolConfig.fields);
            if (optimizedOrder !== toolConfig.fields) {
                validationResults.optimizations.push('Optimized field ordering for better UX');
                toolConfig.fields = optimizedOrder;
            }
        }

        // Validate calculation rules
        if (toolConfig.calculations) {
            const calcValidation = this.validateCalculations(toolConfig.calculations);
            if (!calcValidation.valid) {
                validationResults.errors.push(...calcValidation.errors);
                validationResults.isValid = false;
            }
        }

        return { validationResults, optimizedConfig: toolConfig };
    }

    // ========================================
    // HELPER METHODS
    // ========================================

    /**
     * Generate specialist prompts for multi-agent approach
     */
    async generateSpecialistPrompts(project) {
        const specialists = [];
        
        switch (project.tool_type) {
            case 'assessment':
                specialists.push(
                    `You are a data analysis specialist. Focus on statistical accuracy and risk factors.`,
                    `You are a domain expert in ${project.category}. Provide authoritative insights.`
                );
                break;
            case 'creative':
                specialists.push(
                    `You are a creative writing expert. Focus on originality and engagement.`,
                    `You are a content quality specialist. Ensure appropriateness and coherence.`
                );
                break;
            case 'business':
                specialists.push(
                    `You are a business strategy expert. Focus on practical insights and ROI.`,
                    `You are a market analysis specialist. Provide data-driven recommendations.`
                );
                break;
            default:
                specialists.push(
                    `You are a domain specialist. Provide accurate, helpful responses.`
                );
        }
        
        return specialists;
    }

    /**
     * Generate input fields for a tool
     */
    async generateInputFields(project, template) {
        const baseFields = template?.field_suggestions || [];
        
        // Use AI to enhance field suggestions
        const prompt = `Generate 5-10 input fields for a tool: "${project.name}"
Description: ${project.description}
Type: ${project.tool_type}

For each field provide: name, label, type, required, helpText, isPremium
Return as JSON array. Focus on fields that would provide valuable data for AI processing.`;

        try {
            const response = await anthropic.messages.create({
                model: this.model,
                max_tokens: 1500,
                temperature: 0.5,
                messages: [{ role: 'user', content: prompt }]
            });

            const content = response.content[0].text;
            const jsonMatch = content.match(/\[[\s\S]*\]/);
            
            if (jsonMatch) {
                const aiFields = JSON.parse(jsonMatch[0]);
                return [...baseFields, ...aiFields];
            }
        } catch (error) {
            logger.error('Field generation error:', error);
        }

        return baseFields;
    }

    /**
     * Generate AI processing chains
     */
    async generateAIChains(project) {
        return [
            {
                id: 'primary',
                name: 'Primary Processing',
                prompt: project.prompt_template || 'Process user input and generate response',
                model: this.model,
                temperature: 0.7,
                maxTokens: 2000
            },
            {
                id: 'validation',
                name: 'Response Validation',
                prompt: 'Validate and refine the generated response for accuracy and appropriateness',
                model: this.model,
                temperature: 0.3,
                maxTokens: 1000
            }
        ];
    }

    /**
     * Generate output format configuration
     */
    async generateOutputFormat(project) {
        return {
            type: project.tool_type === 'assessment' ? 'report' : 'response',
            sections: [
                { id: 'main', title: 'Results', format: 'markdown' },
                { id: 'details', title: 'Details', format: 'structured' },
                { id: 'recommendations', title: 'Recommendations', format: 'list' }
            ],
            includeCalculations: project.calculation_enabled,
            includeConfidence: true
        };
    }

    /**
     * Generate calculation rules
     */
    async generateCalculationRules(project) {
        return {
            type: this.toolCategories[project.tool_type]?.defaultCalculationType || 'weighted',
            baseScore: 50,
            factors: [],
            interpretation: {
                ranges: [
                    { min: 0, max: 20, label: 'Very Low' },
                    { min: 21, max: 40, label: 'Low' },
                    { min: 41, max: 60, label: 'Moderate' },
                    { min: 61, max: 80, label: 'High' },
                    { min: 81, max: 100, label: 'Very High' }
                ]
            }
        };
    }

    /**
     * Optimize field ordering for better UX
     */
    async optimizeFieldOrder(fields) {
        // Sort fields by: required first, then by complexity
        return fields.sort((a, b) => {
            if (a.required !== b.required) {
                return b.required ? 1 : -1;
            }
            const typeOrder = { text: 1, number: 2, select: 3, textarea: 4 };
            return (typeOrder[a.type] || 5) - (typeOrder[b.type] || 5);
        });
    }

    /**
     * Validate calculation configuration
     */
    validateCalculations(calculations) {
        const result = { valid: true, errors: [] };
        
        if (!calculations.type) {
            result.errors.push('Calculation type is required');
            result.valid = false;
        }
        
        if (calculations.type === 'weighted' && (!calculations.factors || calculations.factors.length === 0)) {
            result.errors.push('Weighted calculations require factors');
            result.valid = false;
        }
        
        return result;
    }

    /**
     * Get default analysis for fallback
     */
    getDefaultAnalysis(description) {
        return {
            suggestedCategory: 'utility',
            complexity: 2,
            calculationType: 'none',
            suggestedFields: [
                {
                    name: 'input_text',
                    label: 'Your Input',
                    type: 'textarea',
                    required: true,
                    weight: 100,
                    isPremium: false,
                    helpText: 'Enter your information here'
                }
            ],
            systemPrompt: `Process user inputs for: ${description}`,
            estimatedDevelopmentTime: '15 minutes',
            feasibility: {
                isFeasible: true,
                recommendations: ['Start with basic functionality', 'Add features incrementally']
            }
        };
    }

    /**
     * Generate default AI chains
     */
    async generateDefaultAIChains() {
        return [
            {
                id: 'default',
                name: 'Default Processing',
                prompt: 'Process the user input and generate an appropriate response',
                model: this.model,
                temperature: 0.7,
                maxTokens: 2000
            }
        ];
    }

    /**
     * Log AI usage for tracking and optimization
     */
    async logAIUsage(type, response, metadata = {}) {
        try {
            const usage = response.usage || {};
            const cost = this.calculateCost(usage);
            
            await query(
                `INSERT INTO ai_generation_logs 
                (generation_type, model_used, tokens_input, tokens_output, cost_estimate, response_metadata, success, created_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
                [
                    type,
                    this.model,
                    usage.input_tokens || 0,
                    usage.output_tokens || 0,
                    cost,
                    JSON.stringify({ ...metadata, usage }),
                    true
                ]
            );
        } catch (error) {
            logger.error('Failed to log AI usage:', error);
        }
    }

    /**
     * Calculate API usage cost
     */
    calculateCost(usage) {
        const costs = {
            'claude-3-opus-20240229': { input: 0.015, output: 0.075 },
            'claude-3-sonnet-20240229': { input: 0.003, output: 0.015 },
            'claude-3-haiku-20240307': { input: 0.00025, output: 0.00125 }
        };
        
        const modelCosts = costs[this.model] || { input: 0.01, output: 0.03 };
        const inputCost = (usage.input_tokens || 0) * modelCosts.input / 1000;
        const outputCost = (usage.output_tokens || 0) * modelCosts.output / 1000;
        
        return inputCost + outputCost;
    }

    /**
     * Validate and enhance analysis results
     */
    validateAndEnhanceAnalysis(analysis) {
        // Ensure all required fields exist
        analysis.suggestedCategory = analysis.suggestedCategory || 'utility';
        analysis.complexity = Math.max(1, Math.min(5, analysis.complexity || 2));
        analysis.calculationType = analysis.calculationType || 'none';
        analysis.suggestedFields = analysis.suggestedFields || [];
        
        // Add IDs to fields if missing
        analysis.suggestedFields = analysis.suggestedFields.map((field, index) => ({
            ...field,
            id: field.id || uuidv4(),
            sortOrder: index,
            weight: field.weight || 50
        }));
        
        // Ensure system prompt exists
        if (!analysis.systemPrompt) {
            analysis.systemPrompt = `You are an AI assistant specialized in ${analysis.suggestedCategory} tools. 
            Provide helpful, accurate, and engaging responses based on user inputs.`;
        }
        
        return analysis;
    }
}

module.exports = UniversalGeneratorService;