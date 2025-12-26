// Module Info Section Component
// Creates collapsible "About this Module" sections for module pages

const MODULE_INFO = {
    'pe2': {
        title: 'Prompt Engineer v2 (PE2)',
        subtitle: 'Universal AI Tool Generator',
        icon: 'fa-robot',
        color: 'purple',
        description: 'The most advanced tool creation platform for building sophisticated AI applications. PE2 features multi-layered prompt architecture, self-optimization, calculation engines, and field-level monetization.',
        features: [
            {
                icon: 'fa-layer-group',
                title: 'Multi-Layered Prompts',
                desc: 'Build complex AI workflows with multiple interconnected prompt layers'
            },
            {
                icon: 'fa-brain',
                title: 'Self-Optimization',
                desc: 'AI automatically improves prompts based on usage patterns and feedback'
            },
            {
                icon: 'fa-calculator',
                title: 'Calculation Engine',
                desc: 'Integrate complex calculations and business logic into your tools'
            },
            {
                icon: 'fa-dollar-sign',
                title: 'Field-Level Monetization',
                desc: 'Charge users per field, per execution, or via subscription models'
            },
            {
                icon: 'fa-file-export',
                title: 'Export & Integration',
                desc: 'Export results to PDF, CSV, or integrate with external APIs'
            },
            {
                icon: 'fa-chart-line',
                title: 'Advanced Analytics',
                desc: 'Track usage, costs, revenue, and user engagement metrics'
            }
        ],
        useCases: [
            'Complex business assessment tools',
            'Financial calculators with AI insights',
            'Professional certification systems',
            'Enterprise decision support tools',
            'Multi-step workflow automation',
            'Premium consulting tools'
        ],
        gettingStarted: [
            'Click "Create New Tool" to start from scratch',
            'Choose a template from the gallery for quick start',
            'Define your tool\'s purpose and target audience',
            'Add fields and configure prompt layers',
            'Test your tool with sample data',
            'Deploy and share with your users'
        ],
        tips: [
            'Start simple - you can always add complexity later',
            'Use templates as learning examples',
            'Test thoroughly before deployment',
            'Enable analytics to understand user behavior',
            'Consider monetization strategy early in design'
        ],
        guideUrl: '/guides/pe2-getting-started.html'
    },
    'instavibe': {
        title: 'InstaVibe',
        subtitle: 'Conversational AI Web App Builder',
        icon: 'fa-magic',
        color: 'blue',
        description: 'Build interactive web apps through natural conversation. Just describe what you want, and InstaVibe generates a fully functional single-page application in minutes - no coding required.',
        features: [
            {
                icon: 'fa-comments',
                title: 'Conversational Building',
                desc: 'Describe your app in plain English through natural chat interface'
            },
            {
                icon: 'fa-bolt',
                title: 'Instant Generation',
                desc: 'See your app come to life in real-time as you chat'
            },
            {
                icon: 'fa-mobile-screen',
                title: 'Mobile-First Design',
                desc: 'All apps are responsive and work perfectly on any device'
            },
            {
                icon: 'fa-palette',
                title: 'Beautiful UI',
                desc: 'Modern, professional designs with Tailwind CSS styling'
            },
            {
                icon: 'fa-code',
                title: 'Edit & Customize',
                desc: 'Refine your app through conversation or direct code editing'
            },
            {
                icon: 'fa-rocket',
                title: 'One-Click Deploy',
                desc: 'Deploy instantly and share with a public URL'
            }
        ],
        useCases: [
            'Simple calculators and converters',
            'Interactive games and quizzes',
            'Form builders and surveys',
            'Utility tools and widgets',
            'Landing pages with interactivity',
            'Quick MVPs and prototypes'
        ],
        gettingStarted: [
            'Click "Start Building" to begin a conversation',
            'Describe your app idea in detail',
            'Review the generated preview',
            'Request changes through natural conversation',
            'Test your app in the live preview',
            'Deploy with one click when ready'
        ],
        tips: [
            'Be specific about what you want the app to do',
            'Mention styling preferences early (colors, layout)',
            'Test on mobile devices before deploying',
            'You can always regenerate or modify later',
            'Save multiple versions to compare options'
        ],
        guideUrl: '/guides/instavibe-getting-started.html'
    },
    'marketplace': {
        title: 'Tool Marketplace',
        subtitle: 'Discover & Share AI Tools',
        icon: 'fa-store',
        color: 'pink',
        description: 'Browse thousands of pre-built AI tools created by the community. Find solutions for common problems, learn from examples, or share your own creations and earn revenue.',
        features: [
            {
                icon: 'fa-search',
                title: 'Smart Search',
                desc: 'Find tools by category, keyword, or use case'
            },
            {
                icon: 'fa-star',
                title: 'Ratings & Reviews',
                desc: 'See what the community thinks before deploying'
            },
            {
                icon: 'fa-download',
                title: 'One-Click Deploy',
                desc: 'Deploy any marketplace tool to your account instantly'
            },
            {
                icon: 'fa-coins',
                title: 'Monetization',
                desc: 'Earn money from your published tools'
            },
            {
                icon: 'fa-shield-alt',
                title: 'Quality Assurance',
                desc: 'All tools are reviewed for safety and quality'
            },
            {
                icon: 'fa-users',
                title: 'Community Support',
                desc: 'Get help from creators and other users'
            }
        ],
        useCases: [
            'Finding pre-built solutions to common problems',
            'Learning from successful tool examples',
            'Deploying tools without building from scratch',
            'Earning passive income from your creations',
            'Building a portfolio of published tools',
            'Collaborating with other creators'
        ],
        gettingStarted: [
            'Browse by category or search for specific needs',
            'Preview tools before deploying',
            'Read reviews and check ratings',
            'Deploy tools with one click',
            'Customize deployed tools to your needs',
            'Publish your own tools to share with others'
        ],
        tips: [
            'Start with highly-rated tools from active creators',
            'Read the tool description carefully before deploying',
            'Test marketplace tools before sharing with clients',
            'Provide feedback to help improve tools',
            'Consider premium tools for advanced features'
        ],
        guideUrl: '/guides/marketplace-getting-started.html'
    },
    'output-gallery': {
        title: 'Output Gallery',
        subtitle: 'Manage Your AI-Generated Content',
        icon: 'fa-images',
        color: 'green',
        description: 'Centralized hub for viewing, organizing, and sharing all outputs generated by your AI tools. Features powerful search, tagging, and sharing capabilities.',
        features: [
            {
                icon: 'fa-folder-tree',
                title: 'Smart Organization',
                desc: 'Automatic categorization by tool, date, and type'
            },
            {
                icon: 'fa-tags',
                title: 'Custom Tagging',
                desc: 'Add tags and labels for easy retrieval'
            },
            {
                icon: 'fa-magnifying-glass',
                title: 'Powerful Search',
                desc: 'Find outputs instantly with full-text search'
            },
            {
                icon: 'fa-share-nodes',
                title: 'One-Click Sharing',
                desc: 'Share outputs via public link or direct download'
            },
            {
                icon: 'fa-file-export',
                title: 'Export Options',
                desc: 'Download as PDF, CSV, JSON, or other formats'
            },
            {
                icon: 'fa-chart-bar',
                title: 'Usage Analytics',
                desc: 'Track which outputs are viewed and shared most'
            }
        ],
        useCases: [
            'Managing client deliverables',
            'Building a portfolio of work',
            'Organizing research outputs',
            'Sharing results with team members',
            'Creating content libraries',
            'Tracking output quality over time'
        ],
        gettingStarted: [
            'All tool outputs automatically appear in gallery',
            'Use filters to find specific outputs',
            'Add tags and notes for organization',
            'Create collections for related outputs',
            'Share outputs with public or private links',
            'Export outputs in various formats'
        ],
        tips: [
            'Tag outputs immediately for easier finding later',
            'Use collections to group related work',
            'Delete low-quality outputs to keep gallery clean',
            'Enable notifications for important outputs',
            'Set default privacy settings for auto-generated outputs'
        ],
        guideUrl: '/guides/output-gallery-getting-started.html'
    }
};

function createModuleInfoSection(moduleKey) {
    const info = MODULE_INFO[moduleKey];
    if (!info) return '';

    return `
        <div class="bg-white rounded-xl shadow-lg p-6 mb-8" id="module-info-section">
            <!-- Header with Toggle -->
            <button
                onclick="toggleModuleInfo()"
                class="w-full flex items-center justify-between text-left group hover:bg-gray-50 -m-6 p-6 rounded-xl transition">
                <div class="flex items-center gap-4">
                    <div class="w-14 h-14 bg-gradient-to-br from-${info.color}-600 to-${info.color}-700 rounded-xl flex items-center justify-center">
                        <i class="fas ${info.icon} text-white text-2xl"></i>
                    </div>
                    <div>
                        <h2 class="text-2xl font-bold text-gray-900 flex items-center gap-2">
                            <i class="fas fa-info-circle text-${info.color}-600"></i>
                            About ${info.title}
                        </h2>
                        <p class="text-gray-600 text-sm">${info.subtitle}</p>
                    </div>
                </div>
                <div class="flex items-center gap-3">
                    <span class="text-sm text-gray-500 font-medium">Click to expand</span>
                    <i class="fas fa-chevron-down text-${info.color}-600 text-xl transition-transform group-hover:translate-y-1" id="module-info-chevron"></i>
                </div>
            </button>

            <!-- Collapsible Content -->
            <div id="module-info-content" class="hidden mt-6 pt-6 border-t border-gray-200">
                <!-- Description -->
                <p class="text-gray-700 text-lg leading-relaxed mb-8">
                    ${info.description}
                </p>

                <!-- Features Grid -->
                <div class="mb-8">
                    <h3 class="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
                        <i class="fas fa-star text-${info.color}-600"></i>
                        Key Features
                    </h3>
                    <div class="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                        ${info.features.map(feature => `
                            <div class="bg-gradient-to-br from-${info.color}-50 to-white p-4 rounded-lg border border-${info.color}-100 hover:shadow-md transition">
                                <div class="flex items-start gap-3">
                                    <div class="w-10 h-10 bg-${info.color}-600 rounded-lg flex items-center justify-center flex-shrink-0">
                                        <i class="fas ${feature.icon} text-white"></i>
                                    </div>
                                    <div>
                                        <h4 class="font-semibold text-gray-900 mb-1">${feature.title}</h4>
                                        <p class="text-sm text-gray-600">${feature.desc}</p>
                                    </div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>

                <!-- Two Column Layout -->
                <div class="grid md:grid-cols-2 gap-8 mb-8">
                    <!-- Use Cases -->
                    <div class="bg-gradient-to-br from-${info.color}-50 to-white p-6 rounded-lg border border-${info.color}-100">
                        <h3 class="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                            <i class="fas fa-lightbulb text-${info.color}-600"></i>
                            Perfect For
                        </h3>
                        <ul class="space-y-2">
                            ${info.useCases.map(useCase => `
                                <li class="flex items-start gap-2 text-gray-700">
                                    <i class="fas fa-check-circle text-${info.color}-600 mt-1 flex-shrink-0"></i>
                                    <span>${useCase}</span>
                                </li>
                            `).join('')}
                        </ul>
                    </div>

                    <!-- Getting Started -->
                    <div class="bg-gradient-to-br from-green-50 to-white p-6 rounded-lg border border-green-100">
                        <h3 class="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                            <i class="fas fa-rocket text-green-600"></i>
                            Getting Started
                        </h3>
                        <ol class="space-y-2">
                            ${info.gettingStarted.map((step, index) => `
                                <li class="flex items-start gap-3 text-gray-700">
                                    <span class="flex-shrink-0 w-6 h-6 bg-green-600 text-white rounded-full flex items-center justify-center text-sm font-bold">
                                        ${index + 1}
                                    </span>
                                    <span>${step}</span>
                                </li>
                            `).join('')}
                        </ol>
                    </div>
                </div>

                <!-- Tips -->
                <div class="bg-gradient-to-br from-yellow-50 to-white p-6 rounded-lg border border-yellow-200 mb-6">
                    <h3 class="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                        <i class="fas fa-lightbulb text-yellow-600"></i>
                        Pro Tips
                    </h3>
                    <ul class="space-y-2">
                        ${info.tips.map(tip => `
                            <li class="flex items-start gap-2 text-gray-700">
                                <i class="fas fa-arrow-right text-yellow-600 mt-1 flex-shrink-0"></i>
                                <span>${tip}</span>
                            </li>
                        `).join('')}
                    </ul>
                </div>

                <!-- CTA -->
                <div class="flex gap-4">
                    <a href="${info.guideUrl}"
                       class="flex-1 px-6 py-3 bg-gradient-to-r from-${info.color}-600 to-${info.color}-700 text-white rounded-lg hover:from-${info.color}-700 hover:to-${info.color}-800 transition font-semibold text-center shadow-lg">
                        <i class="fas fa-book-open mr-2"></i>
                        Read Full Guide
                    </a>
                    <button
                        onclick="toggleModuleInfo()"
                        class="px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition font-semibold">
                        <i class="fas fa-chevron-up mr-2"></i>
                        Collapse
                    </button>
                </div>
            </div>
        </div>
    `;
}

function toggleModuleInfo() {
    const content = document.getElementById('module-info-content');
    const chevron = document.getElementById('module-info-chevron');

    if (content.classList.contains('hidden')) {
        content.classList.remove('hidden');
        content.style.animation = 'fadeIn 0.3s ease-out';
        chevron.style.transform = 'rotate(180deg)';

        // Scroll to section smoothly
        setTimeout(() => {
            document.getElementById('module-info-section').scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }, 100);
    } else {
        content.classList.add('hidden');
        chevron.style.transform = 'rotate(0deg)';
    }
}

// Add animation styles
if (typeof document !== 'undefined') {
    const style = document.createElement('style');
    style.textContent = `
        @keyframes fadeIn {
            from {
                opacity: 0;
                transform: translateY(-10px);
            }
            to {
                opacity: 1;
                transform: translateY(0);
            }
        }
    `;
    document.head.appendChild(style);
}
