// Sidebar navigation component
function createSidebar(userRole, currentPage) {
    const isAdmin = userRole === 'admin' || userRole === 'superadmin';
    
    const sidebarHTML = `
        <!-- Sidebar for desktop -->
        <aside id="sidebar" class="fixed left-0 top-0 h-full w-64 bg-gradient-to-b from-purple-900 to-purple-800 text-white shadow-xl transform -translate-x-full lg:translate-x-0 transition-transform duration-300 ease-in-out z-40 overflow-y-auto">
            <div class="p-6">
                <h1 class="text-2xl font-bold mb-8">
                    <i class="fas fa-magic mr-2"></i>Prompt Machine
                </h1>
                
                ${isAdmin ? generateAdminMenu(currentPage) : generateUserMenu(currentPage)}
            </div>
        </aside>
        
        <!-- Overlay for mobile -->
        <div id="sidebarOverlay" class="fixed inset-0 bg-black bg-opacity-50 z-30 hidden lg:hidden"></div>
        
        <!-- Mobile header with hamburger -->
        <header class="lg:hidden fixed top-0 left-0 right-0 bg-purple-900 text-white p-4 flex items-center justify-between z-20">
            <button id="sidebarToggle" class="text-white">
                <i class="fas fa-bars text-2xl"></i>
            </button>
            <h1 class="text-xl font-bold">Prompt Machine</h1>
            <div class="w-8"></div>
        </header>
    `;
    
    return sidebarHTML;
}

// Wrap page content after sidebar insertion
function wrapPageContent(userRole) {
    // Create wrapper div
    const wrapper = document.createElement('div');
    // All pages need pt-16 on mobile for the fixed hamburger header
    wrapper.className = 'lg:ml-64 min-h-screen pt-16 lg:pt-0';
    wrapper.id = 'pageContentWrapper';
    
    // Get all body children except sidebar elements
    const elementsToWrap = Array.from(document.body.children).filter(el => {
        return !el.matches('#sidebar, #sidebarOverlay, header.lg\\:hidden, script');
    });
    
    // Move elements into wrapper
    elementsToWrap.forEach(el => wrapper.appendChild(el));
    
    // Add wrapper to body
    document.body.appendChild(wrapper);
}

function generateAdminMenu(currentPage) {
    return `
        <nav class="space-y-2">
            <!-- User Info Display -->
            <div class="mb-4 pb-4 border-b border-purple-700">
                <div class="text-sm">
                    <div class="font-semibold" id="adminName">Loading...</div>
                    <div class="text-purple-300 text-xs" id="adminEmail">Loading...</div>
                </div>
            </div>
            
            <!-- Admin Section -->
            <div class="mb-6">
                <button class="w-full text-left text-sm font-semibold text-purple-300 mb-2 flex items-center justify-between" onclick="toggleMenuSection('adminSection')">
                    <span><i class="fas fa-shield-alt mr-2"></i>Admin Panel</span>
                    <i class="fas fa-chevron-down" id="adminSectionIcon"></i>
                </button>
                <div id="adminSection" class="pl-4 space-y-1">
                    <a href="/admin/dashboard.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-dashboard' ? 'bg-purple-700' : ''}">
                        <i class="fas fa-tachometer-alt mr-2"></i>Dashboard
                    </a>
                    <a href="/admin/users.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-users' ? 'bg-purple-700' : ''}">
                        <i class="fas fa-users mr-2"></i>Users
                    </a>
                    <a href="/admin/tools.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-tools' ? 'bg-purple-700' : ''}">
                        <i class="fas fa-tools mr-2"></i>AI Tools
                    </a>
                    <a href="/admin/deployments.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-deployments' ? 'bg-purple-700' : ''}">
                        <i class="fas fa-rocket mr-2"></i>Deployments
                    </a>
                    <a href="/admin/prompt-engineer.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-prompt-engineer' ? 'bg-purple-700' : ''}">
                        <i class="fas fa-robot mr-2"></i>Prompt Engineer
                    </a>
                    <a href="/admin/billing.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-billing' ? 'bg-purple-700' : ''}">
                        <i class="fas fa-credit-card mr-2"></i>Billing
                    </a>
                    <a href="/admin/monetization.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-monetization' ? 'bg-purple-700' : ''}">
                        <i class="fas fa-dollar-sign mr-2"></i>Monetization
                    </a>
                    <a href="/admin/analytics.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-analytics' ? 'bg-purple-700' : ''}">
                        <i class="fas fa-chart-line mr-2"></i>Analytics
                    </a>
                    <a href="/admin/support.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-support' ? 'bg-purple-700' : ''}">
                        <i class="fas fa-headset mr-2"></i>Support
                    </a>
                    <a href="/admin/settings.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-settings' ? 'bg-purple-700' : ''}">
                        <i class="fas fa-cog mr-2"></i>Settings
                    </a>
                </div>
            </div>
            
            <!-- User Section -->
            <div class="mb-6">
                <button class="w-full text-left text-sm font-semibold text-purple-300 mb-2 flex items-center justify-between" onclick="toggleMenuSection('userSection')">
                    <span><i class="fas fa-user mr-2"></i>User Panel</span>
                    <i class="fas fa-chevron-down" id="userSectionIcon"></i>
                </button>
                <div id="userSection" class="pl-4 space-y-1">
                    <a href="/user/dashboard.html" class="block py-2 px-3 rounded hover:bg-purple-700">
                        <i class="fas fa-th-large mr-2"></i>My Dashboard
                    </a>
                    <a href="/user/my-tools.html" class="block py-2 px-3 rounded hover:bg-purple-700">
                        <i class="fas fa-tools mr-2"></i>My AI Tools
                    </a>
                    <a href="/user/create-tool.html" class="block py-2 px-3 rounded hover:bg-purple-700">
                        <i class="fas fa-plus-circle mr-2"></i>Prompt Engineer
                    </a>
                    <a href="/user/profile.html" class="block py-2 px-3 rounded hover:bg-purple-700">
                        <i class="fas fa-user-circle mr-2"></i>Profile
                    </a>
                    <a href="/user/settings.html" class="block py-2 px-3 rounded hover:bg-purple-700">
                        <i class="fas fa-cog mr-2"></i>Settings
                    </a>
                </div>
            </div>
            
            <!-- Common Links -->
            <div class="border-t border-purple-700 pt-4 space-y-1">
                <a href="/marketplace/index.html" class="block py-2 px-3 rounded hover:bg-purple-700">
                    <i class="fas fa-store mr-2"></i>Marketplace
                </a>
                <a href="#" onclick="logout()" class="block py-2 px-3 rounded hover:bg-purple-700 text-red-300">
                    <i class="fas fa-sign-out-alt mr-2"></i>Logout
                </a>
            </div>
        </nav>
    `;
}

function generateUserMenu(currentPage) {
    return `
        <nav class="space-y-2">
            <!-- User Info Display -->
            <div class="mb-4 pb-4 border-b border-purple-700">
                <div class="text-sm">
                    <div class="font-semibold" id="userName">Loading...</div>
                    <div class="text-purple-300 text-xs" id="userEmail">Loading...</div>
                </div>
            </div>
            
            <a href="/user/dashboard.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-dashboard' ? 'bg-purple-700' : ''}">
                <i class="fas fa-th-large mr-2"></i>Dashboard
            </a>
            <a href="/user/my-tools.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-my-tools' ? 'bg-purple-700' : ''}">
                <i class="fas fa-tools mr-2"></i>My AI Tools
            </a>
            <a href="/user/create-tool.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-create-tool' ? 'bg-purple-700' : ''}">
                <i class="fas fa-plus-circle mr-2"></i>Prompt Engineer
            </a>
            <a href="/user/billing.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-billing' ? 'bg-purple-700' : ''}">
                <i class="fas fa-credit-card mr-2"></i>Billing
            </a>
            <a href="/user/custom-package-builder.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-custom-package' ? 'bg-purple-700' : ''}">
                <i class="fas fa-boxes mr-2"></i>Custom Package
            </a>
            <a href="/user/profile.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-profile' ? 'bg-purple-700' : ''}">
                <i class="fas fa-user-circle mr-2"></i>Profile
            </a>
            <a href="/user/settings.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-settings' ? 'bg-purple-700' : ''}">
                <i class="fas fa-cog mr-2"></i>Settings
            </a>
            
            <div class="border-t border-purple-700 pt-4 space-y-1">
                <a href="/marketplace/index.html" class="block py-2 px-3 rounded hover:bg-purple-700">
                    <i class="fas fa-store mr-2"></i>Marketplace
                </a>
                <a href="#" onclick="logout()" class="block py-2 px-3 rounded hover:bg-purple-700 text-red-300">
                    <i class="fas fa-sign-out-alt mr-2"></i>Logout
                </a>
            </div>
        </nav>
    `;
}

function toggleMenuSection(sectionId) {
    const section = document.getElementById(sectionId);
    const icon = document.getElementById(sectionId + 'Icon');
    
    section.classList.toggle('hidden');
    icon.classList.toggle('fa-chevron-down');
    icon.classList.toggle('fa-chevron-up');
}

function initSidebar() {
    const sidebarToggle = document.getElementById('sidebarToggle');
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    
    if (sidebarToggle) {
        sidebarToggle.addEventListener('click', () => {
            sidebar.classList.toggle('-translate-x-full');
            overlay.classList.toggle('hidden');
        });
    }
    
    if (overlay) {
        overlay.addEventListener('click', () => {
            sidebar.classList.add('-translate-x-full');
            overlay.classList.add('hidden');
        });
    }
}

// Initialize on page load
document.addEventListener('DOMContentLoaded', initSidebar);
