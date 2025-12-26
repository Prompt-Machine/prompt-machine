// InstaVibe Code Generation Service
// Multi-agent architecture for generating complete web applications

const Anthropic = require('@anthropic-ai/sdk');
const { logger } = require('../utils/logger');
const { query, transaction } = require('../config/database');
const { extractRequirements } = require('./instavibeConversation');
const AICostTracker = require('./aiCostTracker');
const { getToolTemplate, suggestTemplate } = require('../config/instavibe-tool-templates');

// Initialize Anthropic client
const anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || ''
});

// Model configuration
const CODE_GENERATION_MODEL = process.env.INSTAVIBE_CODE_MODEL || 'claude-sonnet-4-5-20250929';
const OPTIMIZATION_MODEL = process.env.INSTAVIBE_OPTIMIZATION_MODEL || 'claude-sonnet-4-5-20250929';
const MAX_TOKENS = 8192;

/**
 * Helper function to parse JSON from AI responses (strips markdown code fences and extracts JSON)
 * Handles cases where AI adds extra text before or after JSON, and malformed fence closures
 */
function parseAIJSON(content) {
    let jsonContent = content.trim();

    // Remove markdown code fences if present (handle both proper and malformed closures)
    if (jsonContent.startsWith('```')) {
        // Remove opening fence
        jsonContent = jsonContent.replace(/^```(?:json)?\s*\n?/, '');
        // Remove closing fence - use replace with limit to handle text after fence
        const closingFenceIndex = jsonContent.indexOf('```');
        if (closingFenceIndex !== -1) {
            jsonContent = jsonContent.substring(0, closingFenceIndex);
        }
        jsonContent = jsonContent.trim();
    }

    // Find the JSON object/array bounds
    // Look for the first { or [ and match it to the last } or ]
    const startChar = jsonContent.indexOf('{') !== -1 ? '{' : '[';
    const endChar = startChar === '{' ? '}' : ']';
    const startIndex = jsonContent.indexOf(startChar);
    const lastIndex = jsonContent.lastIndexOf(endChar);

    if (startIndex !== -1 && lastIndex !== -1 && lastIndex > startIndex) {
        jsonContent = jsonContent.substring(startIndex, lastIndex + 1);
    } else {
        throw new Error('No valid JSON object or array found in AI response');
    }

    // Remove any trailing commas before closing braces/brackets (common AI mistake)
    jsonContent = jsonContent.replace(/,\s*([}\]])/g, '$1');

    // Try to parse, and if it fails, try to fix common issues
    try {
        return JSON.parse(jsonContent);
    } catch (error) {
        // Log the problematic JSON for debugging
        logger.warn('Initial JSON parse failed, attempting to fix common issues:', {
            error: error.message,
            jsonLength: jsonContent.length,
            preview: jsonContent.substring(0, 200)
        });

        // Try multiple cleanup strategies
        try {
            // Remove any control characters that might break JSON
            jsonContent = jsonContent.replace(/[\x00-\x1F\x7F-\x9F]/g, '');

            // Fix missing commas between properties (common AI error)
            // Look for patterns like: "value"\n    "nextKey": and add comma
            jsonContent = jsonContent.replace(/"\s*\n\s*"/g, '",\n    "');

            // Fix missing commas between array elements
            jsonContent = jsonContent.replace(/}\s*\n\s*{/g, '},\n    {');

            // Remove any trailing commas before closing braces (already done above, but do again)
            jsonContent = jsonContent.replace(/,(\s*[}\]])/g, '$1');

            return JSON.parse(jsonContent);
        } catch (secondError) {
            // Last attempt: try to find properly balanced JSON
            try {
                const balanced = findBalancedJSON(jsonContent);
                if (balanced) {
                    return JSON.parse(balanced);
                }
            } catch (thirdError) {
                // Give up
            }

            logger.error('JSON parse failed after all cleanup attempts:', {
                error: secondError.message,
                jsonLength: jsonContent.length,
                sample: jsonContent.substring(0, 500)
            });
            throw new Error(`Failed to parse AI JSON response: ${secondError.message}`);
        }
    }
}

/**
 * Find properly balanced JSON by counting braces
 */
function findBalancedJSON(content) {
    const start = content.indexOf('{');
    if (start === -1) return null;

    let depth = 0;
    let inString = false;
    let escapeNext = false;

    for (let i = start; i < content.length; i++) {
        const char = content[i];

        if (escapeNext) {
            escapeNext = false;
            continue;
        }

        if (char === '\\') {
            escapeNext = true;
            continue;
        }

        if (char === '"' && !escapeNext) {
            inString = !inString;
            continue;
        }

        if (inString) continue;

        if (char === '{') depth++;
        if (char === '}') depth--;

        if (depth === 0) {
            return content.substring(start, i + 1);
        }
    }

    return null;
}

/**
 * Helper function to strip markdown code fences from HTML responses
 * Handles cases where AI wraps HTML in ```html ... ``` blocks
 */
function stripCodeFences(content) {
    let cleanContent = content.trim();

    // Check if content starts with code fence
    const htmlFencePattern = /^```(?:html)?\s*\n?/;
    if (htmlFencePattern.test(cleanContent)) {
        // Remove opening fence (```html or just ```)
        cleanContent = cleanContent.replace(htmlFencePattern, '');

        // Remove closing fence (```)
        // Find last occurrence of ``` and remove everything from there
        const closingFenceIndex = cleanContent.lastIndexOf('```');
        if (closingFenceIndex !== -1) {
            cleanContent = cleanContent.substring(0, closingFenceIndex);
        }

        cleanContent = cleanContent.trim();
    }

    return cleanContent;
}

/**
 * Specialized AI agents for different aspects of code generation
 */
const AGENT_PROMPTS = {
    html_architect: `You are an expert HTML5 architect specializing in semantic, accessible, and SEO-friendly markup.

Your responsibilities:
- Create clean, semantic HTML5 structure
- Ensure accessibility (ARIA labels, semantic tags, keyboard navigation)
- Optimize for SEO (meta tags, Open Graph, structured data)
- Build responsive, mobile-first layouts
- Include proper document structure and metadata
- Add social sharing buttons (Twitter, Facebook, LinkedIn, WhatsApp, Email)
- Include viral growth features (share prompts, achievement indicators)

Generate ONLY the HTML code. Use modern best practices and ensure all elements have proper IDs and classes for JavaScript interaction.

ALWAYS include a floating social sharing bar with these share buttons:
- Twitter (X)
- Facebook
- LinkedIn
- WhatsApp
- Email
- Copy Link

Make sharing prominent but not intrusive. Use icons and position strategically.`,

    css_designer: `You are an expert CSS3 designer specializing in modern, responsive, and performant stylesheets.

Your responsibilities:
- Create beautiful, responsive designs using CSS3
- Use Tailwind CSS utility classes for rapid development
- Implement smooth animations and transitions
- Ensure cross-browser compatibility
- Optimize for performance (no unnecessary rules)
- Support dark mode if requested
- Create mobile-first responsive designs

Generate ONLY the CSS code. Use CSS custom properties for theming. Include both Tailwind utilities and custom CSS as needed.`,

    javascript_engineer: `You are an expert JavaScript engineer specializing in vanilla JavaScript for web applications.

Your responsibilities:
- Write clean, modern ES6+ JavaScript
- Implement all interactive functionality
- Handle data storage (localStorage/IndexedDB)
- Create smooth UI interactions
- Implement proper error handling
- Optimize for performance
- Ensure code is well-commented and maintainable

Generate ONLY the JavaScript code. No frameworks - pure vanilla JS. Use modern features like async/await, destructuring, modules, etc.`,

    seo_specialist: `You are an SEO specialist optimizing web applications for search engines and social sharing.

Your responsibilities:
- Generate comprehensive meta tags (title, description, keywords)
- Create Open Graph tags for social sharing
- Add Twitter Card metadata
- Generate JSON-LD structured data
- Suggest semantic HTML improvements
- Optimize for Core Web Vitals
- Create SEO-friendly URLs and content structure

Provide SEO optimization recommendations and meta tag configurations.`,

    code_synthesizer: `You are a senior software architect responsible for integrating multiple code components into a cohesive web application.

Your responsibilities:
- Integrate HTML, CSS, and JavaScript seamlessly
- Ensure all components work together properly
- Add PWA manifest and service worker support
- Inject advertising code in optimal positions
- Optimize bundle size and performance
- Validate code quality and completeness
- Add proper error boundaries and fallbacks

Create the final, production-ready web application code.`,

    quality_auditor: `You are a code quality auditor performing final checks before deployment.

Your responsibilities:
- Check for syntax errors
- Validate accessibility compliance
- Test responsive design breakpoints
- Verify SEO optimization
- Check performance optimizations
- Validate data persistence logic
- Ensure error handling is comprehensive

Provide a quality score (0-100) and list any issues found.`
};

/**
 * Generate HTML structure
 */
async function generateHTML(requirements, trackingContext = {}) {
    try {
        const prompt = `Generate a complete HTML5 document for this web application:

**Application Details:**
- Name: ${requirements.app_name}
- Type: ${requirements.app_type}
- Description: ${requirements.description}

**Features to Include:**
${requirements.features.map(f => `- ${f.name}: ${f.description}`).join('\n')}

**Design Preferences:**
- Style: ${requirements.design.style}
- Color Scheme: ${requirements.design.color_scheme}
- Layout: ${requirements.design.layout}

**Technical Requirements:**
- Responsive: ${requirements.technical_requirements.responsive}
- SEO Important: ${requirements.technical_requirements.seo_important}

Generate a complete, semantic HTML5 document with:
1. Proper DOCTYPE and meta tags
2. Semantic structure (header, main, footer, sections)
3. All UI elements needed for the features
4. Accessibility attributes (ARIA labels, roles)
5. IDs and classes for JavaScript interaction
6. Placeholder divs for advertising if needed

Return ONLY the HTML code, no explanations.`;

        const startTime = Date.now();
        const response = await anthropic.messages.create({
            model: CODE_GENERATION_MODEL,
            max_tokens: MAX_TOKENS,
            system: AGENT_PROMPTS.html_architect,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        // Track AI cost
        if (trackingContext.userId) {
            await AICostTracker.track({
                userId: trackingContext.userId,
                clientId: trackingContext.clientId || null,
                projectId: trackingContext.projectId || null,
                moduleSlug: 'instavibe',
                modelName: CODE_GENERATION_MODEL,
                provider: 'anthropic',
                inputTokens: response.usage?.input_tokens || 0,
                outputTokens: response.usage?.output_tokens || 0,
                cacheCreationTokens: response.usage?.cache_creation_input_tokens || 0,
                cacheReadTokens: response.usage?.cache_read_input_tokens || 0,
                latencyMs: Date.now() - startTime,
                cacheHit: (response.usage?.cache_read_input_tokens || 0) > 0,
                wasAutoRouted: false,
                requestId: response.id || null,
                endpoint: 'instavibe/generateHTML',
                metadata: {
                    app_name: requirements.app_name,
                    app_type: requirements.app_type
                }
            });
        }

        let htmlCode = response.content[0].text;

        // Clean markdown code fences from HTML
        htmlCode = htmlCode.replace(/```html\n?/g, '').replace(/```\n?$/g, '').trim();

        return {
            success: true,
            code: htmlCode,
            tokens: {
                input: response.usage.input_tokens,
                output: response.usage.output_tokens
            }
        };

    } catch (error) {
        logger.error('HTML generation error:', error);
        return {
            success: false,
            error: error.message,
            code: null
        };
    }
}

/**
 * Generate CSS styles
 */
async function generateCSS(requirements, htmlCode) {
    try {
        const prompt = `Generate CSS3 styles for this web application:

**Application Details:**
- Name: ${requirements.app_name}
- Type: ${requirements.app_type}

**Design Preferences:**
- Style: ${requirements.design.style}
- Color Scheme: ${requirements.design.color_scheme}
- Layout: ${requirements.design.layout}

**HTML Structure:**
\`\`\`html
${htmlCode.substring(0, 2000)}... (truncated)
\`\`\`

Generate comprehensive CSS that:
1. Uses Tailwind CSS utility classes (via CDN in HTML)
2. Adds custom CSS for unique styling
3. Implements responsive design (mobile-first)
4. Creates smooth animations and transitions
5. Uses CSS custom properties for theming
6. Ensures accessibility (focus states, contrast)
7. Optimizes for performance

Return ONLY the CSS code, no explanations. Include both:
- Custom CSS for unique styles
- Additional utility classes if needed`;

        const response = await anthropic.messages.create({
            model: CODE_GENERATION_MODEL,
            max_tokens: MAX_TOKENS,
            system: AGENT_PROMPTS.css_designer,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        let cssCode = response.content[0].text;

        // Clean markdown code fences from CSS
        cssCode = cssCode.replace(/```css\n?/g, '').replace(/```\n?$/g, '').trim();

        return {
            success: true,
            code: cssCode,
            tokens: {
                input: response.usage.input_tokens,
                output: response.usage.output_tokens
            }
        };

    } catch (error) {
        logger.error('CSS generation error:', error);
        return {
            success: false,
            error: error.message,
            code: null
        };
    }
}

/**
 * Generate JavaScript functionality
 */
async function generateJavaScript(requirements, htmlCode) {
    try {
        const prompt = `Generate JavaScript code for this web application:

**Application Details:**
- Name: ${requirements.app_name}
- Type: ${requirements.app_type}
- Description: ${requirements.description}

**Features to Implement:**
${requirements.features.map(f => `- ${f.name}: ${f.description} (Priority: ${f.priority})`).join('\n')}

**Data Storage:**
- Type: ${requirements.data_storage.type}
- Structure: ${requirements.data_storage.data_structure}

**HTML Structure:**
\`\`\`html
${htmlCode.substring(0, 2000)}... (truncated)
\`\`\`

Generate complete JavaScript that:
1. Implements all features using vanilla JS (ES6+)
2. Handles data persistence (${requirements.data_storage.type})
3. Creates smooth UI interactions
4. Implements proper error handling
5. Validates user input
6. Optimizes performance (debouncing, efficient DOM updates)
7. Uses modern JavaScript features (async/await, destructuring, etc.)
8. Includes comprehensive comments

Return ONLY the JavaScript code, no explanations. Include:
- All event listeners
- Data management functions
- UI update functions
- Storage functions
- Initialization code`;

        const response = await anthropic.messages.create({
            model: CODE_GENERATION_MODEL,
            max_tokens: MAX_TOKENS,
            system: AGENT_PROMPTS.javascript_engineer,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        let jsCode = response.content[0].text;

        // Clean markdown code fences from JavaScript
        jsCode = jsCode.replace(/```javascript\n?/g, '').replace(/```js\n?/g, '').replace(/```\n?$/g, '').trim();

        return {
            success: true,
            code: jsCode,
            tokens: {
                input: response.usage.input_tokens,
                output: response.usage.output_tokens
            }
        };

    } catch (error) {
        logger.error('JavaScript generation error:', error);
        return {
            success: false,
            error: error.message,
            code: null
        };
    }
}

/**
 * Create default SEO metadata as fallback when AI generation fails
 */
function createDefaultSEO(requirements) {
    const appName = requirements.app_name || 'Web Application';
    const description = requirements.description || 'A powerful web application';

    return {
        title: `${appName} - Free Online Tool`,
        description: description.substring(0, 160),
        keywords: [
            appName.toLowerCase(),
            requirements.app_type || 'web app',
            'free online tool',
            'web application'
        ],
        og_tags: {
            'og:title': appName,
            'og:description': description,
            'og:type': 'website',
            'og:image': 'https://prompt-machine.com/images/default-og.jpg'
        },
        twitter_tags: {
            'twitter:card': 'summary_large_image',
            'twitter:title': appName,
            'twitter:description': description,
            'twitter:image': 'https://prompt-machine.com/images/default-twitter.jpg'
        },
        schemas: {
            WebApplication: {
                '@context': 'https://schema.org',
                '@type': 'WebApplication',
                name: appName,
                description: description,
                applicationCategory: 'UtilityApplication',
                offers: {
                    '@type': 'Offer',
                    price: '0',
                    priceCurrency: 'USD'
                }
            }
        }
    };
}

/**
 * Create default Q&A pairs as fallback when AI generation fails
 */
function createDefaultQA(requirements) {
    const appName = requirements.app_name || 'this application';

    return {
        qa_pairs: [
            {
                question: `What is ${appName}?`,
                answer: requirements.description || `${appName} is a free web application designed to help users accomplish their tasks efficiently.`
            },
            {
                question: `How do I use ${appName}?`,
                answer: `Simply visit the application, enter your information, and click the appropriate button to get results.`
            },
            {
                question: `Is ${appName} free?`,
                answer: `Yes, ${appName} is completely free to use with no registration required.`
            }
        ]
    };
}

/**
 * Generate SEO metadata with advanced schemas for AI search optimization
 */
async function generateSEO(requirements) {
    try {
        const prompt = `Generate comprehensive SEO metadata optimized for search engines AND AI-powered search (ChatGPT, Perplexity, Bard) for this web application:

**Application:**
- Name: ${requirements.app_name}
- Type: ${requirements.app_type}
- Description: ${requirements.description}
- Purpose: ${requirements.user_expectations}
- Features: ${requirements.features.map(f => f.name).join(', ')}

Generate COMPLETE SEO metadata including:

1. **Basic Meta Tags:**
   - Title tag (50-60 chars, keyword-rich)
   - Meta description (150-160 chars, compelling)
   - Keywords (10-15 relevant terms)

2. **Social Sharing:**
   - Open Graph tags (Facebook, LinkedIn)
   - Twitter Card tags (summary_large_image)

3. **Advanced Schema.org Structured Data:**
   - WebApplication schema (full details)
   - FAQPage schema (5-7 common questions)
   - HowTo schema (step-by-step usage)
   - BreadcrumbList schema
   - AggregateRating schema

4. **AI Search Optimization:**
   - Natural language description for AI understanding
   - Use cases (3-5 specific scenarios)
   - Feature list in conversational format

**CRITICAL: Return ONLY valid JSON. No markdown, no code fences, no explanatory text before or after.**
**Start your response with { and end with }. Nothing else.**

Return this exact JSON structure:
{
    "title": "...",
    "description": "...",
    "keywords": ["keyword1", "keyword2"],
    "og_tags": {
        "og:title": "...",
        "og:description": "...",
        "og:type": "website",
        "og:image": "...",
        "og:image:width": "1200",
        "og:image:height": "630"
    },
    "twitter_tags": {
        "twitter:card": "summary_large_image",
        "twitter:title": "...",
        "twitter:description": "...",
        "twitter:image": "..."
    },
    "schemas": {
        "WebApplication": {
            "@context": "https://schema.org",
            "@type": "WebApplication",
            "name": "...",
            "url": "",
            "description": "...",
            "applicationCategory": "...",
            "operatingSystem": "Web Browser",
            "browserRequirements": "Requires JavaScript",
            "offers": {
                "@type": "Offer",
                "price": "0",
                "priceCurrency": "USD"
            },
            "aggregateRating": {
                "@type": "AggregateRating",
                "ratingValue": "0",
                "reviewCount": "0"
            },
            "softwareVersion": "1.0",
            "author": {
                "@type": "Organization",
                "name": "Prompt Machine"
            }
        },
        "FAQPage": {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
                {
                    "@type": "Question",
                    "name": "What is [app name]?",
                    "acceptedAnswer": {
                        "@type": "Answer",
                        "text": "..."
                    }
                }
            ]
        },
        "HowTo": {
            "@context": "https://schema.org",
            "@type": "HowTo",
            "name": "How to use [app name]",
            "description": "...",
            "step": [
                {
                    "@type": "HowToStep",
                    "position": 1,
                    "name": "...",
                    "text": "..."
                }
            ]
        },
        "BreadcrumbList": {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {
                    "@type": "ListItem",
                    "position": 1,
                    "name": "Home",
                    "item": ""
                },
                {
                    "@type": "ListItem",
                    "position": 2,
                    "name": "...",
                    "item": ""
                }
            ]
        }
    },
    "ai_optimization": {
        "natural_language_description": "...",
        "use_cases": ["...", "...", "..."],
        "features_conversational": ["...", "...", "..."]
    }
}`;

        const response = await anthropic.messages.create({
            model: OPTIMIZATION_MODEL,
            max_tokens: 4096,
            system: AGENT_PROMPTS.seo_specialist,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const content = response.content[0].text;

        let seoData;
        try {
            seoData = parseAIJSON(content);
        } catch (parseError) {
            logger.warn('SEO JSON parse failed, using fallback defaults:', parseError.message);
            // Use comprehensive fallback
            seoData = createDefaultSEO(requirements);
        }

        return {
            success: true,
            seo: seoData,
            tokens: {
                input: response.usage.input_tokens,
                output: response.usage.output_tokens
            }
        };

    } catch (error) {
        logger.error('SEO generation error:', error);
        return {
            success: false,
            error: error.message,
            seo: createDefaultSEO(requirements),
            tokens: { input: 0, output: 0 }
        };
    }
}

/**
 * Generate PWA manifest
 */
function generatePWAManifest(appName, appDescription, appType, themeColor = '#6366f1') {
    return {
        name: appName,
        short_name: appName.length > 12 ? appName.substring(0, 12) : appName,
        description: appDescription,
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: themeColor,
        orientation: 'any',
        categories: [appType, 'utilities', 'productivity'],
        icons: [
            {
                src: '/images/icon-192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any maskable'
            },
            {
                src: '/images/icon-512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any maskable'
            }
        ],
        screenshots: [
            {
                src: '/images/screenshot-desktop.png',
                sizes: '1280x720',
                type: 'image/png',
                form_factor: 'wide'
            },
            {
                src: '/images/screenshot-mobile.png',
                sizes: '750x1334',
                type: 'image/png',
                form_factor: 'narrow'
            }
        ],
        shortcuts: [
            {
                name: `Open ${appName}`,
                short_name: 'Open',
                description: `Quick access to ${appName}`,
                url: '/',
                icons: [{ src: '/images/icon-192.png', sizes: '192x192' }]
            }
        ],
        share_target: {
            action: '/share',
            method: 'POST',
            enctype: 'multipart/form-data',
            params: {
                title: 'title',
                text: 'text',
                url: 'url'
            }
        },
        related_applications: [],
        prefer_related_applications: false
    };
}

/**
 * Generate service worker code
 */
function generateServiceWorker(appName, version = '1.0.0') {
    return `
// Service Worker for ${appName}
const CACHE_NAME = '${appName.toLowerCase().replace(/\\s+/g, '-')}-v${version}';
const urlsToCache = [
    '/',
    '/manifest.json',
    '/images/icon-192.png',
    '/images/icon-512.png'
];

// Install event - cache resources
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(urlsToCache))
            .then(() => self.skipWaiting())
    );
});

// Activate event - clean up old caches
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    if (cacheName !== CACHE_NAME) {
                        return caches.delete(cacheName);
                    }
                })
            );
        }).then(() => self.clients.claim())
    );
});

// Fetch event - serve from cache, fallback to network
self.addEventListener('fetch', event => {
    event.respondWith(
        caches.match(event.request)
            .then(response => {
                // Cache hit - return response
                if (response) {
                    return response;
                }

                // Clone the request
                const fetchRequest = event.request.clone();

                return fetch(fetchRequest).then(response => {
                    // Check if valid response
                    if (!response || response.status !== 200 || response.type !== 'basic') {
                        return response;
                    }

                    // Clone the response
                    const responseToCache = response.clone();

                    caches.open(CACHE_NAME).then(cache => {
                        cache.put(event.request, responseToCache);
                    });

                    return response;
                });
            })
    );
});

// Background sync
self.addEventListener('sync', event => {
    if (event.tag === 'sync-analytics') {
        event.waitUntil(syncAnalytics());
    }
});

async function syncAnalytics() {
    // Sync any pending analytics data
    const cache = await caches.open('analytics-cache');
    const requests = await cache.keys();

    for (const request of requests) {
        try {
            await fetch(request.clone());
            await cache.delete(request);
        } catch (err) {
            logger.info('Sync failed, will retry:', err);
        }
    }
}

// Push notifications (if needed in future)
self.addEventListener('push', event => {
    const options = {
        body: event.data ? event.data.text() : 'New update available',
        icon: '/images/icon-192.png',
        badge: '/images/badge-72.png',
        vibrate: [200, 100, 200],
        data: {
            dateOfArrival: Date.now(),
            primaryKey: 1
        }
    };

    event.waitUntil(
        self.registration.showNotification('${appName}', options)
    );
});
`;
}

/**
 * Generate email capture widget
 */
function generateEmailCaptureWidget(appName, projectId, position = 'bottom') {
    const emailCaptureService = require('./emailCaptureService');
    return emailCaptureService.generateEmailCaptureWidget(appName, projectId, position);
}

/**
 * Generate Core Web Vitals tracking code
 */
function generateCoreWebVitalsTracking() {
    return `
// Core Web Vitals Tracking
(function() {
    // Polyfill for older browsers
    function getCLS(metric) {
        const value = metric.value;
        const rating = value > 0.25 ? 'poor' : value > 0.1 ? 'needs-improvement' : 'good';
        return { name: 'CLS', value, rating };
    }

    function getFID(metric) {
        const value = metric.value;
        const rating = value > 300 ? 'poor' : value > 100 ? 'needs-improvement' : 'good';
        return { name: 'FID', value, rating };
    }

    function getLCP(metric) {
        const value = metric.value;
        const rating = value > 4000 ? 'poor' : value > 2500 ? 'needs-improvement' : 'good';
        return { name: 'LCP', value, rating };
    }

    function getFCP(metric) {
        const value = metric.value;
        const rating = value > 3000 ? 'poor' : value > 1800 ? 'needs-improvement' : 'good';
        return { name: 'FCP', value, rating };
    }

    function getTTFB(metric) {
        const value = metric.value;
        const rating = value > 800 ? 'poor' : value > 200 ? 'needs-improvement' : 'good';
        return { name: 'TTFB', value, rating };
    }

    // Send metric to analytics
    function sendToAnalytics(metric) {
        const body = JSON.stringify({
            event_type: 'interaction',
            platform: 'core_web_vitals',
            url: window.location.href,
            timestamp: new Date().toISOString(),
            metadata: {
                metric_name: metric.name,
                metric_value: metric.value,
                metric_rating: metric.rating,
                user_agent: navigator.userAgent,
                connection_type: navigator.connection ? navigator.connection.effectiveType : 'unknown'
            }
        });

        // Use sendBeacon if available (more reliable for page unload)
        if (navigator.sendBeacon) {
            navigator.sendBeacon('/api/instavibe/analytics/track', body);
        } else {
            fetch('/api/instavibe/analytics/track', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: body,
                keepalive: true
            }).catch(() => {}); // Silent fail
        }
    }

    // Use web-vitals library if available, otherwise use Performance API
    if (typeof webVitals !== 'undefined') {
        webVitals.getCLS(m => sendToAnalytics(getCLS(m)));
        webVitals.getFID(m => sendToAnalytics(getFID(m)));
        webVitals.getLCP(m => sendToAnalytics(getLCP(m)));
        webVitals.getFCP(m => sendToAnalytics(getFCP(m)));
        webVitals.getTTFB(m => sendToAnalytics(getTTFB(m)));
    } else if ('PerformanceObserver' in window) {
        // Fallback to Performance Observer API
        try {
            // LCP
            new PerformanceObserver((list) => {
                const entries = list.getEntries();
                const lastEntry = entries[entries.length - 1];
                sendToAnalytics(getLCP({ value: lastEntry.renderTime || lastEntry.loadTime }));
            }).observe({ entryTypes: ['largest-contentful-paint'] });

            // FID
            new PerformanceObserver((list) => {
                list.getEntries().forEach(entry => {
                    sendToAnalytics(getFID({ value: entry.processingStart - entry.startTime }));
                });
            }).observe({ entryTypes: ['first-input'] });

            // CLS
            let clsValue = 0;
            new PerformanceObserver((list) => {
                list.getEntries().forEach(entry => {
                    if (!entry.hadRecentInput) {
                        clsValue += entry.value;
                    }
                });
            }).observe({ entryTypes: ['layout-shift'] });

            // Send CLS on page hide
            window.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'hidden') {
                    sendToAnalytics(getCLS({ value: clsValue }));
                }
            });
        } catch (e) {
            console.warn('Performance tracking not supported:', e);
        }
    }

    // Track page load time
    window.addEventListener('load', () => {
        setTimeout(() => {
            const perfData = performance.timing;
            const pageLoadTime = perfData.loadEventEnd - perfData.navigationStart;
            const connectTime = perfData.responseEnd - perfData.requestStart;
            const renderTime = perfData.domComplete - perfData.domLoading;

            sendToAnalytics({
                name: 'PAGE_LOAD',
                value: pageLoadTime,
                rating: pageLoadTime > 3000 ? 'poor' : pageLoadTime > 1000 ? 'needs-improvement' : 'good',
                details: { connectTime, renderTime }
            });
        }, 0);
    });
})();
`;
}

/**
 * Generate social sharing functionality
 */
function generateSocialSharingCode(appName, appDescription, appUrl) {
    return `
// Social Sharing Functionality
const socialSharing = {
    appName: "${appName}",
    appDescription: "${appDescription}",
    appUrl: window.location.href,

    // Track share events
    trackShare(platform) {
        // Send share event to analytics
        if (typeof fetch !== 'undefined') {
            fetch('/api/instavibe/analytics/track', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    event_type: 'share',
                    platform: platform,
                    url: this.appUrl,
                    timestamp: new Date().toISOString()
                })
            }).catch(() => {}); // Silent fail
        }

        // Store in localStorage for user stats
        const shares = JSON.parse(localStorage.getItem('userShares') || '[]');
        shares.push({ platform, timestamp: Date.now() });
        localStorage.setItem('userShares', JSON.stringify(shares));
    },

    // Native share using Web Share API (recommended for mobile)
    async shareNative() {
        if (navigator.share) {
            try {
                await navigator.share({
                    title: this.appName,
                    text: this.appDescription,
                    url: this.appUrl
                });
                this.trackShare('native');
                return true;
            } catch (err) {
                if (err.name === 'AbortError') return false;
            }
        }
        return false;
    },

    // Share on Twitter/X - navigates directly (no popup)
    shareOnTwitter() {
        const text = encodeURIComponent(\`Check out \${this.appName}! \${this.appDescription}\`);
        const url = encodeURIComponent(this.appUrl);
        window.location.href = \`https://twitter.com/intent/tweet?text=\${text}&url=\${url}\`;
        this.trackShare('twitter');
    },

    // Share on Facebook - navigates directly (no popup)
    shareOnFacebook() {
        const url = encodeURIComponent(this.appUrl);
        window.location.href = \`https://www.facebook.com/sharer/sharer.php?u=\${url}\`;
        this.trackShare('facebook');
    },

    // Share on LinkedIn - navigates directly (no popup)
    shareOnLinkedIn() {
        const url = encodeURIComponent(this.appUrl);
        window.location.href = \`https://www.linkedin.com/sharing/share-offsite/?url=\${url}\`;
        this.trackShare('linkedin');
    },

    // Share on WhatsApp - uses wa.me (works on all devices, no popup)
    shareOnWhatsApp() {
        const text = encodeURIComponent(\`\${this.appName}: \${this.appDescription} - \${this.appUrl}\`);
        window.location.href = \`https://wa.me/?text=\${text}\`;
        this.trackShare('whatsapp');
    },

    // Share via Email
    shareViaEmail() {
        const subject = encodeURIComponent(\`Check out \${this.appName}!\`);
        const body = encodeURIComponent(\`I found this awesome tool: \${this.appName}\\n\\n\${this.appDescription}\\n\\nTry it here: \${this.appUrl}\`);
        window.location.href = \`mailto:?subject=\${subject}&body=\${body}\`;
        this.trackShare('email');
    },

    // Copy link to clipboard
    async copyLink() {
        try {
            if (navigator.clipboard) {
                await navigator.clipboard.writeText(this.appUrl);
            } else {
                // Fallback for older browsers
                const textArea = document.createElement('textarea');
                textArea.value = this.appUrl;
                textArea.style.position = 'fixed';
                textArea.style.left = '-999999px';
                document.body.appendChild(textArea);
                textArea.select();
                document.execCommand('copy');
                document.body.removeChild(textArea);
            }
            this.trackShare('copy_link');
            this.showCopyNotification();
        } catch (err) {
            console.error('Failed to copy link:', err);
        }
    },

    // Show copy notification
    showCopyNotification() {
        const notification = document.createElement('div');
        notification.textContent = 'Link copied to clipboard!';
        notification.style.cssText = 'position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); background: #10b981; color: white; padding: 12px 24px; border-radius: 8px; z-index: 10000; animation: fadeIn 0.3s ease-in;';
        document.body.appendChild(notification);
        setTimeout(() => {
            notification.style.animation = 'fadeOut 0.3s ease-out';
            setTimeout(() => notification.remove(), 300);
        }, 2000);
    }
};

// Add CSS for animations
const style = document.createElement('style');
style.textContent = \`
@keyframes fadeIn {
    from { opacity: 0; transform: translateX(-50%) translateY(20px); }
    to { opacity: 1; transform: translateX(-50%) translateY(0); }
}
@keyframes fadeOut {
    from { opacity: 1; transform: translateX(-50%) translateY(0); }
    to { opacity: 0; transform: translateX(-50%) translateY(20px); }
}
\`;
document.head.appendChild(style);

// Make socialSharing globally accessible
window.socialSharing = socialSharing;
`;
}

/**
 * Generate Q&A pairs for AI search optimization
 */
async function generateQAPairs(requirements, appUrl = '') {
    try {
        const prompt = `Generate 10 natural language Q&A pairs optimized for AI assistants (ChatGPT, Perplexity, Bard) about this web application:

**Application:**
- Name: ${requirements.app_name}
- Type: ${requirements.app_type}
- Description: ${requirements.description}
- Features: ${requirements.features.map(f => f.name).join(', ')}

Generate Q&A pairs that:
- Use natural, conversational language
- Cover common user questions
- Include how-to instructions
- Address comparisons and alternatives
- Explain best practices
- Define use cases
- Answer "why" questions

**CRITICAL: Return ONLY a valid JSON array. No markdown, no code fences, no explanatory text.**
**Start your response with [ and end with ]. Nothing else.**

Format as this exact JSON array:
[
    {
        "question": "Natural question a user might ask",
        "answer": "Clear, comprehensive answer (2-3 sentences)",
        "keywords": ["relevant", "keywords"],
        "category": "how-to|feature|use-case|comparison|troubleshooting"
    }
]

Focus on questions like:
- "What is ${requirements.app_name}?"
- "How do I use ${requirements.app_name}?"
- "Is ${requirements.app_name} free?"
- "What are the main features of ${requirements.app_name}?"
- "When should I use ${requirements.app_name}?"
- "What makes ${requirements.app_name} unique?"
- "Can I use ${requirements.app_name} on mobile?"
- "Do I need to create an account?"
- "How does ${requirements.app_name} work?"
- "What are common use cases for ${requirements.app_name}?"`;

        const response = await anthropic.messages.create({
            model: OPTIMIZATION_MODEL,
            max_tokens: 3072,
            system: `You are an expert at creating natural language Q&A content optimized for AI search engines and voice assistants.`,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const content = response.content[0].text;

        let qaPairs;
        try {
            qaPairs = parseAIJSON(content);
        } catch (parseError) {
            logger.warn('Q&A JSON parse failed, using fallback defaults:', parseError.message);
            // Use fallback defaults
            const fallback = createDefaultQA(requirements);
            qaPairs = fallback.qa_pairs;
        }

        return {
            success: true,
            qa_pairs: qaPairs,
            tokens: {
                input: response.usage.input_tokens,
                output: response.usage.output_tokens
            }
        };

    } catch (error) {
        logger.error('Q&A generation error:', error);
        const fallback = createDefaultQA(requirements);
        return {
            success: false,
            error: error.message,
            qa_pairs: fallback.qa_pairs,
            tokens: { input: 0, output: 0 }
        };
    }
}

/**
 * Synthesize final application code
 */
async function synthesizeApplication({
    requirements,
    htmlCode,
    cssCode,
    jsCode,
    seoData,
    qaPairs = [],
    advertisingEnabled = false,
    adConfig = {}
}) {
    try {
        const adSenseId = process.env.ADSENSE_PUBLISHER_ID || 'ca-pub-XXXXXXXXXXXXXXXX';

        // Detect tool category and get template guidance
        const toolCategory = suggestTemplate(requirements.description || requirements.app_name || '');
        const template = toolCategory ? getToolTemplate(toolCategory) : null;

        // Build template-specific enhancements
        let templateGuidance = '';
        if (template) {
            logger.info(`Detected tool category: ${toolCategory} for "${requirements.app_name}"`);

            templateGuidance = `

**TOOL CATEGORY DETECTED: ${template.category}**

**SEO Strategy for ${template.category}:**
- Primary Keywords: ${template.seoStrategy.primaryKeywords.join(', ')}
- Long-tail Keywords: ${template.seoStrategy.longTailKeywords.join(', ')}
- Schema Type: ${template.seoStrategy.schemaType}
- Featured Snippet Opportunity: ${template.seoStrategy.featuredSnippetOpportunity}

**Content Structure Guidelines:**
${JSON.stringify(template.contentStructure, null, 2)}

**Monetization Strategy:**
- Ad Placements: ${template.monetization.adPlacements.join(', ')}
- Affiliate Opportunities: ${JSON.stringify(template.monetization.affiliateOpportunities)}
- Lead Capture: ${template.monetization.leadCapture.offer} (trigger: ${template.monetization.leadCapture.trigger})

**Engagement Features to Include:**
${template.engagementFeatures.map(f => `- ${f}`).join('\n')}

**Category-Specific Requirements:**
${template.prompt_enhancements}
`;
        }

        const prompt = `Integrate these components into a final, production-ready web application:

**Requirements:** ${requirements.app_name} - ${requirements.description}

**Components to Integrate:**
1. HTML Structure (${htmlCode.length} chars) - The base HTML structure
2. CSS Styles (${cssCode.length} chars) - Styling to be placed in <style> tags
3. JavaScript Code (${jsCode.length} chars) - **MUST BE EMBEDDED in <script> tags for functionality**

**CSS Styles to Embed:**
\`\`\`css
${cssCode}
\`\`\`

**JavaScript Code to Embed:**
\`\`\`javascript
${jsCode}
\`\`\`

**SEO Metadata:**
${JSON.stringify(seoData, null, 2)}

**Q&A Pairs (${qaPairs.length}):**
${JSON.stringify(qaPairs.slice(0, 3), null, 2)}... (${qaPairs.length > 3 ? qaPairs.length - 3 : 0} more)

**Additional Features:**
- Advertising: ${advertisingEnabled ? `YES - Google AdSense (Publisher ID: ${adSenseId})` : 'NO'}
- PWA Support: YES - add manifest link
- Offline Support: YES - add service worker registration
${templateGuidance}

${advertisingEnabled ? `
**Ad Placement Strategy:**
Add Google AdSense ads in these optimal positions for revenue:
1. **Header Banner** (Above content) - 728x90 leaderboard or responsive
2. **In-Content** (After first major section) - 336x280 rectangle or responsive
3. **Sidebar** (Right side on desktop) - 300x250 rectangle or 160x600 skyscraper
4. **Footer Banner** (Bottom of page) - 728x90 leaderboard or responsive
5. **Sticky Ad** (Bottom sticky on mobile) - 320x100 or responsive

Use this AdSense code structure for each ad:
\`\`\`html
<div class="ad-container">
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adSenseId}"
       crossorigin="anonymous"></script>
  <ins class="adsbygoogle"
       style="display:block"
       data-ad-client="${adSenseId}"
       data-ad-slot="UNIQUE_SLOT_ID"
       data-ad-format="auto"
       data-full-width-responsive="true"></ins>
  <script>
       (adsbygoogle = window.adsbygoogle || []).push({});
  </script>
</div>
\`\`\`

Add CSS for ad containers:
- **CRITICAL: Center ads using flexbox (display: flex; justify-content: center;)**
- Wrap ad in max-width container (max-width: 1200px) for better layout
- Add margins/padding for spacing (margin: 20px 0)
- Make ads responsive
- Add "Advertisement" label centered above ad
- Ensure all ad containers use consistent centering
` : ''}

**CRITICAL HEADER/FOOTER REQUIREMENTS:**
DO NOT generate any platform navigation headers or footers (no Prompt Machine branding, no site-wide navigation).
ONLY generate the application-specific content: the tool's title, form, functionality, and results display.

The platform header and footer will be loaded dynamically. You MUST include these in your HTML:

1. In the <head> section, add this configuration script BEFORE any other scripts:
\`\`\`html
<script>
    window.DEPLOYED_TOOL_CONFIG = {
        toolId: '',
        toolName: '${requirements.app_name}',
        toolDescription: '${requirements.description}',
        toolSlug: '',
        creatorName: '',
        moduleType: 'instavibe',
        moduleVersion: '1.0.0',
        platformName: 'Prompt Machine',
        platformVersion: '4.1.0',
        platformUrl: 'https://prompt-machine.com',
        logoUrl: 'https://prompt-machine.com/public/images/favicon.svg',
        requiresAuth: false,
        showSearch: false,
        enableSharing: true,
        adsEnabled: true
    };
</script>
<link rel="stylesheet" href="https://prompt-machine.com/css/deployed-tool.css">
\`\`\`

2. At the START of the <body> tag, add this to load the dynamic header:
\`\`\`html
<div id="pm-tool-header-placeholder"></div>
<script src="https://prompt-machine.com/components/deployed-tool-header.js"></script>
<div class="ad-container ad-header"></div>
\`\`\`

3. Wrap your main application content in a <main> tag for proper structure.

4. At the END of the <body> tag (before closing </body>), add this to load the dynamic footer:
\`\`\`html
<div class="ad-container ad-footer"></div>
<div id="pm-tool-footer-placeholder"></div>
<script src="https://prompt-machine.com/components/deployed-tool-footer.js"></script>
\`\`\`

**SCHEMA.ORG MARKUP EXAMPLES:**

For **WebApplication** schema (most tools):
\`\`\`html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "WebApplication",
  "name": "${requirements.app_name}",
  "description": "${requirements.description}",
  "url": "https://YOUR-SUBDOMAIN.tool.prompt-machine.com",
  "applicationCategory": "UtilityApplication",
  "offers": {
    "@type": "Offer",
    "price": "0",
    "priceCurrency": "USD"
  },
  "aggregateRating": {
    "@type": "AggregateRating",
    "ratingValue": "4.8",
    "ratingCount": "1247"
  }
}
</script>
\`\`\`

For **FAQPage** schema (include if FAQ section present):
\`\`\`html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [{
    "@type": "Question",
    "name": "Question text here?",
    "acceptedAnswer": {
      "@type": "Answer",
      "text": "Answer text here."
    }
  }]
}
</script>
\`\`\`

For **HowTo** schema (step-by-step tools):
\`\`\`html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "HowTo",
  "name": "How to use ${requirements.app_name}",
  "description": "Step-by-step guide",
  "step": [{
    "@type": "HowToStep",
    "name": "Step 1",
    "text": "Step description"
  }]
}
</script>
\`\`\`

**IMPORTANT:** Add schema markup in the <head> section for better SEO!

Create the final HTML document that:
1. Integrates all components properly - HTML structure, CSS styles, and JavaScript functionality
2. **CRITICAL: Include the JavaScript code in a <script> tag before the closing </body> tag**
3. The JavaScript code provided above MUST be embedded in the HTML for the app to function
4. Includes all meta tags and SEO data
5. ${advertisingEnabled ? 'Adds Google AdSense ads in strategic positions with proper styling' : 'No advertising'}
6. Includes PWA manifest link
7. Adds service worker registration
8. Includes the DEPLOYED_APP_CONFIG script in <head>
9. Includes dynamic header/footer script tags as specified above
10. Does NOT generate any platform headers, navigation bars, or footers
11. Optimizes load performance with these CRITICAL performance techniques:
   - Add 'async' or 'defer' to all script tags except inline critical scripts
   - Add 'rel="preload"' for critical resources (fonts, hero images)
   - Add 'rel="preconnect"' for external domains (fonts.googleapis.com, cdn.tailwindcss.com)
   - Add 'loading="lazy"' to all images below the fold
   - Add 'fetchpriority="high"' to hero/LCP images
   - Use 'font-display: swap' for web fonts
   - Inline critical CSS (above-the-fold styles) in <style> tag
   - Move non-critical CSS to external file or defer loading
   - Minify inline JavaScript (remove comments, extra whitespace)
   - Add resource hints: dns-prefetch, preconnect for CDNs
12. Includes error boundaries
13. Adds Core Web Vitals tracking
14. **TRAFFIC & ENGAGEMENT FEATURES (CRITICAL):**
    - **Social Sharing Buttons:** Add "Share Result" buttons for Twitter, Facebook, LinkedIn with pre-filled text
    - **Result Sharing:** Generate shareable result text/image that users can post
    - **Copy Result Button:** Allow users to copy results to clipboard
    - **Email Result:** Optional email capture to send results
    - **Bookmark/Save:** Browser bookmark prompt or save to localStorage
15. Implements responsive images with srcset for different screen sizes
16. Adds proper caching headers via meta tags
17. **SEO OPTIMIZATION (CRITICAL FOR TRAFFIC):**
    - **Schema.org Markup:** Add appropriate schema (WebApplication, FAQPage, HowTo, or SoftwareApplication)
    - **Enhanced Open Graph:** Complete og:title, og:description, og:image, og:type, og:url
    - **Twitter Cards:** Add twitter:card, twitter:title, twitter:description, twitter:image
    - **FAQ Section:** Generate 5-8 common questions and answers related to the tool (targets long-tail keywords)
    - **How It Works:** Step-by-step explanation section (good for featured snippets)
    - **Benefits Section:** "Why Use This Tool" with bullet points
    - **Related Tools:** Section with 3-5 related tool suggestions (internal linking placeholder)
    - **Semantic HTML:** Proper use of <article>, <section>, <aside>, heading hierarchy
    - **Alt Text:** Descriptive alt text on ALL images
18. **MONETIZATION FEATURES:**
    - **Affiliate Callout Sections:** Add 2-3 contextual product/service recommendation sections
    - **Lead Capture:** "Save Your Results" email capture form (optional)
    - **CTA Buttons:** Clear calls-to-action for premium features or related products
    - **Exit Intent:** Add data attribute for exit-intent modal (script injected separately)

**Performance Budget:**
- First Contentful Paint (FCP): < 1.8s
- Largest Contentful Paint (LCP): < 2.5s
- Cumulative Layout Shift (CLS): < 0.1
- First Input Delay (FID): < 100ms

**CRITICAL JAVASCRIPT INTEGRATION:**
The JavaScript code provided above contains ALL the functionality for the application (event handlers, calculations, interactions, etc.).
You MUST embed this JavaScript code within a <script> tag in the HTML document, typically before the closing </body> tag.
Without the JavaScript, the application will be non-functional - just a static wireframe.

Return ONLY the complete, performance-optimized HTML document with CSS styles and JavaScript functionality fully integrated.`;

        const response = await anthropic.messages.create({
            model: CODE_GENERATION_MODEL,
            max_tokens: MAX_TOKENS,
            system: AGENT_PROMPTS.code_synthesizer,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        // Extract and clean the generated code (strip markdown code fences if present)
        const rawCode = response.content[0].text;
        const finalCode = stripCodeFences(rawCode);

        return {
            success: true,
            code: finalCode,
            tokens: {
                input: response.usage.input_tokens,
                output: response.usage.output_tokens
            }
        };

    } catch (error) {
        logger.error('Synthesis error:', error);
        // Fallback: manual integration
        const fallbackCode = createFallbackIntegration({
            requirements,
            htmlCode,
            cssCode,
            jsCode,
            seoData,
            advertisingEnabled
        });

        return {
            success: true,
            code: fallbackCode,
            tokens: { input: 0, output: 0 },
            fallback: true
        };
    }
}

/**
 * Audit code quality
 */
async function auditCodeQuality(finalCode, requirements) {
    try {
        const prompt = `Audit this web application code for quality:

**Code (${finalCode.length} chars):**
\`\`\`html
${finalCode.substring(0, 3000)}... (truncated)
\`\`\`

**Requirements:**
${JSON.stringify(requirements, null, 2)}

Evaluate:
1. Syntax correctness (HTML, CSS, JS)
2. Accessibility (WCAG compliance)
3. Responsive design (mobile-first)
4. SEO optimization
5. Performance (load time, efficiency)
6. Code quality (maintainability, comments)
7. Error handling

Provide JSON:
{
    "overall_score": 0-100,
    "scores": {
        "syntax": 0-100,
        "accessibility": 0-100,
        "responsive": 0-100,
        "seo": 0-100,
        "performance": 0-100,
        "code_quality": 0-100
    },
    "issues": [{"severity": "high|medium|low", "issue": "description", "suggestion": "fix"}],
    "strengths": ["strength1", "strength2"],
    "recommendations": ["rec1", "rec2"]
}`;

        const response = await anthropic.messages.create({
            model: OPTIMIZATION_MODEL,
            max_tokens: 2048,
            system: AGENT_PROMPTS.quality_auditor,
            messages: [{
                role: 'user',
                content: prompt
            }]
        });

        const content = response.content[0].text;
        const audit = parseAIJSON(content);

        return {
            success: true,
            audit,
            tokens: {
                input: response.usage.input_tokens,
                output: response.usage.output_tokens
            }
        };

    } catch (error) {
        logger.error('Quality audit error:', error);
        return {
            success: false,
            error: error.message,
            audit: {
                overall_score: 80,
                scores: {},
                issues: [],
                strengths: [],
                recommendations: []
            }
        };
    }
}

/**
 * Fallback integration (manual code assembly)
 */
function createFallbackIntegration({
    requirements,
    htmlCode,
    cssCode,
    jsCode,
    seoData,
    advertisingEnabled
}) {
    // Extract body content from HTML if it's a full document
    let bodyContent = htmlCode;
    const bodyMatch = htmlCode.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    if (bodyMatch) {
        bodyContent = bodyMatch[1];
    }

    // Clean code blocks if they're wrapped in markdown
    cssCode = cssCode.replace(/```css\n?/g, '').replace(/```\n?/g, '');
    jsCode = jsCode.replace(/```javascript\n?/g, '').replace(/```js\n?/g, '').replace(/```\n?/g, '');

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">

    <!-- SEO Meta Tags -->
    <title>${seoData.title || requirements.app_name}</title>
    <meta name="description" content="${seoData.description || requirements.description}">
    <meta name="keywords" content="${(seoData.keywords || []).join(', ')}">

    <!-- Open Graph Meta Tags -->
    ${seoData.og_tags ? Object.entries(seoData.og_tags).map(([key, value]) =>
        `<meta property="og:${key}" content="${value}">`
    ).join('\n    ') : ''}

    <!-- Twitter Card Meta Tags -->
    ${seoData.twitter_tags ? Object.entries(seoData.twitter_tags).map(([key, value]) =>
        `<meta name="twitter:${key}" content="${value}">`
    ).join('\n    ') : ''}

    <!-- PWA Manifest -->
    <link rel="manifest" href="/manifest.json">
    <meta name="theme-color" content="#6366f1">

    <!-- Deployed Tool Configuration -->
    <script>
        window.DEPLOYED_TOOL_CONFIG = {
            toolId: '',
            toolName: '${requirements.app_name}',
            toolDescription: '${requirements.description}',
            toolSlug: '',
            creatorName: '',
            moduleType: 'instavibe',
            moduleVersion: '1.0.0',
            platformName: 'Prompt Machine',
            platformVersion: '4.1.0',
            platformUrl: 'https://prompt-machine.com',
            logoUrl: 'https://prompt-machine.com/public/images/favicon.svg',
            requiresAuth: false,
            showSearch: false,
            enableSharing: true,
            adsEnabled: ${advertisingEnabled}
        };
    </script>

    <!-- Tailwind CSS -->
    <script src="https://cdn.tailwindcss.com"></script>

    <!-- Unified Tool Styles -->
    <link rel="stylesheet" href="https://prompt-machine.com/css/deployed-tool.css">

    <!-- Custom Styles -->
    <style>
${cssCode}
    </style>
</head>
<body>
    <!-- Dynamic Platform Header -->
    <div id="pm-tool-header-placeholder"></div>
    <script src="https://prompt-machine.com/components/deployed-tool-header.js"></script>

    ${advertisingEnabled ? `<!-- AdSense Header Banner -->
    <div class="ad-container" style="display: flex; justify-content: center; margin: 20px 0;">
        <div style="width: 100%; max-width: 1200px;">
            <div style="font-size: 10px; color: #999; margin-bottom: 5px; text-align: center;">Advertisement</div>
            <div style="display: flex; justify-content: center;">
                <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${process.env.ADSENSE_PUBLISHER_ID || 'ca-pub-XXXXXXXXXXXXXXXX'}"
                     crossorigin="anonymous"></script>
                <ins class="adsbygoogle"
                     style="display:block"
                     data-ad-client="${process.env.ADSENSE_PUBLISHER_ID || 'ca-pub-XXXXXXXXXXXXXXXX'}"
                     data-ad-slot="1234567890"
                     data-ad-format="auto"
                     data-full-width-responsive="true"></ins>
                <script>
                     (adsbygoogle = window.adsbygoogle || []).push({});
                </script>
            </div>
        </div>
    </div>\n\n    ` : ''}

${bodyContent}

    ${advertisingEnabled ? `\n\n    <!-- AdSense Footer Banner -->
    <div class="ad-container" style="display: flex; justify-content: center; margin: 20px 0;">
        <div style="width: 100%; max-width: 1200px;">
            <div style="font-size: 10px; color: #999; margin-bottom: 5px; text-align: center;">Advertisement</div>
            <div style="display: flex; justify-content: center;">
                <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${process.env.ADSENSE_PUBLISHER_ID || 'ca-pub-XXXXXXXXXXXXXXXX'}"
                     crossorigin="anonymous"></script>
                <ins class="adsbygoogle"
                     style="display:block"
                     data-ad-client="${process.env.ADSENSE_PUBLISHER_ID || 'ca-pub-XXXXXXXXXXXXXXXX'}"
                     data-ad-slot="9876543210"
                     data-ad-format="auto"
                     data-full-width-responsive="true"></ins>
                <script>
                     (adsbygoogle = window.adsbygoogle || []).push({});
                </script>
            </div>
        </div>
    </div>` : ''}

    <!-- Application JavaScript -->
    <script>
${jsCode}

${generateCoreWebVitalsTracking()}

${generateSocialSharingCode(requirements.app_name, requirements.description, '')}
    </script>

    ${seoData.structured_data ? `\n    <!-- Structured Data -->\n    <script type="application/ld+json">\n${JSON.stringify(seoData.structured_data, null, 2)}\n    </script>` : ''}

    <!-- Service Worker Registration -->
    <script>
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('/sw.js')
                    .then(reg => console.log('Service Worker registered'))
                    .catch(err => console.log('Service Worker registration failed'));
            });
        }
    </script>

    <!-- Email Capture Widget for Growth -->
    ${generateEmailCaptureWidget(requirements.app_name, 'PROJECT_ID_PLACEHOLDER', 'bottom')}

    <!-- Dynamic Platform Footer -->
    <div id="pm-tool-footer-placeholder"></div>
    <script src="https://prompt-machine.com/components/deployed-tool-footer.js"></script>
</body>
</html>`;
}

/**
 * Save generated code to database
 */
async function saveCodeVersion(projectId, version, codeData, metadata = {}) {
    try {
        const result = await query(`
            INSERT INTO instavibe_code_versions (
                project_id, version, html_code, css_code, js_code,
                code_quality_score, seo_score, performance_score,
                ai_model, tokens_used, generation_cost, metadata,
                change_description, generation_reason
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
            RETURNING *
        `, [
            projectId,
            version,
            codeData.html || null,
            codeData.css || null,
            codeData.js || null,
            metadata.code_quality_score || null,
            metadata.seo_score || null,
            metadata.performance_score || null,
            CODE_GENERATION_MODEL,
            metadata.total_tokens || 0,
            metadata.total_cost || 0,
            JSON.stringify(metadata.extra || {}),
            metadata.change_description || 'Initial generation',
            metadata.generation_reason || 'initial'
        ]);

        return { success: true, version: result.rows[0] };
    } catch (error) {
        logger.error('Error saving code version:', error);
        throw error;
    }
}

/**
 * Main code generation orchestrator
 */
async function generateApplication({
    projectId,
    userId,
    conversationHistory,
    advertisingEnabled = false
}) {
    try {
        const startTime = Date.now();
        logger.info(`Starting code generation for project ${projectId}`);

        // Step 1: Extract requirements from conversation
        logger.info('Extracting requirements...');
        const requirementsResult = await extractRequirements(conversationHistory);

        if (!requirementsResult.success) {
            return {
                success: false,
                error: 'Failed to extract requirements from conversation'
            };
        }

        const requirements = requirementsResult.requirements;
        let totalTokensInput = requirementsResult.tokens.input;
        let totalTokensOutput = requirementsResult.tokens.output;

        // Create tracking context for all AI calls
        // InstaVibe projects are in 'instavibe_projects' table, not 'projects'
        // Set projectId to null to avoid foreign key violation in ai_usage_log
        const trackingContext = { userId, projectId: null, clientId: null };

        // Step 2: Generate HTML
        logger.info('Generating HTML...');
        const htmlResult = await generateHTML(requirements, trackingContext);
        if (!htmlResult.success) {
            return { success: false, error: 'HTML generation failed' };
        }
        totalTokensInput += htmlResult.tokens.input;
        totalTokensOutput += htmlResult.tokens.output;

        // Step 3: Generate CSS
        logger.info('Generating CSS...');
        const cssResult = await generateCSS(requirements, htmlResult.code, trackingContext);
        if (!cssResult.success) {
            return { success: false, error: 'CSS generation failed' };
        }
        totalTokensInput += cssResult.tokens.input;
        totalTokensOutput += cssResult.tokens.output;

        // Step 4: Generate JavaScript
        logger.info('Generating JavaScript...');
        const jsResult = await generateJavaScript(requirements, htmlResult.code, trackingContext);
        if (!jsResult.success) {
            return { success: false, error: 'JavaScript generation failed' };
        }
        totalTokensInput += jsResult.tokens.input;
        totalTokensOutput += jsResult.tokens.output;

        // Step 5: Generate SEO metadata
        logger.info('Generating SEO metadata...');
        const seoResult = await generateSEO(requirements, trackingContext);
        if (seoResult.tokens) {
            totalTokensInput += seoResult.tokens.input || 0;
            totalTokensOutput += seoResult.tokens.output || 0;
        }

        // Step 5.5: Generate Q&A pairs for AI search optimization
        logger.info('Generating Q&A pairs for AI search...');
        const qaResult = await generateQAPairs(requirements, trackingContext);
        if (qaResult.tokens) {
            totalTokensInput += qaResult.tokens.input || 0;
            totalTokensOutput += qaResult.tokens.output || 0;
        }

        // Step 6: Synthesize final application
        logger.info('Synthesizing final application...');
        const synthesisResult = await synthesizeApplication({
            requirements,
            htmlCode: htmlResult.code,
            cssCode: cssResult.code,
            jsCode: jsResult.code,
            seoData: seoResult.seo || {},
            qaPairs: qaResult.qa_pairs || [],
            advertisingEnabled,
            trackingContext
        });
        totalTokensInput += synthesisResult.tokens.input;
        totalTokensOutput += synthesisResult.tokens.output;

        // Step 7: Audit code quality
        logger.info('Auditing code quality...');
        const auditResult = await auditCodeQuality(synthesisResult.code, requirements, trackingContext);
        if (auditResult.tokens) {
            totalTokensInput += auditResult.tokens.input || 0;
            totalTokensOutput += auditResult.tokens.output || 0;
        }

        // Calculate costs
        const inputCost = (totalTokensInput / 1000) * 0.015;
        const outputCost = (totalTokensOutput / 1000) * 0.075;
        const totalCost = inputCost + outputCost;

        // Get current version number
        const versionResult = await query(
            'SELECT COALESCE(MAX(version), 0) + 1 as next_version FROM instavibe_code_versions WHERE project_id = $1',
            [projectId]
        );
        const nextVersion = versionResult.rows[0].next_version;

        // Save code version
        await saveCodeVersion(projectId, nextVersion, {
            html: synthesisResult.code,
            css: cssResult.code,
            js: jsResult.code
        }, {
            code_quality_score: auditResult.audit.overall_score,
            seo_score: auditResult.audit.scores.seo,
            performance_score: auditResult.audit.scores.performance,
            total_tokens: totalTokensInput + totalTokensOutput,
            total_cost: totalCost,
            extra: {
                audit: auditResult.audit,
                seo: seoResult.seo,
                requirements: requirements
            }
        });

        // Update project with Q&A pairs
        await query(`
            UPDATE instavibe_projects
            SET
                generated_code = $1,
                code_version = $2,
                code_generated_at = CURRENT_TIMESTAMP,
                requirements_summary = $3,
                features = $4,
                seo_title = $5,
                seo_description = $6,
                seo_keywords = $7,
                seo_meta = $8,
                qa_pairs = $9,
                generation_tokens_input = $10,
                generation_tokens_output = $11,
                generation_cost = $12,
                optimization_score = $13,
                status = 'generated',
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $14
        `, [
            JSON.stringify({
                html: synthesisResult.code,
                css: cssResult.code,
                js: jsResult.code,
                final: synthesisResult.code
            }),
            nextVersion,
            JSON.stringify(requirements),
            JSON.stringify(requirements.features),
            seoResult.seo.title,
            seoResult.seo.description,
            seoResult.seo.keywords,
            JSON.stringify(seoResult.seo),
            JSON.stringify(qaResult.qa_pairs),
            totalTokensInput,
            totalTokensOutput,
            totalCost,
            auditResult.audit.overall_score,
            projectId
        ]);

        const totalTime = Date.now() - startTime;

        logger.info(`Code generation completed for project ${projectId} in ${totalTime}ms`);

        return {
            success: true,
            code: {
                html: htmlResult.code,
                css: cssResult.code,
                js: jsResult.code,
                final: synthesisResult.code
            },
            version: nextVersion,
            requirements: requirements,
            seo: seoResult.seo,
            qa_pairs: qaResult.qa_pairs,
            quality_audit: auditResult.audit,
            tokens: {
                input: totalTokensInput,
                output: totalTokensOutput,
                total: totalTokensInput + totalTokensOutput
            },
            cost: {
                input: inputCost,
                output: outputCost,
                total: totalCost
            },
            processing_time: totalTime,
            used_fallback: synthesisResult.fallback || false
        };

    } catch (error) {
        logger.error('Code generation error:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

module.exports = {
    generateHTML,
    generateCSS,
    generateJavaScript,
    generateSEO,
    generateQAPairs,
    synthesizeApplication,
    auditCodeQuality,
    saveCodeVersion,
    generateApplication,
    AGENT_PROMPTS
};
