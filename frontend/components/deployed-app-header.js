/**
 * Deployed App Header Component
 *
 * Adds a consistent header to all InstaVibe deployed applications
 * Includes Prompt Machine branding, version info, and navigation
 */

(function() {
    // Configuration - can be overridden by setting window.DEPLOYED_APP_CONFIG before loading this script
    const config = window.DEPLOYED_APP_CONFIG || {
        platformName: 'Prompt Machine',
        platformVersion: '4.0.0-rc',
        moduleName: 'InstaVibe',
        moduleVersion: '1.0.0-rc',
        appName: document.title || 'Web App',
        showSearch: false,
        logoUrl: 'https://prompt-machine.com/public/images/favicon.svg',
        homeUrl: 'https://prompt-machine.com'
    };

    // Create header HTML
    const headerHTML = `
        <header id="pm-deployed-header" style="
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            position: sticky;
            top: 0;
            z-index: 1000;
            backdrop-filter: blur(10px);
        ">
            <div style="
                max-width: 1400px;
                margin: 0 auto;
                padding: 12px 20px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                flex-wrap: wrap;
                gap: 12px;
            ">
                <!-- Left: Branding -->
                <div style="display: flex; align-items: center; gap: 16px; flex-wrap: wrap;">
                    <!-- Platform Logo & Info -->
                    <a href="${config.homeUrl}" target="_blank" style="
                        display: flex;
                        align-items: center;
                        gap: 10px;
                        text-decoration: none;
                        color: white;
                        font-weight: 600;
                        font-size: 16px;
                        transition: opacity 0.2s;
                    " onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'">
                        <img src="${config.logoUrl}" alt="Prompt Machine" style="
                            width: 32px;
                            height: 32px;
                            border-radius: 6px;
                            background: white;
                            padding: 4px;
                        ">
                        <div style="display: flex; flex-direction: column; line-height: 1.2;">
                            <span style="font-size: 16px; font-weight: 700;">${config.platformName}</span>
                            <span style="font-size: 11px; opacity: 0.9; font-weight: 400;">v${config.platformVersion}</span>
                        </div>
                    </a>

                    <!-- Divider -->
                    <div style="
                        width: 1px;
                        height: 30px;
                        background: rgba(255,255,255,0.3);
                    "></div>

                    <!-- App Info -->
                    <div style="display: flex; align-items: center; gap: 8px; color: white;">
                        <i class="fas fa-bolt" style="opacity: 0.9;"></i>
                        <div style="display: flex; flex-direction: column; line-height: 1.2;">
                            <span style="font-size: 14px; font-weight: 600;">${config.appName}</span>
                            <span style="font-size: 10px; opacity: 0.8;">Built with ${config.moduleName} v${config.moduleVersion}</span>
                        </div>
                    </div>
                </div>

                <!-- Right: Navigation & Actions -->
                <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
                    ${config.showSearch ? `
                    <!-- Search Bar -->
                    <div style="position: relative;">
                        <input
                            type="search"
                            placeholder="Search..."
                            style="
                                background: rgba(255,255,255,0.2);
                                border: 1px solid rgba(255,255,255,0.3);
                                border-radius: 20px;
                                padding: 8px 16px 8px 36px;
                                color: white;
                                font-size: 14px;
                                width: 200px;
                                outline: none;
                                transition: all 0.2s;
                            "
                            onfocus="this.style.background='rgba(255,255,255,0.25)'; this.style.borderColor='rgba(255,255,255,0.5)'"
                            onblur="this.style.background='rgba(255,255,255,0.2)'; this.style.borderColor='rgba(255,255,255,0.3)'"
                        >
                        <i class="fas fa-search" style="
                            position: absolute;
                            left: 12px;
                            top: 50%;
                            transform: translateY(-50%);
                            color: white;
                            opacity: 0.7;
                            font-size: 14px;
                        "></i>
                    </div>
                    ` : ''}

                    <!-- Navigation Links -->
                    <a href="${config.homeUrl}/directory" target="_blank" style="
                        color: white;
                        text-decoration: none;
                        padding: 8px 16px;
                        border-radius: 8px;
                        font-size: 14px;
                        font-weight: 500;
                        transition: background 0.2s;
                        white-space: nowrap;
                    " onmouseover="this.style.background='rgba(255,255,255,0.2)'" onmouseout="this.style.background='transparent'">
                        <i class="fas fa-th-large mr-1"></i> Directory
                    </a>

                    <a href="${config.homeUrl}" target="_blank" style="
                        color: white;
                        text-decoration: none;
                        padding: 8px 16px;
                        border-radius: 8px;
                        font-size: 14px;
                        font-weight: 500;
                        transition: background 0.2s;
                        white-space: nowrap;
                    " onmouseover="this.style.background='rgba(255,255,255,0.2)'" onmouseout="this.style.background='transparent'">
                        <i class="fas fa-home mr-1"></i> Home
                    </a>

                    <a href="${config.homeUrl}/instavibe/" target="_blank" style="
                        color: white;
                        text-decoration: none;
                        padding: 8px 16px;
                        border-radius: 8px;
                        font-size: 14px;
                        font-weight: 500;
                        transition: background 0.2s;
                        white-space: nowrap;
                    " onmouseover="this.style.background='rgba(255,255,255,0.2)'" onmouseout="this.style.background='transparent'">
                        <i class="fas fa-th mr-1"></i> My Apps
                    </a>

                    <!-- Login/Account Button -->
                    <a href="${config.homeUrl}/login.html" target="_blank" style="
                        background: rgba(255,255,255,0.2);
                        color: white;
                        text-decoration: none;
                        padding: 8px 16px;
                        border-radius: 8px;
                        font-size: 14px;
                        font-weight: 600;
                        border: 1px solid rgba(255,255,255,0.3);
                        transition: all 0.2s;
                        white-space: nowrap;
                    " onmouseover="this.style.background='rgba(255,255,255,0.3)'" onmouseout="this.style.background='rgba(255,255,255,0.2)'">
                        <i class="fas fa-user mr-1"></i> Login
                    </a>
                </div>
            </div>
        </header>
    `;

    // Inject header when DOM is ready
    function injectHeader() {
        // Check if header already exists
        if (document.getElementById('pm-deployed-header')) {
            return;
        }

        // Create a container for the header
        const headerContainer = document.createElement('div');
        headerContainer.innerHTML = headerHTML;

        // Insert at the beginning of body
        if (document.body.firstChild) {
            document.body.insertBefore(headerContainer.firstChild, document.body.firstChild);
        } else {
            document.body.appendChild(headerContainer.firstChild);
        }

        // Add Font Awesome if not already loaded
        if (!document.querySelector('link[href*="font-awesome"]')) {
            const faLink = document.createElement('link');
            faLink.rel = 'stylesheet';
            faLink.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css';
            document.head.appendChild(faLink);
        }

        // Adjust body padding to account for sticky header
        document.body.style.paddingTop = '0';
    }

    // Wait for DOM to be ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', injectHeader);
    } else {
        injectHeader();
    }
})();
