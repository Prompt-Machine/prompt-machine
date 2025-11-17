// ========================================
// BACKGROUND JOB: Audit Tool Prompts
// Scans all tools for meta-level prompts and validation issues
// ========================================

const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const promptValidator = require('../services/promptValidator');
const UniversalGeneratorService = require('../services/universalGenerator');

const universalGenerator = new UniversalGeneratorService();

/**
 * Audit all published tools for prompt quality issues
 * Can be run manually or scheduled as a cron job
 */
async function auditAllTools(options = {}) {
    const {
        fixIssues = false,          // Automatically fix broken prompts
        onlyPublished = true,        // Only audit published/deployed tools
        minScore = 60,               // Minimum acceptable validation score
        reportOnly = true            // Just generate report, don't modify database
    } = options;

    logger.info('Starting tool prompt audit...', { options });

    const auditResults = {
        totalTools: 0,
        toolsChecked: 0,
        toolsPassed: 0,
        toolsFailed: 0,
        toolsFixed: 0,
        criticalIssues: [],
        warnings: [],
        executionTime: 0,
        timestamp: new Date().toISOString()
    };

    const startTime = Date.now();

    try {
        // Query tools to audit
        let toolQuery = `
            SELECT
                p.id,
                p.name,
                p.slug,
                p.prompt_system,
                p.prompt_template,
                p.category,
                p.is_public,
                p.created_at,
                (SELECT COUNT(*) FROM deployments WHERE project_id = p.id AND status = 'active') as deployment_count,
                COALESCE(
                    (SELECT json_agg(json_build_object(
                        'name', pf.field_name,
                        'field_name', pf.field_name,
                        'label', pf.field_label,
                        'field_label', pf.field_label,
                        'type', pf.field_type,
                        'field_type', pf.field_type
                    ))
                    FROM project_fields pf
                    WHERE pf.project_id = p.id),
                    '[]'::json
                ) as fields
            FROM projects p
            WHERE 1=1
        `;

        const params = [];

        if (onlyPublished) {
            toolQuery += ` AND (p.is_public = TRUE OR EXISTS (
                SELECT 1 FROM deployments WHERE project_id = p.id AND status = 'active'
            ))`;
        }

        toolQuery += ' ORDER BY p.created_at DESC';

        const toolsResult = await query(toolQuery, params);
        auditResults.totalTools = toolsResult.rows.length;

        logger.info(`Found ${auditResults.totalTools} tools to audit`);

        // Audit each tool
        for (const tool of toolsResult.rows) {
            auditResults.toolsChecked++;

            // Parse fields
            const fields = typeof tool.fields === 'string'
                ? JSON.parse(tool.fields)
                : tool.fields || [];

            // Validate prompts
            const validation = promptValidator.validateToolPrompts(
                tool.prompt_system,
                tool.prompt_template,
                fields
            );

            const summary = promptValidator.getValidationSummary(validation);

            // Log validation
            logger.info(`Audited tool: ${tool.name}`, {
                score: summary.score,
                severity: summary.severity,
                fieldUsage: summary.fieldUsage
            });

            // Check if passed
            if (validation.overall.isValid && summary.score >= minScore) {
                auditResults.toolsPassed++;
            } else {
                auditResults.toolsFailed++;

                const issue = {
                    toolId: tool.id,
                    toolName: tool.name,
                    slug: tool.slug,
                    score: summary.score,
                    severity: summary.severity,
                    issues: validation.systemPrompt.issues.concat(validation.template.issues),
                    warnings: validation.systemPrompt.warnings.concat(validation.template.warnings),
                    recommendations: validation.recommendations,
                    isDeployed: tool.deployment_count > 0,
                    createdAt: tool.created_at
                };

                if (validation.overall.severity === 'critical') {
                    auditResults.criticalIssues.push(issue);
                } else {
                    auditResults.warnings.push(issue);
                }

                // Auto-fix if enabled
                if (fixIssues && !reportOnly) {
                    try {
                        await fixToolPrompts(tool, fields, validation);
                        auditResults.toolsFixed++;
                        logger.info(`Fixed prompts for tool: ${tool.name}`);
                    } catch (fixError) {
                        logger.error(`Failed to fix tool: ${tool.name}`, fixError);
                    }
                }
            }
        }

        auditResults.executionTime = Date.now() - startTime;

        // Generate report
        const report = generateAuditReport(auditResults);
        logger.info('Audit completed', auditResults);

        // Store audit results
        if (!reportOnly) {
            await query(
                `INSERT INTO system_settings (key, value, value_type, updated_at)
                 VALUES ('last_prompt_audit', $1, 'json', NOW())
                 ON CONFLICT (key) DO UPDATE
                 SET value = $1, updated_at = NOW()`,
                [JSON.stringify(auditResults)]
            );
        }

        return {
            success: true,
            results: auditResults,
            report
        };

    } catch (error) {
        logger.error('Audit failed:', error);
        return {
            success: false,
            error: error.message,
            results: auditResults
        };
    }
}

/**
 * Fix a specific tool's prompts
 */
async function fixToolPrompts(tool, fields, validation) {
    logger.info(`Fixing prompts for tool: ${tool.name}`);

    // Generate new execution-focused template
    const newTemplate = await universalGenerator.generatePromptTemplate(
        {
            id: tool.id,
            name: tool.name,
            description: `Fix for ${tool.name}`,
            tool_type: tool.category || 'utility',
            category: tool.category || 'utility'
        },
        fields
    );

    // Validate new template
    const newValidation = promptValidator.validatePromptTemplate(newTemplate, fields.map(f => f.name || f.field_name));

    // If still invalid, use fallback
    const finalTemplate = newValidation.isValid
        ? newTemplate
        : universalGenerator.generateFallbackTemplate(
            {
                name: tool.name,
                tool_type: tool.category || 'utility',
                category: tool.category || 'utility'
            },
            fields
        );

    // Update system prompt if it's meta-level
    let newSystemPrompt = tool.prompt_system;
    if (validation.systemPrompt.score < 60) {
        newSystemPrompt = `You are an AI assistant specialized in ${tool.category || 'utility'} tools. Generate ${tool.name.toLowerCase()} based on user-provided inputs. Focus on producing accurate, helpful, and complete output for end users.`;
    }

    // Update database
    await query(
        `UPDATE projects
         SET prompt_system = $1,
             prompt_template = $2,
             ai_metadata = ai_metadata || $3::jsonb,
             updated_at = NOW()
         WHERE id = $4`,
        [
            newSystemPrompt,
            finalTemplate,
            JSON.stringify({
                autoFixed: true,
                fixedAt: new Date().toISOString(),
                previousValidationScore: validation.overall.score,
                fixReason: 'Automated prompt audit fix'
            }),
            tool.id
        ]
    );

    logger.info(`Successfully fixed prompts for: ${tool.name}`);
}

/**
 * Generate human-readable audit report
 */
function generateAuditReport(results) {
    const report = [];

    report.push('========================================');
    report.push('PROMPT AUDIT REPORT');
    report.push('========================================');
    report.push(`Timestamp: ${results.timestamp}`);
    report.push(`Execution Time: ${results.executionTime}ms`);
    report.push('');
    report.push('SUMMARY:');
    report.push(`Total Tools: ${results.totalTools}`);
    report.push(`Tools Checked: ${results.toolsChecked}`);
    report.push(`✓ Passed: ${results.toolsPassed}`);
    report.push(`✗ Failed: ${results.toolsFailed}`);
    report.push(`🔧 Fixed: ${results.toolsFixed}`);
    report.push('');

    if (results.criticalIssues.length > 0) {
        report.push('CRITICAL ISSUES:');
        report.push(`Found ${results.criticalIssues.length} tools with critical validation failures`);
        results.criticalIssues.forEach((issue, i) => {
            report.push(`\n${i + 1}. ${issue.toolName} (Score: ${issue.score}/100)`);
            report.push(`   Slug: ${issue.slug}`);
            report.push(`   Deployed: ${issue.isDeployed ? 'YES' : 'No'}`);
            report.push(`   Issues: ${issue.issues.length}`);
            issue.issues.forEach(iss => {
                report.push(`   - ${iss.message}`);
            });
        });
        report.push('');
    }

    if (results.warnings.length > 0) {
        report.push('WARNINGS:');
        report.push(`Found ${results.warnings.length} tools with warnings`);
        results.warnings.forEach((issue, i) => {
            report.push(`${i + 1}. ${issue.toolName} (Score: ${issue.score}/100) - ${issue.severity}`);
        });
        report.push('');
    }

    report.push('========================================');

    return report.join('\n');
}

/**
 * Audit a single tool by ID
 */
async function auditTool(toolId) {
    try {
        const toolResult = await query(
            `SELECT
                p.*,
                COALESCE(
                    (SELECT json_agg(json_build_object(
                        'name', pf.field_name,
                        'field_name', pf.field_name,
                        'label', pf.field_label,
                        'type', pf.field_type
                    ))
                    FROM project_fields pf
                    WHERE pf.project_id = p.id),
                    '[]'::json
                ) as fields
             FROM projects p
             WHERE p.id = $1`,
            [toolId]
        );

        if (toolResult.rows.length === 0) {
            return { success: false, error: 'Tool not found' };
        }

        const tool = toolResult.rows[0];
        const fields = typeof tool.fields === 'string'
            ? JSON.parse(tool.fields)
            : tool.fields || [];

        const validation = promptValidator.validateToolPrompts(
            tool.prompt_system,
            tool.prompt_template,
            fields
        );

        return {
            success: true,
            validation,
            summary: promptValidator.getValidationSummary(validation),
            tool: {
                id: tool.id,
                name: tool.name,
                slug: tool.slug
            }
        };

    } catch (error) {
        logger.error('Single tool audit failed:', error);
        return { success: false, error: error.message };
    }
}

// Export functions
module.exports = {
    auditAllTools,
    auditTool,
    fixToolPrompts
};

// CLI support - allow running as standalone script
if (require.main === module) {
    const args = process.argv.slice(2);
    const options = {
        fixIssues: args.includes('--fix'),
        onlyPublished: !args.includes('--all'),
        reportOnly: !args.includes('--apply'),
        minScore: 60
    };

    auditAllTools(options)
        .then(result => {
            console.log(result.report);
            process.exit(result.success ? 0 : 1);
        })
        .catch(error => {
            console.error('Audit failed:', error);
            process.exit(1);
        });
}
