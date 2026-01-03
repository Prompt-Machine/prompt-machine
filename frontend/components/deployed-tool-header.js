/**
 * Deployed Tool Header Component
 *
 * Unified header for all deployed tools (PE 2.5, InstaVibe, PE2)
 * Includes Prompt Machine branding, tool info, navigation, and user authentication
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
        'pe25': { name: 'PE 2.5', icon: 'fa-wand-magic-sparkles', color: '#a855f7' },
        'pe2': { name: 'PE v2', icon: 'fa-robot', color: '#3b82f6' },
        'instavibe': { name: 'InstaVibe', icon: 'fa-bolt', color: '#10b981' }
    };

    const currentModule = moduleInfo[config.moduleType] || moduleInfo.pe25;

    // Authentication helpers
    function isLoggedIn() {
        const token = localStorage.getItem('token');
        if (!token) return false;
        try {
            const payload = JSON.parse(atob(token.split('.')[1]));
            return payload.exp * 1000 > Date.now();
        } catch {
            return false;
        }
    }

    function getUserInfo() {
        const token = localStorage.getItem('token');
        if (!token) return null;
        try {
            const payload = JSON.parse(atob(token.split('.')[1]));
            return {
                email: payload.email,
                name: payload.name || payload.email.split('@')[0],
                role: payload.role
            };
        } catch {
            return null;
        }
    }

    function logout() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.reload();
    }

    // Get tier info from window.TIER_INFO
    function getTierInfo() {
        const tierInfo = window.TIER_INFO || {};
        const packageName = tierInfo.package?.package_name || 'Free';
        const tierIcon = packageName.toLowerCase() === 'free' ? 'fa-user' : 'fa-crown';
        return { packageName, tierIcon };
    }

    // Logout function with localStorage cleanup
    window.pmLogout = function() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.reload();
    };

    const loggedIn = isLoggedIn();
    const userInfo = loggedIn ? getUserInfo() : null;
    const tierInfo = getTierInfo();

    // Create header HTML
    const headerHTML = `
        <header id="pm-tool-header" style="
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
            ">
                <!-- Main Header Row -->
                <div style="
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    flex-wrap: wrap;
                    gap: 12px;
                    margin-bottom: 8px;
                ">
                    <!-- Left: Platform Branding -->
                    <div style="display: flex; align-items: center; gap: 16px; flex-wrap: wrap;">
                        <a href="${config.platformUrl}" target="_blank" style="
                            display: flex;
                            align-items: center;
                            gap: 10px;
                            text-decoration: none;
                            color: white;
                            font-weight: 600;
                            font-size: 16px;
                            transition: opacity 0.2s;
                        " onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" title="${config.platformName} - AI-Powered Development Platform">
                            <img src="${config.logoUrl}" alt="${config.platformName}" style="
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

                        <div style="width: 1px; height: 30px; background: rgba(255,255,255,0.3);"></div>

                        <!-- App Context -->
                        <div style="display: flex; align-items: center; gap: 8px; color: white;">
                            <i class="fas ${currentModule.icon}" style="opacity: 0.9;"></i>
                            <div style="display: flex; flex-direction: column; line-height: 1.2;">
                                <span style="font-size: 14px; font-weight: 600;">${config.toolName}</span>
                                <span style="font-size: 10px; opacity: 0.8;">Built with ${currentModule.name}</span>
                            </div>
                        </div>
                    </div>

                    <!-- Right: Navigation -->
                    <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
                        <a href="${config.platformUrl}" target="_blank" style="
                            color: white;
                            text-decoration: none;
                            padding: 8px 16px;
                            border-radius: 8px;
                            font-size: 14px;
                            font-weight: 500;
                            transition: background 0.2s;
                            white-space: nowrap;
                        " onmouseover="this.style.background='rgba(255,255,255,0.2)'" onmouseout="this.style.background='transparent'" title="Return to ${config.platformName} Dashboard">
                            <i class="fas fa-home" style="margin-right: 4px;"></i> Home
                        </a>

                        <!-- Directory Dropdown -->
                        <div class="pm-directory-dropdown" style="position: relative;">
                            <button style="
                                color: white;
                                text-decoration: none;
                                padding: 8px 16px;
                                border-radius: 8px;
                                font-size: 14px;
                                font-weight: 500;
                                transition: background 0.2s;
                                white-space: nowrap;
                                background: transparent;
                                border: none;
                                cursor: pointer;
                                display: flex;
                                align-items: center;
                                gap: 6px;
                            " onmouseover="this.style.background='rgba(255,255,255,0.2)'" onmouseout="this.style.background='transparent'" onclick="this.nextElementSibling.classList.toggle('pm-dropdown-open')">
                                <i class="fas fa-th-large"></i> Directory <i class="fas fa-chevron-down" style="font-size: 10px;"></i>
                            </button>
                            <div class="pm-dropdown-menu" style="
                                display: none;
                                position: absolute;
                                top: 100%;
                                right: 0;
                                background: white;
                                border-radius: 8px;
                                box-shadow: 0 4px 20px rgba(0,0,0,0.2);
                                min-width: 220px;
                                z-index: 1000;
                                overflow: hidden;
                                margin-top: 4px;
                            ">
                                <a href="${config.platformUrl}/directory/pe25/" style="
                                    display: flex;
                                    align-items: center;
                                    gap: 10px;
                                    padding: 12px 16px;
                                    color: #333;
                                    text-decoration: none;
                                    font-size: 14px;
                                    border-bottom: 1px solid #eee;
                                " onmouseover="this.style.background='#f3f4f6'" onmouseout="this.style.background='white'">
                                    <i class="fas fa-wand-magic-sparkles" style="color: #a855f7; width: 16px;"></i>
                                    <span>PE 2.5 Tools</span>
                                </a>
                                <a href="${config.platformUrl}/directory/pe2/" style="
                                    display: flex;
                                    align-items: center;
                                    gap: 10px;
                                    padding: 12px 16px;
                                    color: #333;
                                    text-decoration: none;
                                    font-size: 14px;
                                    border-bottom: 1px solid #eee;
                                " onmouseover="this.style.background='#f3f4f6'" onmouseout="this.style.background='white'">
                                    <i class="fas fa-robot" style="color: #3b82f6; width: 16px;"></i>
                                    <span>PE 2 Tools</span>
                                </a>
                                <a href="${config.platformUrl}/directory/instavibe/" style="
                                    display: flex;
                                    align-items: center;
                                    gap: 10px;
                                    padding: 12px 16px;
                                    color: #333;
                                    text-decoration: none;
                                    font-size: 14px;
                                    border-bottom: 1px solid #eee;
                                " onmouseover="this.style.background='#f3f4f6'" onmouseout="this.style.background='white'">
                                    <i class="fas fa-bolt" style="color: #10b981; width: 16px;"></i>
                                    <span>InstaVibe Apps</span>
                                </a>
                                <a href="${config.platformUrl}/directory/monetizer/" style="
                                    display: flex;
                                    align-items: center;
                                    gap: 10px;
                                    padding: 12px 16px;
                                    color: #333;
                                    text-decoration: none;
                                    font-size: 14px;
                                " onmouseover="this.style.background='#f3f4f6'" onmouseout="this.style.background='white'">
                                    <i class="fas fa-coins" style="color: #f59e0b; width: 16px;"></i>
                                    <span>AI Content</span>
                                </a>
                            </div>
                        </div>

                        <!-- Tier Badge -->
                        <div style="
                            display: flex;
                            align-items: center;
                            gap: 6px;
                            padding: 6px 12px;
                            background: rgba(255,255,255,0.2);
                            border-radius: 6px;
                            font-size: 12px;
                            font-weight: 600;
                            white-space: nowrap;
                            color: white;
                        ">
                            <i class="fas ${tierInfo.tierIcon}"></i>
                            <span>${tierInfo.packageName}</span>
                        </div>

                        ${loggedIn ? `
                        <!-- User Dropdown (Logged In) -->
                        <div class="pm-user-dropdown" style="position: relative;">
                            <button style="
                                display: flex;
                                align-items: center;
                                gap: 8px;
                                padding: 8px 14px;
                                background: rgba(255,255,255,0.15);
                                color: white;
                                border: none;
                                border-radius: 8px;
                                font-size: 14px;
                                font-weight: 500;
                                cursor: pointer;
                                transition: background 0.2s;
                                white-space: nowrap;
                            " onmouseover="this.style.background='rgba(255,255,255,0.25)'" onmouseout="this.style.background='rgba(255,255,255,0.15)'" onclick="this.nextElementSibling.classList.toggle('pm-dropdown-open')">
                                <i class="fas fa-user-circle"></i>
                                <span class="pm-hide-mobile">${userInfo.name}</span>
                                <i class="fas fa-chevron-down" style="font-size: 10px;"></i>
                            </button>
                            <div class="pm-dropdown-menu" style="
                                display: none;
                                position: absolute;
                                top: 100%;
                                right: 0;
                                background: white;
                                border-radius: 8px;
                                box-shadow: 0 4px 20px rgba(0,0,0,0.2);
                                min-width: 200px;
                                z-index: 1000;
                                overflow: hidden;
                                margin-top: 4px;
                            ">
                                <div style="
                                    padding: 12px 16px;
                                    border-bottom: 1px solid #eee;
                                    background: #f9fafb;
                                ">
                                    <div style="font-size: 13px; font-weight: 600; color: #333;">${userInfo.name}</div>
                                    <div style="font-size: 11px; color: #6b7280; margin-top: 2px;">${userInfo.email}</div>
                                </div>
                                <a href="${config.platformUrl}/dashboard.html" style="
                                    display: flex;
                                    align-items: center;
                                    gap: 10px;
                                    padding: 12px 16px;
                                    color: #333;
                                    text-decoration: none;
                                    font-size: 14px;
                                    border-bottom: 1px solid #eee;
                                " onmouseover="this.style.background='#f3f4f6'" onmouseout="this.style.background='white'">
                                    <i class="fas fa-th-large" style="width: 16px; color: #667eea;"></i>
                                    <span>Dashboard</span>
                                </a>
                                <a href="${config.platformUrl}/files/" style="
                                    display: flex;
                                    align-items: center;
                                    gap: 10px;
                                    padding: 12px 16px;
                                    color: #333;
                                    text-decoration: none;
                                    font-size: 14px;
                                    border-bottom: 1px solid #eee;
                                " onmouseover="this.style.background='#f3f4f6'" onmouseout="this.style.background='white'">
                                    <i class="fas fa-folder" style="width: 16px; color: #667eea;"></i>
                                    <span>My Files</span>
                                </a>
                                <a href="${config.platformUrl}/settings/" style="
                                    display: flex;
                                    align-items: center;
                                    gap: 10px;
                                    padding: 12px 16px;
                                    color: #333;
                                    text-decoration: none;
                                    font-size: 14px;
                                    border-bottom: 1px solid #eee;
                                " onmouseover="this.style.background='#f3f4f6'" onmouseout="this.style.background='white'">
                                    <i class="fas fa-cog" style="width: 16px; color: #667eea;"></i>
                                    <span>Settings</span>
                                </a>
                                <button onclick="window.pmLogout()" style="
                                    width: 100%;
                                    display: flex;
                                    align-items: center;
                                    gap: 10px;
                                    padding: 12px 16px;
                                    color: #dc2626;
                                    background: white;
                                    border: none;
                                    text-align: left;
                                    font-size: 14px;
                                    cursor: pointer;
                                " onmouseover="this.style.background='#fef2f2'" onmouseout="this.style.background='white'">
                                    <i class="fas fa-sign-out-alt" style="width: 16px;"></i>
                                    <span>Logout</span>
                                </button>
                            </div>
                        </div>
                        ` : `
                        <!-- Login Button (Not Logged In) -->
                        <a href="${config.platformUrl}/login.html" style="
                            display: flex;
                            align-items: center;
                            gap: 6px;
                            padding: 8px 16px;
                            background: rgba(255,255,255,0.9);
                            color: #667eea;
                            border-radius: 8px;
                            font-size: 14px;
                            font-weight: 600;
                            text-decoration: none;
                            white-space: nowrap;
                            transition: all 0.2s;
                        " onmouseover="this.style.background='white'; this.style.transform='translateY(-2px)'" onmouseout="this.style.background='rgba(255,255,255,0.9)'; this.style.transform='translateY(0)'">
                            <i class="fas fa-sign-in-alt"></i> Login
                        </a>
                        `}
                    </div>
                </div>

                <!-- Breadcrumbs Row -->
                <div style="display: flex; align-items: center; gap: 6px; color: rgba(255,255,255,0.7); font-size: 12px;">
                    <a href="${config.platformUrl}" style="color: rgba(255,255,255,0.7); text-decoration: none;" onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.7)'">Home</a>
                    <i class="fas fa-chevron-right" style="font-size: 10px;"></i>
                    <a href="${config.platformUrl}/directory/${config.moduleType}/" style="color: rgba(255,255,255,0.7); text-decoration: none;" onmouseover="this.style.color='white'" onmouseout="this.style.color='rgba(255,255,255,0.7)'">${currentModule.name}</a>
                    <i class="fas fa-chevron-right" style="font-size: 10px;"></i>
                    <span style="color: white;">${config.toolName}</span>
                </div>
            </div>
        </header>

        <style>
            .pm-dropdown-menu.pm-dropdown-open { display: block !important; }
            @media (max-width: 768px) {
                .pm-hide-mobile { display: none !important; }
                .pm-dropdown-menu {
                    position: fixed !important;
                    left: 16px !important;
                    right: 16px !important;
                    top: auto !important;
                    bottom: 16px !important;
                    min-width: auto !important;
                }
            }
        </style>
        <script>
            document.addEventListener('click', function(e) {
                if (!e.target.closest('.pm-directory-dropdown') && !e.target.closest('.pm-user-dropdown')) {
                    document.querySelectorAll('.pm-dropdown-menu').forEach(m => m.classList.remove('pm-dropdown-open'));
                }
            });
        </script>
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
