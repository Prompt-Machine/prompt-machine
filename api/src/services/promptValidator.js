// ========================================
// PROMPT VALIDATION SERVICE
// Prevents meta-level prompts in tool generation
// ========================================

const { logger } = require('../utils/logger');

class PromptValidatorService {
    constructor() {
        // Meta-level patterns that indicate tool-building instructions (BAD)
        this.metaLevelPatterns = [
            /the AI will (ask|request|prompt|use)/i,
            /this tool (will create|creates|is designed to|should)/i,
            /when (building|creating|designing) this/i,
            /(users|you) can use this (tool|system) to/i,
            /the (purpose|goal|objective) of this tool is/i,
            /(configure|set up|initialize|install) the/i,
            /allows? users? to/i,
            /enables? users? to/i,
            /provides? (a way|the ability|functionality) to/i
        ];

        // Execution-focused patterns that indicate what AI should DO (GOOD)
        this.executionPatterns = [
            /generate|create|produce|output|provide/i,
            /based on|using|with (these|the following) (specifications|inputs|parameters)/i,
            /include|ensure|make sure/i,
            /analyze|process|calculate|evaluate/i,
            /return|respond with|output/i
        ];

        // Generic placeholder patterns (BAD - should use specific fields)
        this.genericPlaceholderPatterns = [
            /\{\{user_input\}\}/,
            /\{\{input\}\}/,
            /\{\{data\}\}/,
            /\{\{content\}\}/,
            /\{\{value\}\}/
        ];
    }

    /**
     * Validate both system prompt and template for a tool
     * Returns comprehensive validation results
     */
    validateToolPrompts(systemPrompt, promptTemplate, fields) {
        const validation = {
            overall: {
                isValid: true,
                score: 100,
                severity: 'pass' // pass, warning, error, critical
            },
            systemPrompt: this.validateSystemPrompt(systemPrompt),
            template: this.validateTemplate(promptTemplate, fields),
            recommendations: []
        };

        // Combine scores
        const avgScore = (validation.systemPrompt.score + validation.template.score) / 2;
        validation.overall.score = avgScore;

        // Determine overall validity
        if (validation.systemPrompt.score < 50 || validation.template.score < 50) {
            validation.overall.isValid = false;
            validation.overall.severity = 'critical';
        } else if (avgScore < 70) {
            validation.overall.isValid = false;
            validation.overall.severity = 'error';
        } else if (avgScore < 85) {
            validation.overall.severity = 'warning';
        }

        // Generate recommendations
        validation.recommendations = this.generateRecommendations(validation);

        return validation;
    }

    /**
     * Validate system prompt for meta-level language
     */
    validateSystemPrompt(systemPrompt) {
        const validation = {
            isValid: true,
            score: 100,
            issues: [],
            warnings: []
        };

        if (!systemPrompt || systemPrompt.trim().length === 0) {
            validation.issues.push('System prompt is empty');
            validation.isValid = false;
            validation.score = 0;
            return validation;
        }

        // Check for meta-level language
        this.metaLevelPatterns.forEach(pattern => {
            if (pattern.test(systemPrompt)) {
                validation.issues.push({
                    type: 'meta_level_language',
                    severity: 'high',
                    pattern: pattern.toString(),
                    message: 'System prompt describes how to BUILD the tool instead of HOW TO EXECUTE it'
                });
                validation.score -= 20;
            }
        });

        // Check for execution-focused language
        const hasExecutionLanguage = this.executionPatterns.some(pattern =>
            pattern.test(systemPrompt)
        );

        if (!hasExecutionLanguage) {
            validation.warnings.push({
                type: 'missing_execution_language',
                severity: 'medium',
                message: 'System prompt lacks clear execution-focused instructions'
            });
            validation.score -= 10;
        }

        // Check length
        if (systemPrompt.length < 50) {
            validation.warnings.push({
                type: 'too_short',
                severity: 'low',
                message: 'System prompt is very short and may lack detail'
            });
            validation.score -= 5;
        }

        if (validation.score < 60) {
            validation.isValid = false;
        }

        return validation;
    }

    /**
     * Validate template uses actual field placeholders
     */
    validateTemplate(template, fields) {
        const validation = {
            isValid: true,
            score: 100,
            issues: [],
            warnings: [],
            fieldUsage: {
                expected: fields.map(f => f.name || f.field_name),
                used: [],
                missing: []
            }
        };

        if (!template || template.trim().length === 0) {
            validation.issues.push({
                type: 'empty_template',
                severity: 'critical',
                message: 'Prompt template is empty'
            });
            validation.isValid = false;
            validation.score = 0;
            return validation;
        }

        // Extract field names
        const expectedFields = fields.map(f => f.name || f.field_name).filter(Boolean);

        // Check for generic placeholders (BAD)
        this.genericPlaceholderPatterns.forEach(pattern => {
            if (pattern.test(template)) {
                validation.issues.push({
                    type: 'generic_placeholder',
                    severity: 'critical',
                    pattern: pattern.toString(),
                    message: 'Template uses generic placeholder instead of specific field names'
                });
                validation.score -= 50;
                validation.isValid = false;
            }
        });

        // Check which fields are used
        expectedFields.forEach(fieldName => {
            if (template.includes(`{{${fieldName}}}`)) {
                validation.fieldUsage.used.push(fieldName);
            } else {
                validation.fieldUsage.missing.push(fieldName);
            }
        });

        // Scoring based on field usage
        if (validation.fieldUsage.used.length === 0 && expectedFields.length > 0) {
            validation.issues.push({
                type: 'no_fields_used',
                severity: 'critical',
                message: 'Template does not use ANY of the defined field placeholders'
            });
            validation.score -= 50;
            validation.isValid = false;
        } else if (validation.fieldUsage.missing.length > 0) {
            const usagePercentage = (validation.fieldUsage.used.length / expectedFields.length) * 100;
            validation.warnings.push({
                type: 'incomplete_field_usage',
                severity: usagePercentage < 50 ? 'high' : 'medium',
                message: `Template only uses ${validation.fieldUsage.used.length}/${expectedFields.length} available fields`,
                missingFields: validation.fieldUsage.missing
            });
            validation.score -= (validation.fieldUsage.missing.length * 5);
        }

        // Check for meta-level language in template
        this.metaLevelPatterns.forEach(pattern => {
            if (pattern.test(template)) {
                validation.warnings.push({
                    type: 'meta_level_in_template',
                    severity: 'medium',
                    pattern: pattern.toString(),
                    message: 'Template contains meta-level language'
                });
                validation.score -= 10;
            }
        });

        if (validation.score < 60) {
            validation.isValid = false;
        }

        return validation;
    }

    /**
     * Generate actionable recommendations based on validation results
     */
    generateRecommendations(validation) {
        const recommendations = [];

        // System prompt recommendations
        if (validation.systemPrompt.issues.length > 0) {
            recommendations.push({
                area: 'system_prompt',
                priority: 'high',
                message: 'System prompt needs to be execution-focused, not meta-level',
                action: 'Rewrite system prompt to tell the AI what OUTPUT to generate, not how the tool is designed',
                example: 'Instead of "This tool creates templates..." use "Generate a printable template based on user specifications..."'
            });
        }

        // Template recommendations
        if (validation.template.issues.some(i => i.type === 'generic_placeholder')) {
            recommendations.push({
                area: 'template',
                priority: 'critical',
                message: 'Template uses generic {{user_input}} placeholder',
                action: `Replace with actual field placeholders: ${validation.template.fieldUsage.expected.map(f => `{{${f}}}`).join(', ')}`,
                example: 'Use {{pumpkin_height}} and {{design_type}} instead of {{user_input}}'
            });
        }

        if (validation.template.fieldUsage.missing.length > 0) {
            recommendations.push({
                area: 'template',
                priority: 'medium',
                message: 'Template does not use all available fields',
                action: `Consider adding these fields to the template: ${validation.template.fieldUsage.missing.map(f => `{{${f}}}`).join(', ')}`,
                missingFields: validation.template.fieldUsage.missing
            });
        }

        return recommendations;
    }

    /**
     * Quick validation check - returns boolean
     */
    isValid(systemPrompt, promptTemplate, fields) {
        const validation = this.validateToolPrompts(systemPrompt, promptTemplate, fields);
        return validation.overall.isValid;
    }

    /**
     * Get validation summary for logging
     */
    getValidationSummary(validation) {
        return {
            isValid: validation.overall.isValid,
            score: validation.overall.score,
            severity: validation.overall.severity,
            issueCount: validation.systemPrompt.issues.length + validation.template.issues.length,
            warningCount: validation.systemPrompt.warnings.length + validation.template.warnings.length,
            fieldUsage: `${validation.template.fieldUsage.used.length}/${validation.template.fieldUsage.expected.length}`
        };
    }

    /**
     * Detect if prompt is meta-level (describing tool design) vs execution-focused
     */
    isMetaLevel(text) {
        const metaMatches = this.metaLevelPatterns.filter(pattern => pattern.test(text)).length;
        const executionMatches = this.executionPatterns.filter(pattern => pattern.test(text)).length;

        // If more meta-level patterns than execution patterns, it's meta-level
        return metaMatches > executionMatches;
    }

    /**
     * Log validation results
     */
    logValidation(projectId, projectName, validation) {
        const summary = this.getValidationSummary(validation);

        if (!validation.overall.isValid) {
            logger.warn(`Validation FAILED for tool: ${projectName} (${projectId})`, summary);
        } else if (validation.overall.severity === 'warning') {
            logger.info(`Validation passed with warnings for tool: ${projectName} (${projectId})`, summary);
        } else {
            logger.info(`Validation PASSED for tool: ${projectName} (${projectId})`, summary);
        }

        return summary;
    }
}

module.exports = new PromptValidatorService();
