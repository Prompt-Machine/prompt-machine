/**
 * Deployed Tool Header Component
 *
 * Unified header for all deployed tools (PE 2.5, InstaVibe, PE2)
 * Includes Prompt Machine branding, tool info, and navigation
 */

(function() {
    // Configuration - set window.DEPLOYED_TOOL_CONFIG before loading this script
    const config = window.DEPLOYED_TOOL_CONFIG || {
        // Tool info
        toolId: '',
        toolName: document.title || 'AI Tool',
        toolDescription: '',
        toolSlug: '',

        // Creator info
        creatorName: '',

        // Module info
        moduleType: 'pe25',
        moduleVersion: '2.5.1',

        // Platform info
        platformName: 'Prompt Machine',
        platformVersion: '4.1.0',
        platformUrl: 'https://prompt-machine.com',
        logoUrl: 'https://prompt-machine.com/public/images/favicon.svg',

        // Feature flags
        requiresAuth: false,
        showSearch: false,
        enableSharing: true,

        // Advertising
        adsEnabled: true
    };

    // Module display names and icons
    const moduleInfo = {
        'pe25': { name: 'PE 2.5', icon: 'fa-wand-magic-sparkles', color: '#7c3aed' },
        'pe2': { name: 'PE v2', icon: 'fa-wand-magic-sparkles', color: '#3b82f6' },
        'instavibe': { name: 'InstaVibe', icon: 'fa-rocket', color: '#ec4899' }
    };

    const currentModule = moduleInfo[config.moduleType] || moduleInfo.pe25;

    // Create header HTML
    const headerHTML = `
        <header id="pm-tool-header" style="
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            box-shadow: 0 4px 20px rgba(102, 126, 234, 0.3);
            position: sticky;
            top: 0;
            z-index: 1000;
        ">
            <div style="
                max-width: 1400px;
                margin: 0 auto;
                padding: 0 20px;
            ">
                <!-- Main Header Row -->
                <div style="
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 12px 0;
                    gap: 16px;
                    flex-wrap: wrap;
                ">
                    <!-- Left: Platform Branding -->
                    <a href="${config.platformUrl}" target="_blank" style="
                        display: flex;
                        align-items: center;
                        gap: 12px;
                        text-decoration: none;
                        color: white;
                        transition: opacity 0.2s;
                        flex-shrink: 0;
                    " onmouseover="this.style.opacity='0.9'" onmouseout="this.style.opacity='1'">
                        <div style="
                            width: 40px;
                            height: 40px;
                            background: white;
                            border-radius: 10px;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            box-shadow: 0 2px 8px rgba(0,0,0,0.15);
                        ">
                            <i class="fas fa-magic" style="color: #667eea; font-size: 18px;"></i>
                        </div>
                        <div style="display: flex; flex-direction: column; line-height: 1.2;">
                            <span style="font-size: 16px; font-weight: 700; letter-spacing: -0.5px;">${config.platformName}</span>
                            <span style="font-size: 11px; opacity: 0.85; font-weight: 400;">v${config.platformVersion}</span>
                        </div>
                    </a>

                    <!-- Center: Tool Info (hidden on mobile) -->
                    <div class="pm-header-tool-info" style="
                        display: flex;
                        align-items: center;
                        gap: 12px;
                        color: white;
                        flex: 1;
                        justify-content: center;
                        min-width: 0;
                    ">
                        <div style="
                            width: 1px;
                            height: 32px;
                            background: rgba(255,255,255,0.25);
                            flex-shrink: 0;
                        "></div>
                        <div style="
                            display: flex;
                            align-items: center;
                            gap: 10px;
                            min-width: 0;
                        ">
                            <div style="
                                width: 36px;
                                height: 36px;
                                background: rgba(255,255,255,0.15);
                                border-radius: 8px;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                flex-shrink: 0;
                            ">
                                <i class="fas ${currentModule.icon}" style="font-size: 16px;"></i>
                            </div>
                            <div style="min-width: 0;">
                                <div style="
                                    font-size: 15px;
                                    font-weight: 600;
                                    white-space: nowrap;
                                    overflow: hidden;
                                    text-overflow: ellipsis;
                                    max-width: 300px;
                                ">${config.toolName}</div>
                                <div style="
                                    font-size: 11px;
                                    opacity: 0.85;
                                    display: flex;
                                    align-items: center;
                                    gap: 6px;
                                ">
                                    <span>Built with ${currentModule.name}</span>
                                    ${config.creatorName ? `<span style="opacity: 0.7;">by ${config.creatorName}</span>` : ''}
                                </div>
                            </div>
                        </div>
                        <div style="
                            width: 1px;
                            height: 32px;
                            background: rgba(255,255,255,0.25);
                            flex-shrink: 0;
                        "></div>
                    </div>

                    <!-- Right: Navigation -->
                    <div style="
                        display: flex;
                        align-items: center;
                        gap: 8px;
                        flex-shrink: 0;
                    ">
                        <!-- Directory Link -->
                        <a href="${config.platformUrl}/directory" target="_blank" style="
                            color: white;
                            text-decoration: none;
                            padding: 8px 14px;
                            border-radius: 8px;
                            font-size: 13px;
                            font-weight: 500;
                            transition: background 0.2s;
                            display: flex;
                            align-items: center;
                            gap: 6px;
                        " onmouseover="this.style.background='rgba(255,255,255,0.15)'"
                           onmouseout="this.style.background='transparent'">
                            <i class="fas fa-th-large"></i>
                            <span class="pm-hide-mobile">Directory</span>
                        </a>

                        <!-- Home Link -->
                        <a href="${config.platformUrl}" target="_blank" style="
                            color: white;
                            text-decoration: none;
                            padding: 8px 14px;
                            border-radius: 8px;
                            font-size: 13px;
                            font-weight: 500;
                            transition: background 0.2s;
                            display: flex;
                            align-items: center;
                            gap: 6px;
                        " onmouseover="this.style.background='rgba(255,255,255,0.15)'"
                           onmouseout="this.style.background='transparent'">
                            <i class="fas fa-home"></i>
                            <span class="pm-hide-mobile">Home</span>
                        </a>

                        ${config.requiresAuth ? `
                        <!-- Dashboard Link (authenticated tools only) -->
                        <a href="${config.platformUrl}/dashboard.html" target="_blank" style="
                            color: white;
                            text-decoration: none;
                            padding: 8px 14px;
                            border-radius: 8px;
                            font-size: 13px;
                            font-weight: 500;
                            transition: background 0.2s;
                            display: flex;
                            align-items: center;
                            gap: 6px;
                        " onmouseover="this.style.background='rgba(255,255,255,0.15)'"
                           onmouseout="this.style.background='transparent'">
                            <i class="fas fa-grid-2"></i>
                            <span class="pm-hide-mobile">Dashboard</span>
                        </a>
                        ` : ''}

                        <!-- Create Tool CTA -->
                        <a href="${config.platformUrl}/pe25/" target="_blank" style="
                            background: white;
                            color: #667eea;
                            text-decoration: none;
                            padding: 8px 16px;
                            border-radius: 8px;
                            font-size: 13px;
                            font-weight: 600;
                            transition: transform 0.2s, box-shadow 0.2s;
                            display: flex;
                            align-items: center;
                            gap: 6px;
                            box-shadow: 0 2px 8px rgba(0,0,0,0.15);
                        " onmouseover="this.style.transform='translateY(-1px)'; this.style.boxShadow='0 4px 12px rgba(0,0,0,0.2)'"
                           onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='0 2px 8px rgba(0,0,0,0.15)'">
                            <i class="fas fa-plus"></i>
                            <span class="pm-hide-mobile">Create Tool</span>
                        </a>
                    </div>
                </div>
            </div>
        </header>

        <style>
            @media (max-width: 768px) {
                .pm-header-tool-info {
                    display: none !important;
                }
                .pm-hide-mobile {
                    display: none !important;
                }
            }
            @media (max-width: 480px) {
                #pm-tool-header > div > div {
                    padding: 10px 0 !important;
                }
            }
        </style>
    `;

    // Inject header when DOM is ready
    function injectHeader() {
        // Check if header already exists
        if (document.getElementById('pm-tool-header')) {
            return;
        }

        // Look for the placeholder container first
        const placeholder = document.getElementById('pm-tool-header-placeholder');
        if (placeholder) {
            placeholder.outerHTML = headerHTML;
        } else {
            // Insert at the beginning of body
            const container = document.createElement('div');
            container.innerHTML = headerHTML;
            if (document.body.firstChild) {
                document.body.insertBefore(container.firstElementChild, document.body.firstChild);
                // Move the style tag to head
                const style = container.querySelector('style');
                if (style) {
                    document.head.appendChild(style);
                }
            } else {
                document.body.appendChild(container.firstElementChild);
            }
        }

        // Add Font Awesome if not already loaded
        if (!document.querySelector('link[href*="font-awesome"]')) {
            const faLink = document.createElement('link');
            faLink.rel = 'stylesheet';
            faLink.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css';
            document.head.appendChild(faLink);
        }
    }

    // Wait for DOM to be ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', injectHeader);
    } else {
        injectHeader();
    }
})();
