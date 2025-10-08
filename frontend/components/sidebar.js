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
            
            <!-- Dashboard -->
            <a href="/admin/dashboard.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-dashboard' ? 'bg-purple-700' : ''}">
                <i class="fas fa-tachometer-alt mr-2"></i>Dashboard
            </a>
            
            <!-- Clients -->
            <div class="mb-2">
                <button class="w-full text-left py-2 px-3 rounded hover:bg-purple-700 flex items-center justify-between" onclick="toggleMenuSection('clientsSection')">
                    <span><i class="fas fa-users mr-2"></i>Clients</span>
                    <i class="fas fa-chevron-down text-sm" id="clientsSectionIcon"></i>
                </button>
                <div id="clientsSection" class="pl-4 space-y-1 mt-1">
                    <a href="/admin/users.html" class="block py-2 px-3 rounded hover:bg-purple-700 text-sm ${currentPage === 'admin-users' ? 'bg-purple-700' : ''}">
                        <i class="fas fa-user mr-2"></i>Regular Users
                    </a>
                    <a href="#" class="block py-2 px-3 rounded hover:bg-purple-700 text-sm text-purple-400 cursor-not-allowed">
                        <i class="fas fa-building mr-2"></i>Enterprise Users <span class="text-xs">(Dev)</span>
                    </a>
                    <a href="#" class="block py-2 px-3 rounded hover:bg-purple-700 text-sm text-purple-400 cursor-not-allowed">
                        <i class="fas fa-cloud mr-2"></i>SAAS Clients <span class="text-xs">(Dev)</span>
                    </a>
                </div>
            </div>
            
            <!-- Analytics (System Wide) -->
            <a href="/admin/analytics.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-analytics' ? 'bg-purple-700' : ''}">
                <i class="fas fa-chart-line mr-2"></i>Analytics
            </a>
            
            <!-- Modules -->
            <div class="mb-2">
                <button class="w-full text-left py-2 px-3 rounded hover:bg-purple-700 flex items-center justify-between" onclick="toggleMenuSection('modulesSection')">
                    <span><i class="fas fa-cube mr-2"></i>Modules</span>
                    <i class="fas fa-chevron-down text-sm" id="modulesSectionIcon"></i>
                </button>
                <div id="modulesSection" class="pl-4 space-y-1 mt-1">
                    <!-- Prompt Engineer v1.5 -->
                    <div class="mb-2">
                        <button class="w-full text-left py-2 px-3 rounded hover:bg-purple-700 flex items-center justify-between text-sm" onclick="toggleMenuSection('promptEngineerModule')">
                            <span><i class="fas fa-robot mr-2"></i>Prompt Engineer v1.5</span>
                            <i class="fas fa-chevron-down text-xs" id="promptEngineerModuleIcon"></i>
                        </button>
                        <div id="promptEngineerModule" class="pl-4 space-y-1 mt-1">
                            <!-- Packages -->
                            <div class="mb-1">
                                <button class="w-full text-left py-1.5 px-2 rounded hover:bg-purple-700 flex items-center justify-between text-sm" onclick="toggleMenuSection('packagesSubmenu')">
                                    <span><i class="fas fa-box mr-2"></i>Packages</span>
                                    <i class="fas fa-chevron-down text-xs" id="packagesSubmenuIcon"></i>
                                </button>
                                <div id="packagesSubmenu" class="pl-3 space-y-1 mt-1">
                                    <a href="/admin/monetization.html" class="block py-1.5 px-2 rounded hover:bg-purple-700 text-xs ${currentPage === 'admin-monetization' ? 'bg-purple-700' : ''}">
                                        <i class="fas fa-dollar-sign mr-2"></i>Package Config
                                    </a>
                                    <a href="#" class="block py-1.5 px-2 rounded hover:bg-purple-700 text-xs text-purple-400 cursor-not-allowed">
                                        <i class="fas fa-ad mr-2"></i>Tool Monetization <span class="text-xs">(Dev)</span>
                                    </a>
                                </div>
                            </div>
                            <a href="#" class="block py-1.5 px-2 rounded hover:bg-purple-700 text-sm text-purple-400 cursor-not-allowed">
                                <i class="fas fa-chart-bar mr-2"></i>Analytics <span class="text-xs">(Dev)</span>
                            </a>
                            <a href="/admin/tools.html" class="block py-1.5 px-2 rounded hover:bg-purple-700 text-sm ${currentPage === 'admin-tools' ? 'bg-purple-700' : ''}">
                                <i class="fas fa-lock mr-2"></i>Private Tools
                            </a>
                            <a href="#" class="block py-1.5 px-2 rounded hover:bg-purple-700 text-sm text-purple-400 cursor-not-allowed">
                                <i class="fas fa-globe mr-2"></i>Public Tools <span class="text-xs">(Dev)</span>
                            </a>
                            <a href="/admin/prompt-engineer.html" class="block py-1.5 px-2 rounded hover:bg-purple-700 text-sm ${currentPage === 'admin-prompt-engineer' ? 'bg-purple-700' : ''}">
                                <i class="fas fa-sliders-h mr-2"></i>Expert Options
                            </a>
                            <a href="/admin/deployments.html" class="block py-1.5 px-2 rounded hover:bg-purple-700 text-sm ${currentPage === 'admin-deployments' ? 'bg-purple-700' : ''}">
                                <i class="fas fa-rocket mr-2"></i>Deployments
                            </a>
                        </div>
                    </div>
                </div>
            </div>
            
            <!-- Billing -->
            <a href="/admin/billing.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-billing' ? 'bg-purple-700' : ''}">
                <i class="fas fa-credit-card mr-2"></i>Billing
            </a>
            
            <!-- Support -->
            <a href="/admin/support.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-support' ? 'bg-purple-700' : ''}">
                <i class="fas fa-headset mr-2"></i>Support
            </a>
            
            <!-- Settings -->
            <a href="/admin/settings.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-settings' ? 'bg-purple-700' : ''}">
                <i class="fas fa-cog mr-2"></i>Settings
            </a>
            
            <!-- Common Links -->
            <div class="border-t border-purple-700 pt-4 space-y-1 mt-4">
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
            
            <!-- Dashboard -->
            <a href="/user/dashboard.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-dashboard' ? 'bg-purple-700' : ''}">
                <i class="fas fa-th-large mr-2"></i>Dashboard
            </a>
            
            <!-- Modules -->
            <div class="mb-2">
                <button class="w-full text-left py-2 px-3 rounded hover:bg-purple-700 flex items-center justify-between" onclick="toggleMenuSection('userModulesSection')">
                    <span><i class="fas fa-cube mr-2"></i>Modules</span>
                    <i class="fas fa-chevron-down text-sm" id="userModulesSectionIcon"></i>
                </button>
                <div id="userModulesSection" class="pl-4 space-y-1 mt-1">
                    <!-- Prompt Engineer v1.5 -->
                    <div class="mb-2">
                        <button class="w-full text-left py-2 px-3 rounded hover:bg-purple-700 flex items-center justify-between text-sm" onclick="toggleMenuSection('userPromptEngineerModule')">
                            <span><i class="fas fa-robot mr-2"></i>Prompt Engineer v1.5</span>
                            <i class="fas fa-chevron-down text-xs" id="userPromptEngineerModuleIcon"></i>
                        </button>
                        <div id="userPromptEngineerModule" class="pl-4 space-y-1 mt-1">
                            <a href="/user/my-tools.html" class="block py-1.5 px-2 rounded hover:bg-purple-700 text-sm ${currentPage === 'user-my-tools' ? 'bg-purple-700' : ''}">
                                <i class="fas fa-lock mr-2"></i>My Tools
                            </a>
                            <a href="/user/create-tool.html" class="block py-1.5 px-2 rounded hover:bg-purple-700 text-sm ${currentPage === 'user-create-tool' ? 'bg-purple-700' : ''}">
                                <i class="fas fa-plus-circle mr-2"></i>Create Tool
                            </a>
                            <a href="#" class="block py-1.5 px-2 rounded hover:bg-purple-700 text-sm text-purple-400 cursor-not-allowed">
                                <i class="fas fa-chart-bar mr-2"></i>Analytics <span class="text-xs">(Dev)</span>
                            </a>
                        </div>
                    </div>
                </div>
            </div>
            
            <!-- Billing -->
            <a href="/user/billing.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-billing' ? 'bg-purple-700' : ''}">
                <i class="fas fa-credit-card mr-2"></i>Billing
            </a>
            
            <!-- Custom Package -->
            <a href="/user/custom-package-builder.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-custom-package' ? 'bg-purple-700' : ''}">
                <i class="fas fa-boxes mr-2"></i>Custom Package
            </a>
            
            <!-- Profile -->
            <a href="/user/profile.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-profile' ? 'bg-purple-700' : ''}">
                <i class="fas fa-user-circle mr-2"></i>Profile
            </a>
            
            <!-- Settings -->
            <a href="/user/settings.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-settings' ? 'bg-purple-700' : ''}">
                <i class="fas fa-cog mr-2"></i>Settings
            </a>
            
            <!-- Common Links -->
            <div class="border-t border-purple-700 pt-4 space-y-1 mt-4">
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
