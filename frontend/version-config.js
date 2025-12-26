// Prompt Machine Version Configuration
// Centralized version management for platform and modules
// Update versions here instead of hardcoding in multiple files

/**
 * Version Configuration Object
 *
 * Structure:
 * - platform: Prompt Machine platform version
 * - modules: Individual module versions with metadata
 *
 * Version Format: "MAJOR.MINOR.PATCH-STAGE"
 * Stages: alpha, beta, rc (release candidate), stable
 */
const VERSION_CONFIG = {
    // Platform version (Prompt Machine itself)
    platform: {
        version: '4.1.0',
        name: 'Prompt Machine',
        releaseDate: '2025-12-26',
        stage: 'stable',
        codename: 'Capability Core'
    },

    // Module versions
    modules: {
        'instavibe': {
            version: '1.0.0-rc',
            name: 'InstaVibe',
            fullName: 'InstaVibe AI Web App Builder',
            description: 'Build functional web applications instantly with AI',
            releaseDate: '2024-11-11',
            stage: 'rc',
            icon: 'fa-rocket',
            color: 'purple'
        },

        'pe2': {
            version: '1.0.0-beta',
            name: 'Prompt Engineer v2',
            fullName: 'Prompt Engineer v2 (PE2)',
            description: 'Universal AI tool generator with advanced templates',
            releaseDate: '2024-10-15',
            stage: 'beta',
            icon: 'fa-wand-magic-sparkles',
            color: 'blue'
        },

        'pe25': {
            version: '2.5.1',
            name: 'PE2.5',
            fullName: 'Prompt Engineer 2.5',
            description: 'Unified AI Tool Builder with capability system, multi-layered prompts, field monetization, and assessment scoring',
            releaseDate: '2025-12-26',
            stage: 'stable',
            icon: 'fa-wand-magic-sparkles',
            color: 'purple'
        },

        'capabilities': {
            version: '1.0.0',
            name: 'Capability System',
            fullName: 'Tool Capability System',
            description: 'Server-side capability management for tools with auto-approval, risk assessment, and usage tracking',
            releaseDate: '2025-12-26',
            stage: 'stable',
            icon: 'fa-shield-halved',
            color: 'green'
        }
    },

    // Changelog
    changelog: {
        '4.1.0': {
            date: '2025-12-26',
            codename: 'Capability Core',
            highlights: [
                'New Tool Capability System with 190 capabilities across 17 categories',
                'Auto-approval engine for low-risk capabilities',
                'Risk-based approval workflow for medium/high-risk capabilities',
                'Domain verification for SMTP capabilities',
                'Tool-scoped database tables and document storage',
                'Dynamic API endpoint creation for tools',
                'Usage tracking and rate limiting per capability',
                'PE 2.5 integration with capability request protocol'
            ],
            categories: {
                storage: 'File and document storage for tools',
                dns: 'DNS lookups (MX, A, TXT, CNAME, etc.)',
                smtp: 'SMTP testing and email validation',
                ai: 'AI text generation (Claude, OpenAI)',
                process: 'PDF generation, image processing',
                comm: 'Webhooks, email sending, Slack/Discord',
                schedule: 'Cron jobs and scheduled tasks',
                user: 'User preferences and profile access',
                validate: 'Email, URL, phone, credit card validation',
                security: 'Hashing, encryption, JWT, tokens',
                reputation: 'Email reputation and spam checking',
                payment: 'Stripe, PayPal, Square integrations',
                integrate: 'External API integrations',
                realtime: 'WebSocket and SSE connections',
                tool: 'Tool metadata and configuration',
                db: 'Custom database table operations',
                api: 'Dynamic API endpoint creation'
            }
        },
        '4.0.1': {
            date: '2025-12-25',
            highlights: [
                'Security vulnerability fixes (axios, nodemailer, glob)',
                'CSRF token handling improvements',
                'Rate limit increases for legitimate users'
            ]
        },
        '4.0.0': {
            date: '2024-11-11',
            codename: 'Vibe Coder',
            highlights: [
                'Initial v4 release with RBAC system',
                'InstaVibe AI Web App Builder',
                'Prompt Engineer v2 module',
                'Multi-tenant SAAS architecture'
            ]
        }
    }
};

/**
 * Get platform version
 * @returns {string} Platform version (e.g., "4.0.0-rc")
 */
function getPlatformVersion() {
    return VERSION_CONFIG.platform.version;
}

/**
 * Get platform full info
 * @returns {Object} Platform info object
 */
function getPlatformInfo() {
    return { ...VERSION_CONFIG.platform };
}

/**
 * Get module version
 * @param {string} moduleKey - Module identifier (e.g., 'instavibe', 'pe2')
 * @returns {string|null} Module version or null if not found
 */
function getModuleVersion(moduleKey) {
    return VERSION_CONFIG.modules[moduleKey]?.version || null;
}

/**
 * Get module full info
 * @param {string} moduleKey - Module identifier
 * @returns {Object|null} Module info object or null if not found
 */
function getModuleInfo(moduleKey) {
    const module = VERSION_CONFIG.modules[moduleKey];
    return module ? { ...module } : null;
}

/**
 * Get formatted version display string
 * @param {string} moduleKey - Module identifier
 * @returns {string} Formatted version (e.g., "InstaVibe v1.0.0-rc")
 */
function getVersionDisplay(moduleKey) {
    const module = VERSION_CONFIG.modules[moduleKey];
    if (!module) return '';
    return `${module.name} v${module.version}`;
}

/**
 * Get version badge HTML
 * @param {string} moduleKey - Module identifier
 * @param {string} size - Badge size ('xs', 'sm', 'md', 'lg')
 * @returns {string} HTML for version badge
 */
function getVersionBadge(moduleKey, size = 'sm') {
    const module = VERSION_CONFIG.modules[moduleKey];
    if (!module) return '';

    const sizeClasses = {
        'xs': 'px-2 py-0.5 text-xs',
        'sm': 'px-3 py-1 text-xs',
        'md': 'px-4 py-1 text-sm',
        'lg': 'px-4 py-2 text-base'
    };

    const stageColors = {
        'alpha': 'bg-red-100 text-red-800',
        'beta': 'bg-yellow-100 text-yellow-800',
        'rc': 'bg-blue-100 text-blue-800',
        'stable': 'bg-green-100 text-green-800'
    };

    const color = stageColors[module.stage] || stageColors.rc;
    const sizeClass = sizeClasses[size] || sizeClasses.sm;

    return `<span class="${color} ${sizeClass} rounded-full font-semibold">
        <i class="fas ${module.icon} mr-1"></i>v${module.version}
    </span>`;
}

/**
 * Get all module versions
 * @returns {Object} All module info
 */
function getAllModules() {
    return { ...VERSION_CONFIG.modules };
}

/**
 * Check if version is compatible (for feature flags)
 * @param {string} moduleKey - Module identifier
 * @param {string} requiredVersion - Required version string
 * @returns {boolean} True if current version meets requirement
 */
function isVersionCompatible(moduleKey, requiredVersion) {
    const current = getModuleVersion(moduleKey);
    if (!current) return false;

    // Simple string comparison for now
    // Can be enhanced with semver comparison if needed
    return current >= requiredVersion;
}

// Export for module environments
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        VERSION_CONFIG,
        getPlatformVersion,
        getPlatformInfo,
        getModuleVersion,
        getModuleInfo,
        getVersionDisplay,
        getVersionBadge,
        getAllModules,
        isVersionCompatible
    };
}

// Log version info on load (helpful for debugging)
console.log(`[Version] Prompt Machine ${getPlatformVersion()} - ${VERSION_CONFIG.platform.codename}`);
console.log('[Version] Loaded modules:', Object.keys(VERSION_CONFIG.modules).map(k => `${VERSION_CONFIG.modules[k].name} v${VERSION_CONFIG.modules[k].version}`).join(', '));
