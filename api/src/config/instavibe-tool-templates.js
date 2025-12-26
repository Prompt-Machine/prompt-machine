/**
 * InstaVibe High-Traffic Tool Templates
 * Pre-configured templates for popular tool categories that drive organic traffic
 *
 * Each template includes:
 * - Tool type and description
 * - SEO keywords and strategy
 * - Content structure
 * - Monetization opportunities (ads + affiliates)
 * - User engagement features
 */

const TOOL_TEMPLATES = {

    // CALCULATORS - Highest SEO value, clear user intent
    calculator: {
        category: 'Calculator',
        description: 'Financial, health, or utility calculators',
        examples: ['Mortgage Calculator', 'BMI Calculator', 'Tip Calculator', 'Loan Calculator', 'Calorie Calculator'],

        seoStrategy: {
            primaryKeywords: ['{tool_name} calculator', 'calculate {result}', '{tool_name} estimator'],
            longTailKeywords: ['how to calculate {result}', '{result} calculator online free', 'accurate {tool_name} calculator'],
            targetQueries: ['Calculator tools', 'Estimation tools', 'Financial calculators'],
            schemaType: 'WebApplication',
            featuredSnippetOpportunity: 'High - include formula explanation'
        },

        contentStructure: {
            aboveFold: {
                title: 'Clear value proposition',
                form: 'Input fields with labels and placeholders',
                cta: 'Calculate Now button',
                trustSignals: 'Usage count, accuracy statement'
            },
            results: {
                display: 'Large, clear result number',
                breakdown: 'Detailed calculation steps',
                shareButtons: 'Social share + copy result',
                visualization: 'Chart or graph if applicable'
            },
            belowFold: {
                howItWorks: '3-5 step explanation',
                faqSection: '8-10 questions targeting long-tail keywords',
                benefits: 'Why use this calculator',
                relatedTools: '3-5 related calculator links',
                formula: 'Mathematical formula explanation'
            }
        },

        monetization: {
            adPlacements: ['header', 'below-result', 'sidebar', 'footer'],
            affiliateOpportunities: {
                financial: 'Loan providers, credit cards, insurance',
                health: 'Fitness programs, nutrition apps, health insurance',
                utilities: 'Software tools, productivity apps'
            },
            leadCapture: {
                trigger: 'after_calculation',
                offer: 'Save results / Get detailed report',
                value: 'High - financial/health leads are valuable'
            }
        },

        engagementFeatures: [
            'Save calculation history',
            'Compare multiple calculations',
            'Email results',
            'Print-friendly version',
            'Embed calculator widget'
        ],

        prompt_enhancements: `
For calculators, ensure:
- Input validation with helpful error messages
- Real-time calculation (no page reload)
- Clear units and labels
- Helpful tooltips for complex fields
- Formula transparency (show how it's calculated)
- Comparison table (e.g., compare loan terms)
- Visual breakdown (pie chart, bar graph)
- Reset button
- Currency/unit selection if applicable
        `
    },

    // CONVERTERS - High search volume, repeated use
    converter: {
        category: 'Converter',
        description: 'Unit, currency, format, or data converters',
        examples: ['Currency Converter', 'Unit Converter', 'Image Resizer', 'Text Case Converter', 'Time Zone Converter'],

        seoStrategy: {
            primaryKeywords: ['{from} to {to} converter', 'convert {from} to {to}', '{type} converter'],
            longTailKeywords: ['how to convert {from} to {to}', 'free {type} converter online', 'accurate {type} conversion'],
            targetQueries: ['Conversion tools', 'Online converters', 'Unit conversion'],
            schemaType: 'WebApplication',
            featuredSnippetOpportunity: 'Medium - include conversion formula/table'
        },

        contentStructure: {
            aboveFold: {
                title: 'Instant {type} conversion',
                form: 'Dual input (from/to) with dropdown selectors',
                cta: 'Convert button (or real-time)',
                quickAccess: 'Popular conversions as quick buttons'
            },
            results: {
                display: 'Instant result with both values',
                precision: 'Multiple decimal places with rounding options',
                shareButtons: 'Share conversion result',
                copyButton: 'One-click copy result'
            },
            belowFold: {
                conversionTable: 'Reference table for common conversions',
                howItWorks: 'Explanation of conversion logic',
                faqSection: '6-8 conversion-related questions',
                relatedConverters: 'Links to similar converters'
            }
        },

        monetization: {
            adPlacements: ['header', 'sidebar', 'below-table', 'footer'],
            affiliateOpportunities: {
                tools: 'Professional conversion software',
                apps: 'Mobile converter apps',
                services: 'API services for developers'
            },
            leadCapture: {
                trigger: 'after_5_conversions',
                offer: 'Bulk conversion tool / API access',
                value: 'Medium - business users valuable'
            }
        },

        engagementFeatures: [
            'Swap from/to units instantly',
            'Recent conversions history',
            'Favorite conversions quick access',
            'Batch conversion (premium)',
            'Offline mode (PWA)'
        ],

        prompt_enhancements: `
For converters, ensure:
- Real-time conversion (as user types)
- Swap button to reverse from/to
- Clear unit labels and symbols
- Precision controls (decimal places)
- Popular conversion shortcuts
- Conversion rate source (for currency)
- Reference table for quick lookups
- Keyboard shortcuts (tab to switch, enter to convert)
- Mobile-optimized number inputs
        `
    },

    // GENERATORS - Viral potential, shareable results
    generator: {
        category: 'Generator',
        description: 'Tools that create/generate content, codes, or designs',
        examples: ['QR Code Generator', 'Password Generator', 'Lorem Ipsum Generator', 'Meme Generator', 'Username Generator'],

        seoStrategy: {
            primaryKeywords: ['{type} generator', 'generate {type}', 'create {type}', '{type} maker'],
            longTailKeywords: ['free {type} generator online', 'how to generate {type}', 'custom {type} generator'],
            targetQueries: ['Generator tools', 'Creation tools', 'Online generators'],
            schemaType: 'WebApplication',
            featuredSnippetOpportunity: 'Low - focus on social sharing instead'
        },

        contentStructure: {
            aboveFold: {
                title: 'Generate {type} in seconds',
                form: 'Customization options (simple to start)',
                cta: 'Generate Now button',
                preview: 'Real-time preview if possible'
            },
            results: {
                display: 'Large, clear generated result',
                downloadButton: 'Download in multiple formats',
                shareButtons: 'Share result on social media',
                copyButton: 'Copy to clipboard',
                regenerateButton: 'Generate another'
            },
            belowFold: {
                howToUse: 'Step-by-step usage guide',
                examples: 'Gallery of example outputs',
                faqSection: '5-7 generation-related questions',
                customization: 'Advanced options explained',
                relatedGenerators: 'Similar generator tools'
            }
        },

        monetization: {
            adPlacements: ['header', 'before-result', 'sidebar', 'footer'],
            affiliateOpportunities: {
                design: 'Design tools (Canva, Adobe)',
                hosting: 'Web hosting for QR landing pages',
                domains: 'Domain registration for usernames',
                premium: 'Premium generator features'
            },
            leadCapture: {
                trigger: 'before_download',
                offer: 'Email download link / save in account',
                value: 'High - generated content is valuable to user'
            }
        },

        engagementFeatures: [
            'Customize generated output',
            'Save generation history',
            'Download in multiple formats',
            'Embed generated content',
            'Generate multiple at once (batch)'
        ],

        prompt_enhancements: `
For generators, ensure:
- One-click generation (simple UX)
- Real-time preview when possible
- Customization options (color, size, style)
- Multiple output formats (PNG, SVG, PDF)
- Copy to clipboard functionality
- Download with proper filename
- Social sharing with preview
- Regenerate/random button
- Gallery of examples
- Undo/history
        `
    },

    // CHECKERS/VALIDATORS - Professional use, high CPM
    checker: {
        category: 'Checker',
        description: 'Validation, analysis, or testing tools',
        examples: ['Website Speed Test', 'SEO Checker', 'Password Strength Checker', 'Grammar Checker', 'Domain Availability Checker'],

        seoStrategy: {
            primaryKeywords: ['{type} checker', 'check {type}', '{type} validator', 'test {type}'],
            longTailKeywords: ['free {type} checker online', 'how to check {type}', 'best {type} checker'],
            targetQueries: ['Checker tools', 'Validation tools', 'Testing tools'],
            schemaType: 'WebApplication',
            featuredSnippetOpportunity: 'High - include best practices checklist'
        },

        contentStructure: {
            aboveFold: {
                title: 'Check your {type} instantly',
                form: 'Simple input (URL, text, file upload)',
                cta: 'Check Now / Analyze button',
                trustSignals: 'Checks performed, accuracy rate'
            },
            results: {
                display: 'Score/grade with visual indicator',
                breakdown: 'Detailed analysis by category',
                recommendations: 'Actionable improvement tips',
                shareButtons: 'Share score badge',
                exportButton: 'Download full report (PDF)'
            },
            belowFold: {
                whatIsChecked: 'Comprehensive list of checks',
                howToImprove: 'Step-by-step optimization guide',
                faqSection: '8-10 checker-related questions',
                bestPractices: 'Industry standards and guidelines',
                relatedCheckers: 'Other analysis tools'
            }
        },

        monetization: {
            adPlacements: ['header', 'sidebar', 'after-results', 'footer'],
            affiliateOpportunities: {
                professional: 'Premium checker/analyzer tools',
                services: 'SEO services, security services',
                software: 'Professional software subscriptions',
                courses: 'Online courses for improvement'
            },
            leadCapture: {
                trigger: 'after_check',
                offer: 'Get detailed report / monitor continuously',
                value: 'Very High - business/professional users'
            }
        },

        engagementFeatures: [
            'Historical tracking (compare over time)',
            'Monitor URL continuously',
            'Email alerts for issues',
            'White-label reports',
            'API access for developers'
        ],

        prompt_enhancements: `
For checkers, ensure:
- Clear pass/fail indicators
- Score with context (e.g., 85/100 - Good)
- Visual progress bars or gauges
- Specific recommendations, not generic
- Comparison with industry average
- Export report functionality
- Recheck button with timestamp
- Historical data (if user saves)
- Mobile-optimized for easy sharing
        `
    },

    // INTERACTIVE CONTENT - Viral, high engagement
    interactive: {
        category: 'Interactive',
        description: 'Quizzes, polls, timers, or engaging content tools',
        examples: ['Personality Quiz', 'Poll Creator', 'Countdown Timer', 'Progress Tracker', 'Comparison Tool'],

        seoStrategy: {
            primaryKeywords: ['fun {type} quiz', '{topic} personality test', 'create {type} poll'],
            longTailKeywords: ['what kind of {topic} am I', 'free {type} quiz', 'fun {type} test'],
            targetQueries: ['Interactive tools', 'Engagement tools', 'Fun quizzes'],
            schemaType: 'WebApplication',
            featuredSnippetOpportunity: 'Low - focus on virality and sharing'
        },

        contentStructure: {
            aboveFold: {
                title: 'Engaging, clickbait-style hook',
                intro: 'Brief explanation of what user will discover',
                cta: 'Start Quiz / Begin button',
                socialProof: 'X people have taken this quiz'
            },
            interaction: {
                display: 'One question at a time (multi-step)',
                progress: 'Progress bar showing completion',
                visuals: 'Images or GIFs for each option',
                feedback: 'Immediate feedback after each answer'
            },
            results: {
                display: 'Personalized result with image/badge',
                shareButtons: 'Pre-filled social share text',
                retakeButton: 'Try again with different answers',
                relatedQuizzes: 'Take another quiz'
            },
            belowFold: {
                aboutQuiz: 'How results are determined',
                faqSection: '4-6 quiz-related questions',
                moreQuizzes: 'Grid of related quizzes',
                createOwn: 'CTA to create own quiz (premium)'
            }
        },

        monetization: {
            adPlacements: ['header', 'between-questions', 'before-results', 'footer'],
            affiliateOpportunities: {
                products: 'Products matching quiz results',
                courses: 'Educational content related to topic',
                services: 'Services relevant to result type'
            },
            leadCapture: {
                trigger: 'before_result',
                offer: 'Get full analysis / save results',
                value: 'Medium - engagement high but quality varies'
            }
        },

        engagementFeatures: [
            'Share result image auto-generated',
            'Compare results with friends',
            'Retake with different answers',
            'Download certificate/badge',
            'Leaderboard (if competitive)'
        ],

        prompt_enhancements: `
For interactive content, ensure:
- Multi-step flow (one question per page)
- Progress indicator
- Animated transitions
- Result image generation (shareable)
- Pre-filled social share text
- "Try again" encourages repeat usage
- Related content recommendations
- Mobile-first design (thumb-friendly)
- Loading states with fun copy
        `
    }
};

/**
 * Get tool template by category
 */
function getToolTemplate(category) {
    return TOOL_TEMPLATES[category.toLowerCase()] || null;
}

/**
 * Get all template categories
 */
function getAllTemplateCategories() {
    return Object.keys(TOOL_TEMPLATES);
}

/**
 * Get template suggestions based on app description
 */
function suggestTemplate(appDescription) {
    const desc = appDescription.toLowerCase();

    // Keyword matching for template suggestion
    if (desc.includes('calculat') || desc.includes('estimat') || desc.includes('compute')) {
        return 'calculator';
    }
    if (desc.includes('convert') || desc.includes('transform') || desc.includes('change')) {
        return 'converter';
    }
    if (desc.includes('generat') || desc.includes('create') || desc.includes('make') || desc.includes('build')) {
        return 'generator';
    }
    if (desc.includes('check') || desc.includes('validat') || desc.includes('test') || desc.includes('analyz')) {
        return 'checker';
    }
    if (desc.includes('quiz') || desc.includes('poll') || desc.includes('timer') || desc.includes('interactive')) {
        return 'interactive';
    }

    return null; // No specific template match
}

module.exports = {
    TOOL_TEMPLATES,
    getToolTemplate,
    getAllTemplateCategories,
    suggestTemplate
};
