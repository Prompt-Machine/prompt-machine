// Header Component for Hub & Spoke Model
// v4.0.2 - Permission-based navigation (production optimized)

let documentListenerAttached = false;
let cachedPlatformName = null;
let cachedUserPermissions = null;

function getUserDataFromToken() {
    const token = localStorage.getItem('token');
    if (!token) return { userName: 'User', userEmail: '', userRole: 'user' };

    try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        return {
            userName: payload.name || 'User',
            userEmail: payload.email || '',
            userRole: payload.role || 'user'
        };
    } catch (error) {
        return { userName: 'User', userEmail: '', userRole: 'user' };
    }
}

async function getUserPermissions() {
    if (cachedUserPermissions) {
        return cachedUserPermissions;
    }

    try {
        const token = localStorage.getItem('token');
        if (!token) return [];

        const response = await fetch(getApiUrl('/permissions'), {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        if (!response.ok) return [];

        const data = await response.json();
        cachedUserPermissions = data.permissions || [];
        return cachedUserPermissions;
    } catch (error) {
        return [];
    }
}

async function hasPermission(permissionName) {
    const permissions = await getUserPermissions();
    return permissions.some(p => p.permission_name === permissionName || p.name === permissionName);
}

function clearPermissionCache() {
    cachedUserPermissions = null;
}

async function getPlatformName() {
    if (cachedPlatformName) {
        return cachedPlatformName;
    }

    try {
        const token = localStorage.getItem('token');
        if (!token) return 'Prompt Machine';

        const response = await fetch(getApiUrl('/settings'), {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        if (!response.ok) {
            return 'Prompt Machine';
        }

        const data = await response.json();
        if (data.settings && Array.isArray(data.settings)) {
            const platformNameSetting = data.settings.find(s => s.key === 'platform_name');
            if (platformNameSetting && platformNameSetting.value) {
                cachedPlatformName = platformNameSetting.value;
                return platformNameSetting.value;
            }
        }

        return 'Prompt Machine';
    } catch (error) {
        return 'Prompt Machine';
    }
}

function clearPlatformNameCache() {
    cachedPlatformName = null;
}

function logout() {
    localStorage.removeItem('token');
    window.location.href = '/login.html';
}

async function createHeader(userName, userEmail, userRole, fetchPlatformName = false) {
    const userData = getUserDataFromToken();
    const displayName = userName || userData.userName || userData.name || 'User';
    const displayEmail = userEmail || userData.userEmail || userData.email || '';

    const actualRole = userRole || userData.userRole || userData.role || 'user';

    const roleLabels = {
        'superadmin': 'Super Admin',
        'admin': 'Admin',
        'user': 'User'
    };
    const roleLabel = roleLabels[actualRole] || 'User';

    const roleColor = (actualRole === 'admin' || actualRole === 'superadmin') ? 'bg-purple-500' : 'bg-blue-500';

    const dashboardUrl = '/dashboard.html';
    const profileUrl = '/profile.html';
    const settingsUrl = '/settings.html';

    let platformName = 'Prompt Machine';
    if (fetchPlatformName) {
        platformName = await getPlatformName();
    }

    const headerHTML = `
        <header class="bg-gradient-to-r from-purple-900 to-purple-800 shadow-lg sticky top-0 z-50">
            <div class="max-w-full mx-auto px-4 sm:px-6 lg:px-8">
                <div class="flex items-center justify-between h-16">
                    <div class="flex items-center">
                        <a href="${dashboardUrl}" class="flex items-center space-x-2 text-white hover:text-purple-200 transition">
                            <i class="fas fa-magic text-2xl"></i>
                            <span class="text-xl font-bold hidden sm:inline" id="headerPlatformName">${platformName}</span>
                        </a>
                    </div>

                    <nav class="hidden md:flex items-center space-x-6">
                        <a href="/directory" class="text-white hover:text-purple-200 transition flex items-center space-x-2">
                            <i class="fas fa-th-large"></i>
                            <span>Directory</span>
                        </a>
                    </nav>

                    <div class="relative">
                        <button id="profileDropdownBtn" class="flex items-center space-x-3 text-white hover:bg-purple-700 px-3 py-2 rounded-lg transition focus:outline-none focus:ring-2 focus:ring-purple-400">
                            <div class="text-right hidden sm:block">
                                <div class="text-sm font-semibold" id="headerUserName">${displayName}</div>
                                <div class="text-xs text-purple-300" id="headerUserRole">${roleLabel}</div>
                            </div>
                            <div class="w-10 h-10 rounded-full ${roleColor} flex items-center justify-center">
                                <i class="fas fa-user"></i>
                            </div>
                            <i class="fas fa-chevron-down text-sm"></i>
                        </button>

                        <div id="profileDropdownMenu" class="hidden absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-xl border border-gray-200 overflow-hidden z-50">
                            <div class="px-4 py-3 border-b border-gray-200">
                                <div class="text-sm font-semibold text-gray-900" id="headerDropdownName">${displayName}</div>
                                <div class="text-xs text-gray-500" id="headerDropdownEmail">${displayEmail}</div>
                                <div class="mt-1">
                                    <span class="inline-block px-2 py-1 text-xs font-semibold ${roleColor} text-white rounded">${roleLabel}</span>
                                </div>
                            </div>

                            <div class="py-1">
                                <a href="${profileUrl}" class="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-purple-50 transition">
                                    <i class="fas fa-user-circle mr-3 text-purple-600"></i>
                                    User Profile
                                </a>
                                <a href="${settingsUrl}" class="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-purple-50 transition">
                                    <i class="fas fa-cog mr-3 text-purple-600"></i>
                                    Settings
                                </a>
                                ${actualRole === 'admin' || actualRole === 'superadmin' ? `
                                <a href="/analytics.html" class="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-purple-50 transition">
                                    <i class="fas fa-chart-bar mr-3 text-purple-600"></i>
                                    Analytics
                                </a>
                                ` : ''}
                                ${actualRole === 'superadmin' ? `
                                <div class="border-t border-gray-200 mt-1 pt-1">
                                    <div class="px-4 py-1 text-xs text-gray-400 uppercase tracking-wide">Super Admin</div>
                                    <a href="/admin/system-settings.html" class="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-purple-50 transition">
                                        <i class="fas fa-server mr-3 text-purple-600"></i>
                                        System Settings
                                    </a>
                                    <a href="/admin/maintenance-tools.html" class="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-purple-50 transition">
                                        <i class="fas fa-tools mr-3 text-purple-600"></i>
                                        Maintenance Tools
                                    </a>
                                </div>
                                ` : ''}
                            </div>

                            <div class="border-t border-gray-200">
                                <button onclick="logout()" class="w-full flex items-center px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition">
                                    <i class="fas fa-sign-out-alt mr-3"></i>
                                    Sign Out
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </header>
    `;

    return headerHTML;
}

function initHeader() {
    const dropdownBtn = document.getElementById('profileDropdownBtn');
    const dropdownMenu = document.getElementById('profileDropdownMenu');

    if (dropdownBtn && dropdownMenu) {
        if (dropdownBtn.dataset.initialized === 'true') {
            return;
        }
        dropdownBtn.dataset.initialized = 'true';

        dropdownBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            dropdownMenu.classList.toggle('hidden');
        });

        if (!documentListenerAttached) {
            document.addEventListener('click', (e) => {
                const btn = document.getElementById('profileDropdownBtn');
                const menu = document.getElementById('profileDropdownMenu');

                if (btn && menu) {
                    if (!btn.contains(e.target) && !menu.contains(e.target)) {
                        menu.classList.add('hidden');
                    }
                }
            });
            documentListenerAttached = true;
        }
    }
}

async function reloadHeader() {
    clearPlatformNameCache();
    const userData = getUserDataFromToken();
    const headerHTML = await createHeader(userData.userName, userData.userEmail, userData.userRole, true);

    const existingHeader = document.querySelector('header');
    if (existingHeader) {
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = headerHTML;
        existingHeader.replaceWith(tempDiv.firstElementChild);
        initHeader();
    }
}

async function loadHeader() {
    const userData = getUserDataFromToken();
    const headerHTML = await createHeader(userData.userName, userData.userEmail, userData.userRole, false);

    const headerContainer = document.getElementById('headerContainer') || document.getElementById('header-container');
    if (headerContainer) {
        headerContainer.innerHTML = headerHTML;
        initHeader();
    }
}

window.initHeader = initHeader;
window.loadHeader = loadHeader;
window.reloadHeader = reloadHeader;
window.clearPlatformNameCache = clearPlatformNameCache;
window.getUserPermissions = getUserPermissions;
window.hasPermission = hasPermission;
window.clearPermissionCache = clearPermissionCache;

document.addEventListener('DOMContentLoaded', loadHeader);
