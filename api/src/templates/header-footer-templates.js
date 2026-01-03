/**
 * Intelligent Header and Footer Templates for Deployed Apps
 * Context-aware, module-aware, and adaptive
 */

/**
 * Get intelligent header HTML
 * @param {Object} options - Configuration options
 * @param {string} options.appName - Name of the deployed application
 * @param {string} options.moduleName - Module name (InstaVibe, PE2, Gallery, etc.)
 * @param {string} options.moduleSlug - Module URL slug
 * @param {string} options.subdomain - Deployment subdomain
 * @param {boolean} options.showBreadcrumbs - Show breadcrumb navigation
 * @param {Object} options.customLinks - Additional navigation links
 * @param {Object} options.tierInfo - User's tier information (tier, package, features)
 */
function getHeaderHTML(options = {}) {
    const {
        appName = 'Web App',
        moduleName = 'InstaVibe',
        moduleSlug = 'instavibe',
        subdomain = '',
        showBreadcrumbs = true,
        customLinks = [],
        tierInfo = null
    } = options;

    // Determine module icon
    const moduleIcons = {
        'InstaVibe': 'fa-magic',
        'Prompt Engineer': 'fa-code',
        'Gallery': 'fa-images',
        'Marketplace': 'fa-store',
        'AI Config': 'fa-robot'
    };
    const moduleIcon = moduleIcons[moduleName] || 'fa-bolt';

    // Build breadcrumb trail
    const breadcrumbHTML = showBreadcrumbs ? `
        <div style="display: flex; align-items: center; gap: 6px; color: rgba(255,255,255,0.7); font-size: 12px;">
            <a href="https://prompt-machine.com" style="color: rgba(255,255,255,0.7); text-decoration: none;" onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.7)'">Home</a>
            <i class="fas fa-chevron-right" style="font-size: 10px;"></i>
            <a href="https://prompt-machine.com/${moduleSlug}/" style="color: rgba(255,255,255,0.7); text-decoration: none;" onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.7)'">${moduleName}</a>
            <i class="fas fa-chevron-right" style="font-size: 10px;"></i>
            <span style="color: white;">${appName}</span>
        </div>
    ` : '';

    // Build custom navigation links
    const customLinksHTML = customLinks.map(link => `
        <a href="${link.url}" target="${link.external ? '_blank' : '_self'}" style="color: white; text-decoration: none; padding: 8px 16px; border-radius: 8px; font-size: 14px; font-weight: 500; transition: background 0.2s; white-space: nowrap;" onmouseover="this.style.background='rgba(255,255,255,0.2)'" onmouseout="this.style.background='transparent'">
            ${link.icon ? `<i class="${link.icon}" style="margin-right: 4px;"></i>` : ''} ${link.label}
        </a>
    `).join('');

    // Build tier badge and upgrade button
    let tierBadgeHTML = '';
    let upgradeButtonHTML = '';

    if (tierInfo && tierInfo.tier) {
        const tierColors = {
            'free': '#94a3b8',
            'professional': '#667eea',
            'enterprise': '#f59e0b'
        };
        const tierIcons = {
            'free': 'fa-user',
            'professional': 'fa-star',
            'enterprise': 'fa-crown'
        };
        const tierColor = tierColors[tierInfo.tier] || '#94a3b8';
        const tierIcon = tierIcons[tierInfo.tier] || 'fa-user';
        const tierName = tierInfo.package?.package_name || tierInfo.tier.charAt(0).toUpperCase() + tierInfo.tier.slice(1);

        tierBadgeHTML = `
            <div style="display: flex; align-items: center; gap: 6px; padding: 6px 12px; background: rgba(255,255,255,0.2); border-radius: 6px; font-size: 12px; font-weight: 600; white-space: nowrap;">
                <i class="fas ${tierIcon}" style="color: ${tierColor};"></i>
                <span>${tierName}</span>
            </div>
        `;

        // Show upgrade button if not on enterprise tier
        if (tierInfo.tier !== 'enterprise') {
            upgradeButtonHTML = `
                <a href="https://prompt-machine.com/packages/" target="_blank" style="display: flex; align-items: center; gap: 6px; padding: 8px 16px; background: rgba(255,255,255,0.9); color: #667eea; border-radius: 8px; font-size: 14px; font-weight: 600; text-decoration: none; white-space: nowrap; transition: all 0.2s;" onmouseover="this.style.background='white'; this.style.transform='translateY(-2px)'" onmouseout="this.style.background='rgba(255,255,255,0.9)'; this.style.transform='translateY(0)'">
                    <i class="fas fa-arrow-up"></i> Upgrade
                </a>
            `;
        }
    }

    return `
    <!-- Intelligent Deployed App Header -->
    <header id="pm-app-header" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); box-shadow: 0 2px 10px rgba(0,0,0,0.1); position: sticky; top: 0; z-index: 1000; backdrop-filter: blur(10px);">
        <div style="max-width: 1400px; margin: 0 auto; padding: 12px 20px;">
            <!-- Main Header Row -->
            <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-bottom: ${showBreadcrumbs ? '8px' : '0'};">
                <!-- Left: Platform Branding -->
                <div style="display: flex; align-items: center; gap: 16px; flex-wrap: wrap;">
                    <a href="https://prompt-machine.com" target="_blank" style="display: flex; align-items: center; gap: 10px; text-decoration: none; color: white; font-weight: 600; font-size: 16px; transition: opacity 0.2s;" onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" title="Prompt Machine - AI-Powered Development Platform">
                        <img src="https://prompt-machine.com/public/images/favicon.svg" alt="Prompt Machine" style="width: 32px; height: 32px; border-radius: 6px; background: white; padding: 4px;">
                        <div style="display: flex; flex-direction: column; line-height: 1.2;">
                            <span style="font-size: 16px; font-weight: 700;">Prompt Machine</span>
                            <span style="font-size: 11px; opacity: 0.9; font-weight: 400;">v4.0.1-rc</span>
                        </div>
                    </a>

                    <div style="width: 1px; height: 30px; background: rgba(255,255,255,0.3);"></div>

                    <!-- App Context -->
                    <div style="display: flex; align-items: center; gap: 8px; color: white;">
                        <i class="fas ${moduleIcon}" style="opacity: 0.9;"></i>
                        <div style="display: flex; flex-direction: column; line-height: 1.2;">
                            <span style="font-size: 14px; font-weight: 600;">${appName}</span>
                            <span style="font-size: 10px; opacity: 0.8;">Built with ${moduleName} v1.0.0-rc</span>
                        </div>
                    </div>
                </div>

                <!-- Right: Navigation -->
                <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
                    <a href="https://prompt-machine.com" target="_blank" style="color: white; text-decoration: none; padding: 8px 16px; border-radius: 8px; font-size: 14px; font-weight: 500; transition: background 0.2s; white-space: nowrap;" onmouseover="this.style.background='rgba(255,255,255,0.2)'" onmouseout="this.style.background='transparent'" title="Return to Prompt Machine Dashboard">
                        <i class="fas fa-home" style="margin-right: 4px;"></i> Home
                    </a>
                    <a href="https://prompt-machine.com/${moduleSlug}/" target="_blank" style="color: white; text-decoration: none; padding: 8px 16px; border-radius: 8px; font-size: 14px; font-weight: 500; transition: background 0.2s; white-space: nowrap;" onmouseover="this.style.background='rgba(255,255,255,0.2)'" onmouseout="this.style.background='transparent'" title="Explore ${moduleName} Module">
                        <i class="fas ${moduleIcon}" style="margin-right: 4px;"></i> ${moduleName}
                    </a>
                    ${customLinksHTML}
                    <!-- Directory Dropdown -->
                    <div class="pm-directory-dropdown" style="position: relative;">
                        <button style="color: white; text-decoration: none; padding: 8px 16px; border-radius: 8px; font-size: 14px; font-weight: 500; transition: background 0.2s; white-space: nowrap; background: transparent; border: none; cursor: pointer; display: flex; align-items: center; gap: 6px;" onmouseover="this.style.background='rgba(255,255,255,0.2)'" onmouseout="this.style.background='transparent'" onclick="this.nextElementSibling.classList.toggle('pm-dropdown-open')">
                            <i class="fas fa-th-large"></i> Directory <i class="fas fa-chevron-down" style="font-size: 10px;"></i>
                        </button>
                        <div class="pm-dropdown-menu" style="display: none; position: absolute; top: 100%; right: 0; background: white; border-radius: 8px; box-shadow: 0 4px 20px rgba(0,0,0,0.2); min-width: 220px; z-index: 1000; overflow: hidden; margin-top: 4px;">
                            <a href="https://prompt-machine.com/directory/pe25/" style="display: flex; align-items: center; gap: 10px; padding: 12px 16px; color: #333; text-decoration: none; font-size: 14px; border-bottom: 1px solid #eee;" onmouseover="this.style.background='#f3f4f6'" onmouseout="this.style.background='white'">
                                <i class="fas fa-wand-magic-sparkles" style="color: #a855f7; width: 16px;"></i>
                                <span>PE 2.5 Tools</span>
                            </a>
                            <a href="https://prompt-machine.com/directory/pe2/" style="display: flex; align-items: center; gap: 10px; padding: 12px 16px; color: #333; text-decoration: none; font-size: 14px; border-bottom: 1px solid #eee;" onmouseover="this.style.background='#f3f4f6'" onmouseout="this.style.background='white'">
                                <i class="fas fa-robot" style="color: #3b82f6; width: 16px;"></i>
                                <span>PE 2 Tools</span>
                            </a>
                            <a href="https://prompt-machine.com/directory/instavibe/" style="display: flex; align-items: center; gap: 10px; padding: 12px 16px; color: #333; text-decoration: none; font-size: 14px; border-bottom: 1px solid #eee;" onmouseover="this.style.background='#f3f4f6'" onmouseout="this.style.background='white'">
                                <i class="fas fa-bolt" style="color: #10b981; width: 16px;"></i>
                                <span>InstaVibe Apps</span>
                            </a>
                            <a href="https://prompt-machine.com/directory/monetizer/" style="display: flex; align-items: center; gap: 10px; padding: 12px 16px; color: #333; text-decoration: none; font-size: 14px;" onmouseover="this.style.background='#f3f4f6'" onmouseout="this.style.background='white'">
                                <i class="fas fa-coins" style="color: #f59e0b; width: 16px;"></i>
                                <span>AI Content</span>
                            </a>
                        </div>
                    </div>
                    <style>
                        .pm-dropdown-menu.pm-dropdown-open { display: block !important; }
                        @media (max-width: 768px) {
                            .pm-dropdown-menu { position: fixed !important; left: 16px !important; right: 16px !important; top: auto !important; bottom: 16px !important; min-width: auto !important; }
                        }
                    </style>
                    <script>
                        document.addEventListener('click', function(e) {
                            if (!e.target.closest('.pm-directory-dropdown')) {
                                document.querySelectorAll('.pm-dropdown-menu').forEach(m => m.classList.remove('pm-dropdown-open'));
                            }
                        });
                    </script>
                    ${tierBadgeHTML}
                    ${upgradeButtonHTML}
                </div>
            </div>

            <!-- Breadcrumbs Row -->
            ${breadcrumbHTML}
        </div>
    </header>
`;
}

/**
 * Get intelligent footer HTML
 * @param {Object} options - Configuration options
 * @param {string} options.appName - Name of the deployed application
 * @param {string} options.moduleName - Module name
 * @param {string} options.subdomain - Deployment subdomain
 * @param {boolean} options.showAnalytics - Show analytics/stats
 * @param {Object} options.analytics - Analytics data (views, runs, etc.)
 * @param {Array} options.additionalLinks - Extra footer links
 */
function getFooterHTML(options = {}) {
    const {
        appName = 'Web App',
        moduleName = 'InstaVibe',
        subdomain = '',
        showAnalytics = false,
        analytics = {},
        additionalLinks = []
    } = options;

    // Build analytics section if enabled
    const analyticsHTML = showAnalytics && analytics.views ? `
        <div style="margin-bottom: 1.5rem; padding: 1rem; background: rgba(255,255,255,0.05); border-radius: 8px;">
            <div style="display: flex; justify-content: center; gap: 2rem; flex-wrap: wrap; font-size: 0.875rem;">
                ${analytics.views ? `
                    <div style="text-align: center;">
                        <div style="font-size: 1.5rem; font-weight: 700; color: white;">${analytics.views.toLocaleString()}</div>
                        <div style="color: rgba(255,255,255,0.7); font-size: 0.75rem;">Views</div>
                    </div>
                ` : ''}
                ${analytics.runs ? `
                    <div style="text-align: center;">
                        <div style="font-size: 1.5rem; font-weight: 700; color: white;">${analytics.runs.toLocaleString()}</div>
                        <div style="color: rgba(255,255,255,0.7); font-size: 0.75rem;">Runs</div>
                    </div>
                ` : ''}
                ${analytics.shares ? `
                    <div style="text-align: center;">
                        <div style="font-size: 1.5rem; font-weight: 700; color: white;">${analytics.shares.toLocaleString()}</div>
                        <div style="color: rgba(255,255,255,0.7); font-size: 0.75rem;">Shares</div>
                    </div>
                ` : ''}
            </div>
        </div>
    ` : '';

    // Build additional links
    const additionalLinksHTML = additionalLinks.map(link => `
        <a href="${link.url}" style="color: rgba(255,255,255,0.9); text-decoration: none;" onmouseover="this.style.color='white'; this.style.textDecoration='underline'" onmouseout="this.style.color='rgba(255,255,255,0.9)'; this.style.textDecoration='none'" target="${link.external ? '_blank' : '_self'}">${link.label}</a>
        <span style="color: rgba(255,255,255,0.5);">•</span>
    `).join('');

    return `
        <!-- Intelligent Footer -->
        <footer id="pm-app-footer" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); text-align: center; color: rgba(255,255,255,0.7); margin-top: 3rem; padding: 2rem 1rem;">
            ${analyticsHTML}

            <!-- Legal & Platform Links -->
            <div style="margin-bottom: 1.5rem;">
                <div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 0.75rem; margin-bottom: 1rem; font-size: 0.875rem;">
                    <a href="https://prompt-machine.com/legal/about.html" style="color: rgba(255,255,255,0.9); text-decoration: none;" onmouseover="this.style.color='white'; this.style.textDecoration='underline'" onmouseout="this.style.color='rgba(255,255,255,0.9)'; this.style.textDecoration='none'" target="_blank">About</a>
                    <span style="color: rgba(255,255,255,0.5);">•</span>
                    <a href="https://prompt-machine.com/legal/privacy-policy.html" style="color: rgba(255,255,255,0.9); text-decoration: none;" onmouseover="this.style.color='white'; this.style.textDecoration='underline'" onmouseout="this.style.color='rgba(255,255,255,0.9)'; this.style.textDecoration='none'" target="_blank">Privacy</a>
                    <span style="color: rgba(255,255,255,0.5);">•</span>
                    <a href="https://prompt-machine.com/legal/terms-of-service.html" style="color: rgba(255,255,255,0.9); text-decoration: none;" onmouseover="this.style.color='white'; this.style.textDecoration='underline'" onmouseout="this.style.color='rgba(255,255,255,0.9)'; this.style.textDecoration='none'" target="_blank">Terms</a>
                    <span style="color: rgba(255,255,255,0.5);">•</span>
                    <a href="https://prompt-machine.com/legal/cookie-policy.html" style="color: rgba(255,255,255,0.9); text-decoration: none;" onmouseover="this.style.color='white'; this.style.textDecoration='underline'" onmouseout="this.style.color='rgba(255,255,255,0.9)'; this.style.textDecoration='none'" target="_blank">Cookies</a>
                    <span style="color: rgba(255,255,255,0.5);">•</span>
                    <a href="https://prompt-machine.com/legal/affiliate-disclosure.html" style="color: rgba(255,255,255,0.9); text-decoration: none;" onmouseover="this.style.color='white'; this.style.textDecoration='underline'" onmouseout="this.style.color='rgba(255,255,255,0.9)'; this.style.textDecoration='none'" target="_blank">Affiliates</a>
                    <span style="color: rgba(255,255,255,0.5);">•</span>
                    <a href="https://prompt-machine.com/legal/disclaimer.html" style="color: rgba(255,255,255,0.9); text-decoration: none;" onmouseover="this.style.color='white'; this.style.textDecoration='underline'" onmouseout="this.style.color='rgba(255,255,255,0.9)'; this.style.textDecoration='none'" target="_blank">Disclaimer</a>
                    <span style="color: rgba(255,255,255,0.5);">•</span>
                    <a href="https://prompt-machine.com/legal/contact.html" style="color: rgba(255,255,255,0.9); text-decoration: none;" onmouseover="this.style.color='white'; this.style.textDecoration='underline'" onmouseout="this.style.color='rgba(255,255,255,0.9)'; this.style.textDecoration='none'" target="_blank">Contact</a>
                    ${additionalLinks.length > 0 ? `<span style="color: rgba(255,255,255,0.5);">•</span>${additionalLinksHTML}` : ''}
                </div>
                <p style="font-size: 0.75rem; color: rgba(255,255,255,0.6); margin-bottom: 0.5rem;">
                    This site uses cookies and may contain affiliate links. By using this site, you agree to our Privacy Policy and Terms of Service.
                </p>
            </div>

            <!-- Copyright & Branding -->
            <div>
                <p style="margin-bottom: 0.5rem;">&copy; ${new Date().getFullYear()} ${appName}. Powered by <a href="https://prompt-machine.com" style="color: white; text-decoration: underline; font-weight: 600;" target="_blank">Prompt Machine</a></p>
                <p style="font-size: 0.875rem; color: rgba(255,255,255,0.8);">
                    Built with <i class="fas fa-heart" style="color: #f87171;"></i> using <strong>${moduleName}</strong>
                </p>
                <p style="font-size: 0.75rem; color: rgba(255,255,255,0.6); margin-top: 0.5rem;">
                    <a href="https://prompt-machine.com/${moduleName.toLowerCase().replace(/\s+/g, '-')}/" style="color: rgba(255,255,255,0.7); text-decoration: none;" onmouseover="this.style.textDecoration='underline'" onmouseout="this.style.textDecoration='none'" target="_blank">Create your own ${moduleName} app</a>
                </p>
            </div>
        </footer>
`;
}

module.exports = { getHeaderHTML, getFooterHTML };
