// ========================================
// CALCULATION ENGINE SERVICE v2.0.0
// Professional Assessment & Probability Calculator
// ========================================

const { db, query } = require('../config/database');
const { logger } = require('../utils/logger');
const { v4: uuidv4 } = require('uuid');

class CalculationEngineService {
    constructor() {
        // Define calculation strategies
        this.strategies = {
            weighted: this.weightedCalculation.bind(this),
            probability: this.probabilityCalculation.bind(this),
            scoring: this.scoringCalculation.bind(this),
            decision_tree: this.decisionTreeCalculation.bind(this),
            none: this.noCalculation.bind(this)
        };

        // Score interpretation ranges
        this.interpretations = {
            veryHigh: { min: 80, max: 100, label: 'Very High', color: '#10B981' },
            high: { min: 60, max: 79, label: 'High', color: '#84CC16' },
            moderate: { min: 40, max: 59, label: 'Moderate', color: '#EAB308' },
            low: { min: 20, max: 39, label: 'Low', color: '#F97316' },
            veryLow: { min: 0, max: 19, label: 'Very Low', color: '#EF4444' }
        };
    }

    /**
     * Main calculation method that routes to appropriate strategy
     */
    async calculate({ project, responses, includeUpgradePrompts = false }) {
        try {
            // Get calculation rules for project
            const rulesResult = await query(
                'SELECT * FROM calculation_rules WHERE project_id = $1 AND is_active = TRUE',
                [project.id]
            );

            const rules = rulesResult.rows[0] || {
                rule_type: project.calculation_enabled ? 'weighted' : 'none',
                base_score: 50,
                score_ranges: this.interpretations,
                factor_weights: {},
                outcome_mapping: {}
            };

            // Get all fields with their metadata
            const fieldsResult = await query(
                `SELECT pf.*, pc.choice_value, pc.choice_label, 
                        pc.probability_weight, pc.outcome_contribution
                 FROM project_fields pf
                 LEFT JOIN project_choices pc ON pf.id = pc.field_id
                 WHERE pf.project_id = $1
                 ORDER BY pf.sort_order`,
                [project.id]
            );

            const fields = fieldsResult.rows;

            // Execute calculation strategy
            const strategy = this.strategies[rules.rule_type] || this.strategies.weighted;
            const result = await strategy({
                rules,
                fields,
                responses,
                project
            });

            // Add interpretation
            result.interpretation = this.interpretScore(result.score, rules.score_ranges);

            // Add upgrade prompts if requested
            if (includeUpgradePrompts && project.premium_features) {
                result.upgradePrompts = await this.generateUpgradePrompts(project, responses, fields);
            }

            // Add metadata
            result.calculationType = rules.rule_type;
            result.timestamp = new Date().toISOString();
            result.projectId = project.id;
            result.confidence = this.calculateConfidence(responses, fields);

            // Log calculation
            await this.logCalculation(project.id, result);

            return result;

        } catch (error) {
            logger.error('Calculation error:', error);
            throw new Error('Failed to perform calculations');
        }
    }

    /**
     * Weighted calculation strategy (most common for assessments)
     */
    async weightedCalculation({ rules, fields, responses }) {
        let totalScore = rules.base_score || 50;
        let maxPossibleScore = 100;
        const factors = {
            increase: [],
            decrease: [],
            neutral: []
        };
        const detailedBreakdown = [];

        // Group fields by ID for easier lookup
        const fieldMap = new Map();
        fields.forEach(field => {
            if (!fieldMap.has(field.id)) {
                fieldMap.set(field.id, {
                    ...field,
                    choices: []
                });
            }
            if (field.choice_value) {
                fieldMap.get(field.id).choices.push({
                    value: field.choice_value,
                    label: field.choice_label,
                    weight: field.probability_weight || 50,
                    contribution: field.outcome_contribution
                });
            }
        });

        // Process each response
        for (const [fieldId, value] of Object.entries(responses)) {
            const field = fieldMap.get(fieldId);
            if (!field) continue;

            const weight = parseFloat(field.field_weight || field.weight || 0);
            
            if (field.field_type === 'select' || field.field_type === 'checkbox') {
                // Handle choice-based fields
                const selectedValues = Array.isArray(value) ? value : [value];
                
                for (const selectedValue of selectedValues) {
                    const choice = field.choices.find(c => c.value === selectedValue);
                    
                    if (choice) {
                        const choiceWeight = parseFloat(choice.weight) || 50;
                        const contribution = ((weight * (choiceWeight - 50)) / 100) * 2;
                        totalScore += contribution;

                        // Track factors
                        if (contribution > 0) {
                            factors.increase.push({
                                field: field.field_label,
                                choice: choice.label,
                                impact: Math.abs(contribution),
                                explanation: `${field.field_label}: ${choice.label} increases score`
                            });
                        } else if (contribution < 0) {
                            factors.decrease.push({
                                field: field.field_label,
                                choice: choice.label,
                                impact: Math.abs(contribution),
                                explanation: `${field.field_label}: ${choice.label} decreases score`
                            });
                        } else {
                            factors.neutral.push({
                                field: field.field_label,
                                choice: choice.label
                            });
                        }

                        detailedBreakdown.push({
                            fieldId,
                            fieldName: field.field_label,
                            value: choice.label,
                            weight,
                            choiceWeight,
                            contribution
                        });
                    }
                }
            } else if (field.field_type === 'number' || field.field_type === 'range') {
                // Handle numeric fields
                const numValue = parseFloat(value) || 0;
                const normalizedValue = this.normalizeNumericValue(numValue, field);
                const contribution = ((weight * (normalizedValue - 50)) / 100) * 2;
                totalScore += contribution;

                if (contribution > 0) {
                    factors.increase.push({
                        field: field.field_label,
                        value: numValue,
                        impact: Math.abs(contribution)
                    });
                } else if (contribution < 0) {
                    factors.decrease.push({
                        field: field.field_label,
                        value: numValue,
                        impact: Math.abs(contribution)
                    });
                }

                detailedBreakdown.push({
                    fieldId,
                    fieldName: field.field_label,
                    value: numValue,
                    weight,
                    normalizedValue,
                    contribution
                });
            }
        }

        // Ensure score is within bounds
        totalScore = Math.max(0, Math.min(100, totalScore));

        // Sort factors by impact
        factors.increase.sort((a, b) => b.impact - a.impact);
        factors.decrease.sort((a, b) => b.impact - a.impact);

        // Generate recommendations
        const recommendations = this.generateRecommendations(totalScore, factors);

        return {
            score: Math.round(totalScore * 10) / 10,
            maxScore: maxPossibleScore,
            factors: {
                increase: factors.increase.map(f => f.explanation || `${f.field}: +${Math.round(f.impact)}%`),
                decrease: factors.decrease.map(f => f.explanation || `${f.field}: -${Math.round(f.impact)}%`),
                neutral: factors.neutral.map(f => `${f.field}: No impact`)
            },
            detailedBreakdown,
            recommendations,
            summary: this.generateSummary(totalScore, factors)
        };
    }

    /**
     * Probability calculation strategy
     */
    async probabilityCalculation({ rules, fields, responses }) {
        let baseProbability = rules.base_score || 50;
        const probabilityFactors = [];
        
        // Group fields by ID
        const fieldMap = new Map();
        fields.forEach(field => {
            if (!fieldMap.has(field.id)) {
                fieldMap.set(field.id, {
                    ...field,
                    choices: []
                });
            }
            if (field.choice_value) {
                fieldMap.get(field.id).choices.push({
                    value: field.choice_value,
                    label: field.choice_label,
                    weight: field.probability_weight || 50
                });
            }
        });

        // Apply Bayesian-like probability updates
        for (const [fieldId, value] of Object.entries(responses)) {
            const field = fieldMap.get(fieldId);
            if (!field) continue;

            const fieldWeight = parseFloat(field.field_weight || 1);
            
            if (field.field_type === 'select' || field.field_type === 'checkbox') {
                const selectedValues = Array.isArray(value) ? value : [value];
                
                for (const selectedValue of selectedValues) {
                    const choice = field.choices.find(c => c.value === selectedValue);
                    
                    if (choice) {
                        // Apply probability adjustment
                        const choiceProb = parseFloat(choice.weight) / 100;
                        const adjustment = (choiceProb - 0.5) * fieldWeight * 20;
                        baseProbability *= (1 + adjustment / 100);
                        
                        probabilityFactors.push({
                            field: field.field_label,
                            choice: choice.label,
                            probabilityImpact: adjustment,
                            newProbability: baseProbability
                        });
                    }
                }
            }
        }

        // Normalize probability to 0-100 range
        const finalProbability = Math.max(0, Math.min(100, baseProbability));
        
        // Sort factors by impact
        probabilityFactors.sort((a, b) => Math.abs(b.probabilityImpact) - Math.abs(a.probabilityImpact));

        return {
            score: Math.round(finalProbability * 10) / 10,
            probability: finalProbability,
            factors: {
                increase: probabilityFactors.filter(f => f.probabilityImpact > 0)
                    .map(f => `${f.field}: ${f.choice} (+${Math.round(f.probabilityImpact)}%)`),
                decrease: probabilityFactors.filter(f => f.probabilityImpact < 0)
                    .map(f => `${f.field}: ${f.choice} (${Math.round(f.probabilityImpact)}%)`),
                neutral: probabilityFactors.filter(f => f.probabilityImpact === 0)
                    .map(f => `${f.field}: ${f.choice}`)
            },
            analysis: this.generateProbabilityAnalysis(finalProbability, probabilityFactors),
            recommendations: this.generateProbabilityRecommendations(finalProbability)
        };
    }

    /**
     * Scoring calculation strategy (for quizzes, tests)
     */
    async scoringCalculation({ rules, fields, responses }) {
        let correctAnswers = 0;
        let totalQuestions = 0;
        const detailedResults = [];

        // Group fields by ID
        const fieldMap = new Map();
        fields.forEach(field => {
            if (!fieldMap.has(field.id)) {
                fieldMap.set(field.id, field);
            }
        });

        for (const [fieldId, value] of Object.entries(responses)) {
            const field = fieldMap.get(fieldId);
            if (!field) continue;

            // Check if field has a correct answer defined
            const validation = field.field_validation ? JSON.parse(field.field_validation) : {};
            if (validation.correctAnswer) {
                totalQuestions++;
                const isCorrect = value === validation.correctAnswer;
                
                if (isCorrect) {
                    correctAnswers++;
                }

                detailedResults.push({
                    fieldId,
                    question: field.field_label,
                    userAnswer: value,
                    correctAnswer: validation.correctAnswer,
                    isCorrect,
                    points: isCorrect ? (field.field_weight || 1) : 0
                });
            }
        }

        const scorePercentage = totalQuestions > 0 
            ? (correctAnswers / totalQuestions) * 100 
            : 0;

        return {
            score: Math.round(scorePercentage * 10) / 10,
            correctAnswers,
            totalQuestions,
            percentage: scorePercentage,
            detailedResults,
            grade: this.calculateGrade(scorePercentage),
            recommendations: this.generateScoringRecommendations(scorePercentage, detailedResults),
            summary: `You answered ${correctAnswers} out of ${totalQuestions} questions correctly (${Math.round(scorePercentage)}%)`
        };
    }

    /**
     * Decision tree calculation strategy
     */
    async decisionTreeCalculation({ rules, fields, responses }) {
        // Start at root node
        let currentNode = rules.outcome_mapping?.root || { outcome: { label: 'Default', score: 50 } };
        const path = [];
        
        // Navigate through decision tree based on responses
        for (const [fieldId, value] of Object.entries(responses)) {
            path.push({
                fieldId,
                value,
                timestamp: new Date().toISOString()
            });

            // Navigate to next node if available
            if (currentNode.branches && currentNode.branches[value]) {
                currentNode = currentNode.branches[value];
            }
        }

        // Get final outcome
        const outcome = currentNode.outcome || { label: 'Undetermined', score: 50 };

        return {
            score: outcome.score,
            outcome: outcome.label,
            description: outcome.description || '',
            path,
            recommendations: outcome.recommendations || [],
            nextSteps: outcome.nextSteps || []
        };
    }

    /**
     * No calculation (for simple tools)
     */
    async noCalculation({ fields, responses }) {
        return {
            score: null,
            summary: 'Responses recorded successfully',
            responses: Object.keys(responses).length,
            totalFields: fields.filter(f => !f.choice_value).length,
            message: 'This tool does not include calculations'
        };
    }

    // ========================================
    // HELPER METHODS
    // ========================================

    /**
     * Normalize numeric values to 0-100 scale
     */
    normalizeNumericValue(value, field) {
        const min = parseFloat(field.min_value) || 0;
        const max = parseFloat(field.max_value) || 100;
        
        if (max === min) return 50;
        
        return ((value - min) / (max - min)) * 100;
    }

    /**
     * Interpret score into categories
     */
    interpretScore(score, ranges = this.interpretations) {
        for (const [key, range] of Object.entries(ranges)) {
            if (score >= range.min && score <= range.max) {
                return {
                    label: range.label,
                    color: range.color,
                    range: `${range.min}-${range.max}`,
                    description: this.getInterpretationDescription(key)
                };
            }
        }
        return {
            label: 'Unknown',
            color: '#6B7280',
            range: 'N/A',
            description: 'Score could not be interpreted'
        };
    }

    /**
     * Get interpretation description
     */
    getInterpretationDescription(level) {
        const descriptions = {
            veryHigh: 'Excellent result indicating very high probability or performance',
            high: 'Good result indicating high probability or performance',
            moderate: 'Average result indicating moderate probability or performance',
            low: 'Below average result indicating low probability or performance',
            veryLow: 'Poor result indicating very low probability or performance'
        };
        return descriptions[level] || 'No description available';
    }

    /**
     * Calculate confidence level based on completeness
     */
    calculateConfidence(responses, fields) {
        const uniqueFields = [...new Set(fields.map(f => f.id))];
        const requiredFields = uniqueFields.filter(id => {
            const field = fields.find(f => f.id === id);
            return field && field.field_required;
        });
        
        if (requiredFields.length === 0) return 100;
        
        const answeredRequired = requiredFields.filter(id => responses[id] !== undefined);
        return Math.round((answeredRequired.length / requiredFields.length) * 100);
    }

    /**
     * Generate recommendations based on score and factors
     */
    generateRecommendations(score, factors) {
        const recommendations = [];

        if (score >= 80) {
            recommendations.push('Excellent performance! Continue with current practices.');
            if (factors.increase.length > 0) {
                recommendations.push(`Key strengths: ${factors.increase.slice(0, 3).map(f => f.field).join(', ')}`);
            }
        } else if (score >= 60) {
            recommendations.push('Good results with room for improvement.');
            if (factors.decrease.length > 0) {
                recommendations.push(`Areas to focus on: ${factors.decrease.slice(0, 3).map(f => f.field).join(', ')}`);
            }
        } else if (score >= 40) {
            recommendations.push('Moderate results. Consider making improvements in key areas.');
            recommendations.push('Review the factors decreasing your score and address them systematically.');
        } else {
            recommendations.push('Significant improvements needed.');
            recommendations.push('Consider seeking professional guidance or support.');
            if (factors.decrease.length > 0) {
                recommendations.push(`Priority areas: ${factors.decrease.slice(0, 5).map(f => f.field).join(', ')}`);
            }
        }

        return recommendations;
    }

    /**
     * Generate summary text
     */
    generateSummary(score, factors) {
        let summary = `Your overall score is ${Math.round(score)}%. `;
        
        if (factors.increase.length > 0) {
            summary += `Positive factors: ${factors.increase.length}. `;
        }
        if (factors.decrease.length > 0) {
            summary += `Negative factors: ${factors.decrease.length}. `;
        }
        
        if (score >= 70) {
            summary += 'This indicates a favorable outcome.';
        } else if (score >= 40) {
            summary += 'This indicates a moderate outcome with areas for improvement.';
        } else {
            summary += 'This indicates significant challenges that need attention.';
        }
        
        return summary;
    }

    /**
     * Generate probability analysis text
     */
    generateProbabilityAnalysis(probability, factors) {
        let analysis = '';

        if (probability >= 75) {
            analysis = 'Very high probability of positive outcome. ';
        } else if (probability >= 50) {
            analysis = 'Moderate to high probability of positive outcome. ';
        } else if (probability >= 25) {
            analysis = 'Low to moderate probability of positive outcome. ';
        } else {
            analysis = 'Low probability of positive outcome. ';
        }

        if (factors.length > 0) {
            const topFactors = factors.slice(0, 3);
            analysis += `Key influencing factors: ${topFactors.map(f => f.field).join(', ')}.`;
        }

        return analysis;
    }

    /**
     * Generate probability-specific recommendations
     */
    generateProbabilityRecommendations(probability) {
        const recommendations = [];
        
        if (probability >= 70) {
            recommendations.push('High probability suggests favorable conditions.');
            recommendations.push('Maintain current positive factors.');
        } else if (probability >= 40) {
            recommendations.push('Moderate probability indicates mixed conditions.');
            recommendations.push('Focus on improving negative factors while maintaining positives.');
        } else {
            recommendations.push('Low probability suggests challenging conditions.');
            recommendations.push('Immediate attention needed to address risk factors.');
            recommendations.push('Consider alternative approaches or seek expert advice.');
        }
        
        return recommendations;
    }

    /**
     * Calculate grade for scoring-based assessments
     */
    calculateGrade(percentage) {
        if (percentage >= 90) return 'A';
        if (percentage >= 80) return 'B';
        if (percentage >= 70) return 'C';
        if (percentage >= 60) return 'D';
        return 'F';
    }

    /**
     * Generate recommendations for scoring-based tools
     */
    generateScoringRecommendations(score, results) {
        const recommendations = [];
        const incorrectQuestions = results.filter(r => !r.isCorrect);

        if (score >= 90) {
            recommendations.push('Excellent performance! You have mastered the material.');
        } else if (score >= 70) {
            recommendations.push('Good job! Review the questions you missed to improve further.');
        } else {
            recommendations.push('Additional study recommended. Focus on the fundamentals.');
        }

        if (incorrectQuestions.length > 0) {
            recommendations.push(`Review these topics: ${incorrectQuestions.slice(0, 3).map(q => q.question).join(', ')}`);
        }

        return recommendations;
    }

    /**
     * Generate upgrade prompts for locked features
     */
    async generateUpgradePrompts(project, responses, fields) {
        const prompts = [];
        
        // Check for premium fields not answered
        const premiumFields = fields.filter(f => f.is_premium && !f.choice_value);
        const unansweredPremium = premiumFields.filter(f => !responses[f.id]);

        if (unansweredPremium.length > 0) {
            prompts.push({
                type: 'field_access',
                message: `Unlock ${unansweredPremium.length} advanced fields for deeper analysis`,
                fields: unansweredPremium.map(f => f.field_label)
            });
        }

        // Check for advanced calculation features
        if (project.calculation_enabled) {
            prompts.push({
                type: 'advanced_calculation',
                message: 'Get AI-powered insights and personalized recommendations',
                features: ['Detailed factor analysis', 'Predictive modeling', 'Custom reports']
            });
        }

        return prompts;
    }

    /**
     * Log calculation for analytics
     */
    async logCalculation(projectId, result) {
        try {
            await query(
                `INSERT INTO tool_analytics_v2 
                (project_id, session_id, calculation_result, created_at)
                VALUES ($1, $2, $3, NOW())`,
                [projectId, uuidv4(), JSON.stringify(result)]
            );
        } catch (error) {
            logger.error('Failed to log calculation:', error);
        }
    }
}

module.exports = CalculationEngineService;