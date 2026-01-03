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
        platformVersion: '4.3.0',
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
        'pe25': { name: 'Prompt Engineer 2.5', shortName: 'PE 2.5', icon: 'fa-wand-magic-sparkles', color: '#7c3aed' },
        'pe2': { name: 'Prompt Engineer v2', shortName: 'PE v2', icon: 'fa-robot', color: '#3b82f6' },
        'instavibe': { name: 'InstaVibe', shortName: 'InstaVibe', icon: 'fa-rocket', color: '#ec4899' }
    };

    const currentModule = moduleInfo[config.moduleType] || moduleInfo.pe25;
    const currentYear = new Date().getFullYear();

    // Create footer HTML
    const footerHTML = `
        <footer id="pm-tool-footer" style="margin-top: 48px;">
            <!-- Tool Info Section (Purple Gradient) -->
            <div style="
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                padding: 32px 20px;
                text-align: center;
                color: white;
            ">
                <div style="
                    max-width: 1200px;
                    margin: 0 auto;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 16px;
                ">
                    <!-- Tool Icon & Name -->
                    <div style="
                        display: flex;
                        align-items: center;
                        gap: 12px;
                    ">
                        <i class="fas ${currentModule.icon}" style="font-size: 32px;"></i>
                        <div style="text-align: left;">
                            <div style="
                                font-size: 24px;
                                font-weight: 700;
                                margin-bottom: 4px;
                            ">${config.toolName}</div>
                            <div style="
                                font-size: 13px;
                                opacity: 0.9;
                            ">Built with ${currentModule.name}</div>
                        </div>
                    </div>

                    ${config.toolDescription ? `
                    <p style="
                        font-size: 15px;
                        opacity: 0.9;
                        max-width: 600px;
                        line-height: 1.6;
                        margin: 8px 0;
                    ">${config.toolDescription}</p>
                    ` : ''}

                    ${config.enableSharing ? `
                    <!-- Share Section -->
                    <div style="
                        display: flex;
                        flex-wrap: wrap;
                        align-items: center;
                        justify-content: center;
                        gap: 12px;
                        margin-top: 8px;
                    ">
                        <span style="font-size: 13px; opacity: 0.85;">Share this tool:</span>
                        <div style="display: flex; gap: 8px;">
                            <a href="https://twitter.com/intent/tweet?url=${encodeURIComponent(window.location.href)}&text=${encodeURIComponent(config.toolName + ' - AI Tool')}"
                               target="_blank"
                               title="Share on Twitter"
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
                               " onmouseover="this.style.background='rgba(255,255,255,0.3)'"
                                  onmouseout="this.style.background='rgba(255,255,255,0.15)'">
                                <i class="fab fa-x-twitter"></i>
                            </a>
                            <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}"
                               target="_blank"
                               title="Share on Facebook"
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
                               " onmouseover="this.style.background='rgba(255,255,255,0.3)'"
                                  onmouseout="this.style.background='rgba(255,255,255,0.15)'">
                                <i class="fab fa-facebook-f"></i>
                            </a>
                            <a href="https://www.linkedin.com/shareArticle?mini=true&url=${encodeURIComponent(window.location.href)}&title=${encodeURIComponent(config.toolName)}"
                               target="_blank"
                               title="Share on LinkedIn"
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
                               " onmouseover="this.style.background='rgba(255,255,255,0.3)'"
                                  onmouseout="this.style.background='rgba(255,255,255,0.15)'">
                                <i class="fab fa-linkedin-in"></i>
                            </a>
                            <button onclick="navigator.clipboard.writeText(window.location.href); this.innerHTML='<i class=\\'fas fa-check\\'></i>'; setTimeout(() => this.innerHTML='<i class=\\'fas fa-link\\'></i>', 2000);"
                               title="Copy Link"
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
                               " onmouseover="this.style.background='rgba(255,255,255,0.3)'"
                                  onmouseout="this.style.background='rgba(255,255,255,0.15)'">
                                <i class="fas fa-link"></i>
                            </button>
                        </div>
                    </div>
                    ` : ''}
                </div>
            </div>

            <!-- Platform Section (Dark Background) -->
            <div style="
                background: linear-gradient(135deg, #1e1b4b 0%, #312e81 100%);
                padding: 48px 20px 32px;
                color: white;
            ">
                <div style="
                    max-width: 1200px;
                    margin: 0 auto;
                ">
                    <!-- Main Content Grid -->
                    <div style="
                        display: grid;
                        grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
                        gap: 48px;
                        margin-bottom: 40px;
                    ">
                        <!-- Column 1: Prompt Machine Branding -->
                        <div>
                            <div style="
                                display: flex;
                                align-items: center;
                                gap: 12px;
                                margin-bottom: 16px;
                            ">
                                <i class="fas fa-magic" style="
                                    font-size: 28px;
                                    color: #667eea;
                                "></i>
                                <div>
                                    <div style="
                                        font-size: 20px;
                                        font-weight: 700;
                                        line-height: 1.2;
                                    ">${config.platformName}</div>
                                    <div style="
                                        font-size: 12px;
                                        color: rgba(255,255,255,0.6);
                                    ">AI Tool Platform</div>
                                </div>
                            </div>
                            <p style="
                                font-size: 14px;
                                color: rgba(255,255,255,0.7);
                                line-height: 1.6;
                                margin: 0;
                            ">Create powerful AI tools without coding. Build, deploy, and monetize your ideas.</p>
                        </div>

                        <!-- Column 2: Quick Links -->
                        <div>
                            <h4 style="
                                font-size: 12px;
                                font-weight: 600;
                                text-transform: uppercase;
                                letter-spacing: 1.5px;
                                color: rgba(255,255,255,0.5);
                                margin: 0 0 20px 0;
                            ">Quick Links</h4>
                            <div style="display: flex; flex-direction: column; gap: 12px;">
                                <a href="${config.platformUrl}" target="_blank" style="
                                    color: rgba(255,255,255,0.8);
                                    text-decoration: none;
                                    font-size: 14px;
                                    transition: color 0.2s;
                                " onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.8)'">
                                    Home
                                </a>
                                <a href="${config.platformUrl}/directory/" target="_blank" style="
                                    color: rgba(255,255,255,0.8);
                                    text-decoration: none;
                                    font-size: 14px;
                                    transition: color 0.2s;
                                " onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.8)'">
                                    Directory
                                </a>
                                <a href="${config.platformUrl}/pe25/builder.html" target="_blank" style="
                                    color: rgba(255,255,255,0.8);
                                    text-decoration: none;
                                    font-size: 14px;
                                    transition: color 0.2s;
                                " onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.8)'">
                                    Create Tool
                                </a>
                            </div>
                        </div>

                        <!-- Column 3: Legal & Account -->
                        <div>
                            <h4 style="
                                font-size: 12px;
                                font-weight: 600;
                                text-transform: uppercase;
                                letter-spacing: 1.5px;
                                color: rgba(255,255,255,0.5);
                                margin: 0 0 20px 0;
                            ">Legal & Account</h4>
                            <div style="display: flex; flex-direction: column; gap: 12px;">
                                <a href="${config.platformUrl}/login.html" target="_blank" style="
                                    color: rgba(255,255,255,0.8);
                                    text-decoration: none;
                                    font-size: 14px;
                                    transition: color 0.2s;
                                " onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.8)'">
                                    Login
                                </a>
                                <a href="${config.platformUrl}/register.html" target="_blank" style="
                                    color: rgba(255,255,255,0.8);
                                    text-decoration: none;
                                    font-size: 14px;
                                    transition: color 0.2s;
                                " onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.8)'">
                                    Register
                                </a>
                                <a href="${config.platformUrl}/legal/privacy-policy.html" target="_blank" style="
                                    color: rgba(255,255,255,0.8);
                                    text-decoration: none;
                                    font-size: 14px;
                                    transition: color 0.2s;
                                " onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.8)'">
                                    Privacy
                                </a>
                                <a href="${config.platformUrl}/legal/terms-of-service.html" target="_blank" style="
                                    color: rgba(255,255,255,0.8);
                                    text-decoration: none;
                                    font-size: 14px;
                                    transition: color 0.2s;
                                " onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.8)'">
                                    Terms
                                </a>
                            </div>
                        </div>
                    </div>

                    <!-- Divider -->
                    <div style="
                        height: 1px;
                        background: rgba(255,255,255,0.1);
                        margin-bottom: 24px;
                    "></div>

                    <!-- Copyright Row -->
                    <div style="
                        text-align: center;
                        color: rgba(255,255,255,0.6);
                    ">
                        <p style="
                            font-size: 13px;
                            margin: 0 0 8px 0;
                        ">
                            &copy; ${currentYear} ${config.platformName}. All rights reserved.
                        </p>
                        <p style="
                            font-size: 13px;
                            margin: 0;
                        ">
                            Powered by <a href="${config.platformUrl}" target="_blank" style="
                                color: #667eea;
                                text-decoration: underline;
                                font-weight: 600;
                            ">${config.platformName}</a>
                        </p>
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
