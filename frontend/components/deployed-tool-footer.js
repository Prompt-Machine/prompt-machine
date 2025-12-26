/**
 * Deployed Tool Footer Component
 *
 * Unified footer for all deployed tools (PE 2.5, InstaVibe, PE2)
 * Includes tool info, Prompt Machine branding, and navigation links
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

    // Module display names
    const moduleInfo = {
        'pe25': { name: 'Prompt Engineer 2.5', shortName: 'PE 2.5', icon: 'fa-wand-magic-sparkles' },
        'pe2': { name: 'Prompt Engineer v2', shortName: 'PE v2', icon: 'fa-wand-magic-sparkles' },
        'instavibe': { name: 'InstaVibe', shortName: 'InstaVibe', icon: 'fa-rocket' }
    };

    const currentModule = moduleInfo[config.moduleType] || moduleInfo.pe25;
    const currentYear = new Date().getFullYear();

    // Create footer HTML
    const footerHTML = `
        <footer id="pm-tool-footer" style="
            background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
            color: white;
            padding: 0;
            margin-top: 40px;
        ">
            <!-- Tool Info Section -->
            <div style="
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                padding: 32px 20px;
            ">
                <div style="
                    max-width: 1200px;
                    margin: 0 auto;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    text-align: center;
                    gap: 16px;
                ">
                    <!-- Tool Icon & Name -->
                    <div style="
                        display: flex;
                        align-items: center;
                        gap: 16px;
                    ">
                        <div style="
                            width: 56px;
                            height: 56px;
                            background: rgba(255,255,255,0.2);
                            border-radius: 14px;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            backdrop-filter: blur(10px);
                        ">
                            <i class="fas ${currentModule.icon}" style="font-size: 24px;"></i>
                        </div>
                        <div style="text-align: left;">
                            <h3 style="
                                font-size: 22px;
                                font-weight: 700;
                                margin: 0;
                                letter-spacing: -0.5px;
                            ">${config.toolName}</h3>
                            <p style="
                                font-size: 14px;
                                opacity: 0.9;
                                margin: 4px 0 0 0;
                            ">Built with ${currentModule.name}</p>
                        </div>
                    </div>

                    ${config.toolDescription ? `
                    <p style="
                        font-size: 15px;
                        opacity: 0.9;
                        max-width: 600px;
                        line-height: 1.6;
                        margin: 0;
                    ">${config.toolDescription}</p>
                    ` : ''}

                    ${config.enableSharing ? `
                    <!-- Share Section -->
                    <div style="
                        display: flex;
                        align-items: center;
                        gap: 12px;
                        margin-top: 8px;
                    ">
                        <span style="font-size: 13px; opacity: 0.8;">Share this tool:</span>
                        <div style="display: flex; gap: 8px;">
                            <a href="https://twitter.com/intent/tweet?url=${encodeURIComponent(window.location.href)}&text=${encodeURIComponent(config.toolName + ' - AI Tool')}"
                               target="_blank"
                               style="
                                   width: 36px;
                                   height: 36px;
                                   background: rgba(255,255,255,0.15);
                                   border-radius: 8px;
                                   display: flex;
                                   align-items: center;
                                   justify-content: center;
                                   color: white;
                                   text-decoration: none;
                                   transition: background 0.2s;
                               " onmouseover="this.style.background='rgba(255,255,255,0.25)'"
                                  onmouseout="this.style.background='rgba(255,255,255,0.15)'">
                                <i class="fab fa-x-twitter"></i>
                            </a>
                            <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}"
                               target="_blank"
                               style="
                                   width: 36px;
                                   height: 36px;
                                   background: rgba(255,255,255,0.15);
                                   border-radius: 8px;
                                   display: flex;
                                   align-items: center;
                                   justify-content: center;
                                   color: white;
                                   text-decoration: none;
                                   transition: background 0.2s;
                               " onmouseover="this.style.background='rgba(255,255,255,0.25)'"
                                  onmouseout="this.style.background='rgba(255,255,255,0.15)'">
                                <i class="fab fa-facebook-f"></i>
                            </a>
                            <a href="https://www.linkedin.com/shareArticle?mini=true&url=${encodeURIComponent(window.location.href)}&title=${encodeURIComponent(config.toolName)}"
                               target="_blank"
                               style="
                                   width: 36px;
                                   height: 36px;
                                   background: rgba(255,255,255,0.15);
                                   border-radius: 8px;
                                   display: flex;
                                   align-items: center;
                                   justify-content: center;
                                   color: white;
                                   text-decoration: none;
                                   transition: background 0.2s;
                               " onmouseover="this.style.background='rgba(255,255,255,0.25)'"
                                  onmouseout="this.style.background='rgba(255,255,255,0.15)'">
                                <i class="fab fa-linkedin-in"></i>
                            </a>
                            <button onclick="navigator.clipboard.writeText(window.location.href); this.innerHTML='<i class=\\'fas fa-check\\'></i>'; setTimeout(() => this.innerHTML='<i class=\\'fas fa-link\\'></i>', 2000);"
                               style="
                                   width: 36px;
                                   height: 36px;
                                   background: rgba(255,255,255,0.15);
                                   border-radius: 8px;
                                   display: flex;
                                   align-items: center;
                                   justify-content: center;
                                   color: white;
                                   border: none;
                                   cursor: pointer;
                                   transition: background 0.2s;
                               " onmouseover="this.style.background='rgba(255,255,255,0.25)'"
                                  onmouseout="this.style.background='rgba(255,255,255,0.15)'">
                                <i class="fas fa-link"></i>
                            </button>
                        </div>
                    </div>
                    ` : ''}
                </div>
            </div>

            <!-- Platform Section -->
            <div style="padding: 40px 20px 24px;">
                <div style="
                    max-width: 1200px;
                    margin: 0 auto;
                ">
                    <!-- Main Content -->
                    <div style="
                        display: grid;
                        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
                        gap: 40px;
                        margin-bottom: 32px;
                    ">
                        <!-- Branding Column -->
                        <div>
                            <a href="${config.platformUrl}" target="_blank" style="
                                display: flex;
                                align-items: center;
                                gap: 12px;
                                text-decoration: none;
                                color: white;
                                margin-bottom: 16px;
                            ">
                                <div style="
                                    width: 44px;
                                    height: 44px;
                                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                                    border-radius: 10px;
                                    display: flex;
                                    align-items: center;
                                    justify-content: center;
                                ">
                                    <i class="fas fa-magic" style="font-size: 20px;"></i>
                                </div>
                                <div>
                                    <div style="font-size: 18px; font-weight: 700;">${config.platformName}</div>
                                    <div style="font-size: 12px; opacity: 0.7;">AI Tool Platform</div>
                                </div>
                            </a>
                            <p style="
                                font-size: 14px;
                                color: rgba(255,255,255,0.7);
                                line-height: 1.6;
                                margin: 0;
                            ">Create powerful AI tools without coding. Build, deploy, and monetize your ideas.</p>
                        </div>

                        <!-- Quick Links Column -->
                        <div>
                            <h4 style="
                                font-size: 14px;
                                font-weight: 600;
                                text-transform: uppercase;
                                letter-spacing: 1px;
                                opacity: 0.7;
                                margin: 0 0 16px 0;
                            ">Quick Links</h4>
                            <div style="display: flex; flex-direction: column; gap: 10px;">
                                <a href="${config.platformUrl}" target="_blank" style="
                                    color: rgba(255,255,255,0.85);
                                    text-decoration: none;
                                    font-size: 14px;
                                    transition: color 0.2s;
                                    display: flex;
                                    align-items: center;
                                    gap: 8px;
                                " onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.85)'">
                                    <i class="fas fa-home" style="width: 16px;"></i> Home
                                </a>
                                <a href="${config.platformUrl}/gallery/" target="_blank" style="
                                    color: rgba(255,255,255,0.85);
                                    text-decoration: none;
                                    font-size: 14px;
                                    transition: color 0.2s;
                                    display: flex;
                                    align-items: center;
                                    gap: 8px;
                                " onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.85)'">
                                    <i class="fas fa-images" style="width: 16px;"></i> Gallery
                                </a>
                                <a href="${config.platformUrl}/pe25/" target="_blank" style="
                                    color: rgba(255,255,255,0.85);
                                    text-decoration: none;
                                    font-size: 14px;
                                    transition: color 0.2s;
                                    display: flex;
                                    align-items: center;
                                    gap: 8px;
                                " onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.85)'">
                                    <i class="fas fa-wand-magic-sparkles" style="width: 16px;"></i> PE 2.5
                                </a>
                                <a href="${config.platformUrl}/instavibe/" target="_blank" style="
                                    color: rgba(255,255,255,0.85);
                                    text-decoration: none;
                                    font-size: 14px;
                                    transition: color 0.2s;
                                    display: flex;
                                    align-items: center;
                                    gap: 8px;
                                " onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.85)'">
                                    <i class="fas fa-rocket" style="width: 16px;"></i> InstaVibe
                                </a>
                            </div>
                        </div>

                        <!-- Get Started Column -->
                        <div>
                            <h4 style="
                                font-size: 14px;
                                font-weight: 600;
                                text-transform: uppercase;
                                letter-spacing: 1px;
                                opacity: 0.7;
                                margin: 0 0 16px 0;
                            ">Get Started</h4>
                            <div style="display: flex; flex-direction: column; gap: 10px;">
                                <a href="${config.platformUrl}/register.html" target="_blank" style="
                                    color: rgba(255,255,255,0.85);
                                    text-decoration: none;
                                    font-size: 14px;
                                    transition: color 0.2s;
                                    display: flex;
                                    align-items: center;
                                    gap: 8px;
                                " onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.85)'">
                                    <i class="fas fa-user-plus" style="width: 16px;"></i> Create Account
                                </a>
                                <a href="${config.platformUrl}/login.html" target="_blank" style="
                                    color: rgba(255,255,255,0.85);
                                    text-decoration: none;
                                    font-size: 14px;
                                    transition: color 0.2s;
                                    display: flex;
                                    align-items: center;
                                    gap: 8px;
                                " onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.85)'">
                                    <i class="fas fa-sign-in-alt" style="width: 16px;"></i> Login
                                </a>
                                ${config.requiresAuth ? `
                                <a href="${config.platformUrl}/dashboard.html" target="_blank" style="
                                    color: rgba(255,255,255,0.85);
                                    text-decoration: none;
                                    font-size: 14px;
                                    transition: color 0.2s;
                                    display: flex;
                                    align-items: center;
                                    gap: 8px;
                                " onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.85)'">
                                    <i class="fas fa-grid-2" style="width: 16px;"></i> Dashboard
                                </a>
                                ` : ''}
                            </div>
                        </div>
                    </div>

                    <!-- Divider -->
                    <div style="
                        height: 1px;
                        background: linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent);
                        margin-bottom: 24px;
                    "></div>

                    <!-- Copyright Row -->
                    <div style="
                        display: flex;
                        flex-wrap: wrap;
                        justify-content: space-between;
                        align-items: center;
                        gap: 16px;
                        font-size: 13px;
                        color: rgba(255,255,255,0.6);
                    ">
                        <div>
                            &copy; ${currentYear} ${config.platformName}. All rights reserved.
                        </div>
                        <div style="display: flex; align-items: center; gap: 8px;">
                            <span>Powered by</span>
                            <a href="${config.platformUrl}" target="_blank" style="
                                color: #667eea;
                                text-decoration: none;
                                font-weight: 600;
                                transition: color 0.2s;
                            " onmouseover="this.style.color='#764ba2'" onmouseout="this.style.color='#667eea'">
                                ${config.platformName}
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        </footer>
    `;

    // Inject footer when DOM is ready
    function injectFooter() {
        // Check if footer already exists
        if (document.getElementById('pm-tool-footer')) {
            return;
        }

        // Look for the placeholder container first
        const placeholder = document.getElementById('pm-tool-footer-placeholder');
        if (placeholder) {
            placeholder.outerHTML = footerHTML;
        } else {
            // Append to end of body
            const container = document.createElement('div');
            container.innerHTML = footerHTML;
            document.body.appendChild(container.firstElementChild);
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
        document.addEventListener('DOMContentLoaded', injectFooter);
    } else {
        injectFooter();
    }
})();
