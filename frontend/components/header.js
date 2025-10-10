// Header Component for Hub & Spoke Model
// Lightweight top navigation bar with purple gradient theme

// Flag to track if global document listener is attached
let documentListenerAttached = false;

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
        console.error('Error decoding token:', error);
        return { userName: 'User', userEmail: '', userRole: 'user' };
    }
}

function getViewMode() {
    const userData = getUserDataFromToken();
    const actualRole = userData.userRole;
    const storedViewMode = localStorage.getItem('viewMode');
    
    if (storedViewMode && (actualRole === 'admin' || actualRole === 'superadmin')) {
        return storedViewMode;
    }
    
    if (actualRole === 'admin' || actualRole === 'superadmin') {
        return 'admin';
    }
    
    return 'client';
}

function setViewMode(mode) {
    localStorage.setItem('viewMode', mode);
}

function switchToClientView() {
    setViewMode('client');
    window.location.href = '/user/dashboard.html';
}

function switchToAdminView() {
    setViewMode('admin');
    window.location.href = '/admin/dashboard.html';
}

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('viewMode');
    window.location.href = '/login.html';
}

function createHeader(userName, userEmail, userRole) {
    const userData = getUserDataFromToken();
    const displayName = userName || userData.userName;
    const displayEmail = userEmail || userData.userEmail;
    
    const actualRole = userRole || userData.userRole;
    const isActualAdmin = actualRole === 'admin' || actualRole === 'superadmin';
    
    const viewMode = getViewMode();
    const effectiveRole = isActualAdmin ? viewMode : 'client';
    
    const roleLabel = effectiveRole === 'admin' ? 'Admin' : 'User';
    const roleColor = effectiveRole === 'admin' ? 'bg-purple-500' : 'bg-blue-500';
    
    const hubPath = effectiveRole === 'admin' ? '/admin' : '/user';
    const dashboardUrl = `${hubPath}/dashboard.html`;
    const profileUrl = '/user/profile.html'; // User Profile always goes to personal profile
    const settingsUrl = `${hubPath}/settings.html`; // Settings goes to role-appropriate settings page
    
    let roleSwitchLink = '';
    if (isActualAdmin && effectiveRole === 'admin') {
        roleSwitchLink = `
            <a href="#" onclick="switchToClientView(); return false;" class="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-purple-50 transition">
                <i class="fas fa-user mr-3 text-purple-600"></i>
                View as Client
            </a>
        `;
    } else if (isActualAdmin && effectiveRole === 'client') {
        roleSwitchLink = `
            <a href="#" onclick="switchToAdminView(); return false;" class="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-purple-50 transition">
                <i class="fas fa-tools mr-3 text-purple-600"></i>
                View as Admin
            </a>
        `;
    }
    
    const headerHTML = `
        <header class="bg-gradient-to-r from-purple-900 to-purple-800 shadow-lg sticky top-0 z-50">
            <div class="max-w-full mx-auto px-4 sm:px-6 lg:px-8">
                <div class="flex items-center justify-between h-16">
                    <!-- Logo/Brand -->
                    <div class="flex items-center">
                        <a href="${dashboardUrl}" class="flex items-center space-x-2 text-white hover:text-purple-200 transition">
                            <i class="fas fa-magic text-2xl"></i>
                            <span class="text-xl font-bold hidden sm:inline">Prompt Machine</span>
                        </a>
                    </div>
                    
                    <!-- Profile Dropdown -->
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
                        
                        <!-- Dropdown Menu -->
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
                                ${roleSwitchLink}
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
        // Make idempotent - check if already initialized
        if (dropdownBtn.dataset.initialized === 'true') {
            return;
        }
        dropdownBtn.dataset.initialized = 'true';
        
        dropdownBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            dropdownMenu.classList.toggle('hidden');
        });
        
        // Only add document listener once (globally) to prevent duplicates
        if (!documentListenerAttached) {
            document.addEventListener('click', (e) => {
                // Query for current elements each time to handle re-renders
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

// Export functions for global use
window.initHeader = initHeader;
window.switchToClientView = switchToClientView;
window.switchToAdminView = switchToAdminView;

document.addEventListener('DOMContentLoaded', initHeader);
