/**
 * Standardized Deployment Injector Service
 * Handles consistent injection of headers, footers, ads, tier info, and feature gating
 * across ALL modules (InstaVibe, PE2, Gallery, Marketplace, etc.)
 *
 * @version 1.0.0
 * @date 2025-11-11
 */

const { getHeaderHTML, getFooterHTML } = require('../templates/header-footer-templates');
const tierService = require('./tierService');
const { logger } = require('../utils/logger');

class DeploymentInjector {

    /**
     * Standard injection configuration
     */
    static get DEFAULTS() {
        return {
            injectHeader: true,
            injectFooter: true,
            injectAds: false,
            injectTierInfo: true,
            injectFeatureGate: true,
            injectCookieConsent: false,
            showBreadcrumbs: true,
            showAnalytics: false
        };
    }

    /**
     * Inject all standard components into HTML
     * @param {Object} config - Injection configuration
     * @returns {Promise<string>} Modified HTML
     */
    static async injectAll(config) {
        try {
            const {
                html,
                appName,
                moduleName,
                moduleSlug,
                subdomain,
                userId,
                toolId = null,
                advertisingConfig = null,
                toolConfig = null,  // Unified tool configuration for header/footer
                customLinks = [],
                additionalFooterLinks = [],
                analytics = {},
                options = {}
            } = config;

            // Merge options with defaults
            const settings = { ...DeploymentInjector.DEFAULTS, ...options };

            // Get user's tier information (needed for header badge and feature gating)
            let tierInfo = null;
            if (settings.injectTierInfo && userId) {
                tierInfo = await tierService.getUserTierInfo(userId, moduleSlug);
                logger.info(`Tier info loaded for ${moduleName} deployment`, {
                    tier: tierInfo.tier,
                    package: tierInfo.package?.package_name
                });
            }

            let modifiedHTML = html;

            // 1. Inject Header
            if (settings.injectHeader) {
                modifiedHTML = await DeploymentInjector.injectHeader(modifiedHTML, {
                    appName,
                    moduleName,
                    moduleSlug,
                    subdomain,
                    showBreadcrumbs: settings.showBreadcrumbs,
                    customLinks,
                    tierInfo
                });
            }

            // 2. Inject Footer
            if (settings.injectFooter) {
                modifiedHTML = await DeploymentInjector.injectFooter(modifiedHTML, {
                    appName,
                    moduleName,
                    subdomain,
                    showAnalytics: settings.showAnalytics,
                    analytics,
                    additionalLinks: additionalFooterLinks,
                    tierInfo
                });
            }

            // 3. Inject Scripts (Ads, Tier Info, Feature Gating, Cookie Consent, Freemium SDK)
            modifiedHTML = await DeploymentInjector.injectScripts(modifiedHTML, {
                advertisingConfig,
                tierInfo,
                toolId,
                toolConfig,  // Pass unified tool config
                injectAds: settings.injectAds,
                injectTierInfo: settings.injectTierInfo,
                injectFeatureGate: settings.injectFeatureGate,
                injectCookieConsent: settings.injectCookieConsent
            });

            // 4. Inject Demo Ad CSS if needed
            if (settings.injectAds && advertisingConfig?.enabled && advertisingConfig?.provider === 'demo') {
                modifiedHTML = await DeploymentInjector.injectDemoAdCSS(modifiedHTML);
            }

            logger.info(`Deployment injection complete for ${appName}`, {
                module: moduleName,
                subdomain,
                header: settings.injectHeader,
                footer: settings.injectFooter,
                ads: settings.injectAds,
                tierInfo: settings.injectTierInfo
            });

            return modifiedHTML;

        } catch (error) {
            logger.error('Deployment injection error:', error);
            throw error;
        }
    }

    /**
     * Inject header into HTML
     */
    static async injectHeader(html, config) {
        const { appName, moduleName, moduleSlug, subdomain, showBreadcrumbs, customLinks, tierInfo } = config;

        const headerHTML = getHeaderHTML({
            appName,
            moduleName,
            moduleSlug,
            subdomain,
            showBreadcrumbs,
            customLinks,
            tierInfo
        });

        // Inject after <body> tag
        return html.replace(/<body([^>]*)>/, `<body$1>${headerHTML}`);
    }

    /**
     * Inject footer into HTML
     */
    static async injectFooter(html, config) {
        const { appName, moduleName, subdomain, showAnalytics, analytics, additionalLinks, tierInfo } = config;

        const footerHTML = getFooterHTML({
            appName,
            moduleName,
            subdomain,
            showAnalytics,
            analytics,
            additionalLinks,
            tierInfo
        });

        // Inject before </body> tag
        return html.replace('</body>', footerHTML + '\n</body>');
    }

    /**
     * Inject scripts (ads, tier info, feature gating, cookie consent, freemium SDK)
     */
    static async injectScripts(html, config) {
        const {
            advertisingConfig,
            tierInfo,
            injectAds,
            injectTierInfo,
            injectFeatureGate,
            injectCookieConsent,
            toolId = null,
            toolConfig = null  // New: unified tool config
        } = config;

        let scriptsHTML = '\n';

        // Unified Tool Configuration (for header/footer components)
        if (toolConfig) {
            scriptsHTML += `    <!-- Unified Tool Configuration -->\n`;
            scriptsHTML += `    <script>\n`;
            scriptsHTML += `        window.DEPLOYED_TOOL_CONFIG = ${JSON.stringify(toolConfig, null, 2)};\n`;
            scriptsHTML += `    </script>\n`;
            scriptsHTML += `    <link rel="stylesheet" href="https://prompt-machine.com/css/deployed-tool.css">\n\n`;
        }

        // Freemium SDK (always inject for deployed tools)
        if (toolId) {
            scriptsHTML += `    <!-- Freemium SDK -->\n`;
            scriptsHTML += `    <script src="https://api.prompt-machine.com/sdk/freemium-sdk.js"></script>\n`;
            scriptsHTML += `    <script>\n`;
            scriptsHTML += `        // Initialize Freemium SDK\n`;
            scriptsHTML += `        window.freemium = new PromptMachineFreemium({\n`;
            scriptsHTML += `            toolId: '${toolId}',\n`;
            scriptsHTML += `            apiUrl: 'https://api.prompt-machine.com',\n`;
            scriptsHTML += `            debug: false\n`;
            scriptsHTML += `        });\n`;
            scriptsHTML += `    </script>\n\n`;
        }

        // Cookie Consent (if ads enabled or explicitly requested)
        if ((injectAds && advertisingConfig?.enabled) || injectCookieConsent) {
            scriptsHTML += `    <!-- Cookie Consent -->\n`;
            scriptsHTML += `    <script src="https://prompt-machine.com/components/cookie-consent.js"></script>\n\n`;
        }

        // Ad Configuration
        if (injectAds && advertisingConfig?.enabled) {
            const adConfig = {
                enabled: true,
                provider: advertisingConfig.provider || 'demo',
                publisher_id: advertisingConfig.publisher_id || null,
                placements: advertisingConfig.placements || {}
            };

            scriptsHTML += `    <!-- Ad Configuration -->\n`;
            scriptsHTML += `    <script>\n`;
            scriptsHTML += `        window.AD_CONFIG = ${JSON.stringify(adConfig, null, 2)};\n`;
            scriptsHTML += `    </script>\n\n`;

            // Ad Injection Script
            scriptsHTML += `    <!-- Ad Injection Script -->\n`;
            scriptsHTML += `    <script src="https://prompt-machine.com/components/ad-injection.js"></script>\n\n`;
        }

        // Tier Information (for feature gating)
        if (injectTierInfo && tierInfo) {
            scriptsHTML += `    <!-- Tier Information for Feature Gating -->\n`;
            scriptsHTML += `    <script>\n`;
            scriptsHTML += `        window.TIER_INFO = ${JSON.stringify(tierInfo, null, 2)};\n`;
            scriptsHTML += `    </script>\n\n`;
        }

        // Feature Gating System
        if (injectFeatureGate) {
            scriptsHTML += `    <!-- Feature Gating System -->\n`;
            scriptsHTML += `    <script src="https://prompt-machine.com/js/feature-gate.js"></script>\n`;
        }

        // Inject before </head>
        if (scriptsHTML.trim()) {
            return html.replace('</head>', scriptsHTML + '</head>');
        }

        return html;
    }

    /**
     * Inject demo ad CSS
     */
    static async injectDemoAdCSS(html) {
        const demoCss = `
    <style>
        .ad-placeholder {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 50%, #f093fb 100%);
            padding: 20px;
            text-align: center;
            border-radius: 8px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        }
        .ad-placeholder-text {
            color: white;
            font-weight: bold;
            font-size: 16px;
        }
        .ad-placeholder-size {
            color: rgba(255,255,255,0.8);
            font-size: 12px;
            margin-top: 4px;
        }
        .ad-container {
            margin: 20px auto;
            text-align: center;
            max-width: 728px;
            display: flex;
            justify-content: center;
            align-items: center;
        }
    </style>
`;
        return html.replace('</head>', demoCss + '\n</head>');
    }

    /**
     * Get module-specific default configuration
     * @param {string} moduleSlug - Module slug (instavibe, pe2, gallery, etc.)
     * @returns {Object} Module-specific defaults
     */
    static getModuleDefaults(moduleSlug) {
        const moduleDefaults = {
            'instavibe': {
                injectHeader: true,
                injectFooter: true,
                injectAds: true,
                injectTierInfo: true,
                injectFeatureGate: true,
                injectCookieConsent: true,
                showBreadcrumbs: true,
                showAnalytics: false
            },
            'pe2': {
                injectHeader: true,
                injectFooter: true,
                injectAds: true,
                injectTierInfo: true,
                injectFeatureGate: true,
                injectCookieConsent: true,
                showBreadcrumbs: true,
                showAnalytics: true
            },
            'pe25': {
                injectHeader: true,
                injectFooter: true,
                injectAds: true,
                injectTierInfo: true,
                injectFeatureGate: true,
                injectCookieConsent: true,
                showBreadcrumbs: false,
                showAnalytics: true
            },
            'gallery': {
                injectHeader: true,
                injectFooter: true,
                injectAds: false,  // Gallery typically doesn't need ads
                injectTierInfo: true,
                injectFeatureGate: true,
                injectCookieConsent: false,
                showBreadcrumbs: true,
                showAnalytics: true
            },
            'marketplace': {
                injectHeader: true,
                injectFooter: true,
                injectAds: false,
                injectTierInfo: true,
                injectFeatureGate: true,
                injectCookieConsent: false,
                showBreadcrumbs: false,
                showAnalytics: false
            }
        };

        return moduleDefaults[moduleSlug] || DeploymentInjector.DEFAULTS;
    }

    /**
     * Quick inject for simple use cases
     * @param {string} html - Original HTML
     * @param {Object} config - Simplified config
     * @returns {Promise<string>} Modified HTML
     */
    static async quickInject(html, { appName, moduleName, moduleSlug, subdomain, userId, advertisingConfig }) {
        const moduleDefaults = DeploymentInjector.getModuleDefaults(moduleSlug);

        return await DeploymentInjector.injectAll({
            html,
            appName,
            moduleName,
            moduleSlug,
            subdomain,
            userId,
            advertisingConfig,
            options: moduleDefaults
        });
    }
}

module.exports = DeploymentInjector;
