/**
 * Deployed App Footer Component
 *
 * Adds a consistent footer to all deployed applications (InstaVibe & PE2)
 * Includes Prompt Machine branding, links, and copyright
 */

(function() {
    // Configuration - can be overridden by setting window.DEPLOYED_APP_CONFIG before loading this script
    const config = window.DEPLOYED_APP_CONFIG || {
        platformName: 'Prompt Machine',
        platformUrl: 'https://prompt-machine.com',
        logoUrl: 'https://prompt-machine.com/public/images/favicon.svg',
        moduleType: 'instavibe'
    };

    // Create footer HTML
    const footerHTML = `
        <footer id="pm-deployed-footer" style="
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 40px 20px 20px;
            margin-top: 60px;
        ">
            <div style="
                max-width: 1200px;
                margin: 0 auto;
            ">
                <!-- Main Footer Content -->
                <div style="
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: space-between;
                    gap: 24px;
                    margin-bottom: 24px;
                ">
                    <!-- Branding Section -->
                    <div style="
                        display: flex;
                        align-items: center;
                        gap: 16px;
                        text-align: center;
                    ">
                        <img src="${config.logoUrl}" alt="${config.platformName}" style="
                            width: 40px;
                            height: 40px;
                            border-radius: 8px;
                            background: white;
                            padding: 6px;
                        ">
                        <div>
                            <div style="
                                font-weight: 700;
                                font-size: 20px;
                                line-height: 1.2;
                            ">Powered by ${config.platformName}</div>
                            <div style="
                                font-size: 14px;
                                color: rgba(255, 255, 255, 0.8);
                                margin-top: 4px;
                            ">Create AI Tools Without Coding</div>
                        </div>
                    </div>

                    <!-- Action Links -->
                    <div style="
                        display: flex;
                        gap: 16px;
                        flex-wrap: wrap;
                        justify-content: center;
                        align-items: center;
                    ">
                        <a href="${config.platformUrl}/marketplace" target="_blank" style="
                            color: white;
                            text-decoration: none;
                            padding: 8px 16px;
                            border-radius: 8px;
                            transition: background-color 0.2s;
                            font-size: 14px;
                            display: inline-flex;
                            align-items: center;
                            gap: 6px;
                        " onmouseover="this.style.backgroundColor='rgba(255,255,255,0.1)'"
                           onmouseout="this.style.backgroundColor='transparent'">
                            <i class="fas fa-store"></i>Marketplace
                        </a>
                        <a href="${config.platformUrl}/instavibe" target="_blank" style="
                            color: white;
                            text-decoration: none;
                            padding: 8px 16px;
                            border-radius: 8px;
                            transition: background-color 0.2s;
                            font-size: 14px;
                            display: inline-flex;
                            align-items: center;
                            gap: 6px;
                        " onmouseover="this.style.backgroundColor='rgba(255,255,255,0.1)'"
                           onmouseout="this.style.backgroundColor='transparent'">
                            <i class="fas fa-magic"></i>InstaVibe
                        </a>
                        <a href="${config.platformUrl}/register.html" target="_blank" style="
                            background: white;
                            color: #667eea;
                            text-decoration: none;
                            padding: 10px 20px;
                            border-radius: 8px;
                            font-weight: 600;
                            font-size: 14px;
                            transition: transform 0.2s, box-shadow 0.2s;
                            display: inline-flex;
                            align-items: center;
                            gap: 6px;
                            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
                        " onmouseover="this.style.transform='translateY(-2px)'; this.style.boxShadow='0 6px 16px rgba(0,0,0,0.2)'"
                           onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='0 4px 12px rgba(0,0,0,0.15)'">
                            <i class="fas fa-plus-circle"></i>Create Your Tool
                        </a>
                    </div>
                </div>

                <!-- Copyright Section -->
                <div style="
                    text-align: center;
                    padding-top: 20px;
                    border-top: 1px solid rgba(255, 255, 255, 0.2);
                    color: rgba(255, 255, 255, 0.7);
                    font-size: 12px;
                ">
                    © ${new Date().getFullYear()} ${config.platformName}. All rights reserved.
                </div>
            </div>
        </footer>
    `;

    // Inject footer into the page
    function injectFooter() {
        const container = document.getElementById('pm-app-footer');
        if (container) {
            container.innerHTML = footerHTML;
        } else {
            console.warn('Footer container #pm-app-footer not found');
        }
    }

    // Run when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', injectFooter);
    } else {
        injectFooter();
    }
})();
