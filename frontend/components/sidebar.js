// Helper function to decode JWT and get user role
function getUserRoleFromToken() {
    const token = localStorage.getItem('token');
    if (!token) return 'user';
    
    try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        return payload.role || 'user';
    } catch (error) {
        console.error('Error decoding token:', error);
        return 'user';
    }
}

// Sidebar navigation component
function createSidebar(userRole, currentPage) {
    // If userRole is not provided or is generic, get actual role from token
    const actualRole = (userRole === 'user' || userRole === 'admin') ? getUserRoleFromToken() : userRole;
    const isAdmin = actualRole === 'admin' || actualRole === 'superadmin';
    
    const sidebarHTML = `
        <!-- Sidebar for desktop -->
        <aside id="sidebar" class="fixed left-0 top-0 h-full w-64 bg-gradient-to-b from-purple-900 to-purple-800 text-white shadow-xl transform -translate-x-full lg:translate-x-0 transition-transform duration-300 ease-in-out z-40 overflow-y-auto">
            <div class="p-6">
                <h1 class="text-2xl font-bold mb-8">
                    <i class="fas fa-magic mr-2"></i>Prompt Machine
                </h1>
                
                ${generateMenu(actualRole, currentPage, isAdmin)}
            </div>
        </aside>
        
        <!-- Overlay for mobile -->
        <div id="sidebarOverlay" class="fixed inset-0 bg-black bg-opacity-50 z-30 hidden lg:hidden"></div>
        
        <!-- Mobile header with hamburger -->
        <header class="lg:hidden fixed top-0 left-0 right-0 bg-purple-900 text-white p-4 flex items-center justify-between z-20 h-16">
            <button id="sidebarToggle" class="text-white">
                <i class="fas fa-bars text-2xl"></i>
            </button>
            <h1 class="text-xl font-bold">Prompt Machine</h1>
            <div class="w-8"></div>
        </header>
    `;
    
    return sidebarHTML;
}

// Apply layout adjustments for sidebar
function wrapPageContent(userRole) {
    // Check if wrapper already exists (prevent duplicate wrapping)
    if (document.getElementById('pageContentWrapper')) {
        return;
    }
    
    // Create wrapper div for content
    const wrapper = document.createElement('div');
    wrapper.id = 'pageContentWrapper';
    
    // Find all main content elements (not sidebar elements)
    const elementsToWrap = Array.from(document.body.children).filter(el => {
        // Be more specific about what to wrap - only wrap main content elements
        return !el.matches('#sidebar, #sidebarOverlay, header.lg\\:hidden, script, style, link, noscript, #pageContentWrapper, .sidebar-component');
    });
    
    // Only wrap if there are elements to wrap
    if (elementsToWrap.length > 0) {
        // Move elements into wrapper
        elementsToWrap.forEach(el => wrapper.appendChild(el));
        
        // Add wrapper to body
        document.body.appendChild(wrapper);
    }
    
    // Apply styles via CSS without min-height
    const styleSheet = document.createElement('style');
    styleSheet.id = 'sidebar-layout-styles';
    
    if (!document.getElementById('sidebar-layout-styles')) {
        styleSheet.textContent = `
            /* Reset body styles */
            body {
                margin: 0;
                padding: 0;
                overflow-x: hidden;
            }
            
            /* Wrapper styles - no min-height to avoid pushing content down */
            #pageContentWrapper {
                position: relative;
                width: 100%;
                display: block;
            }
            
            /* Desktop: Add left margin for sidebar */
            @media (min-width: 1024px) {
                #pageContentWrapper {
                    margin-left: 16rem; /* Width of sidebar (w-64 = 16rem) */
                    width: calc(100% - 16rem);
                    padding-top: 0;
                }
            }
            
            /* Mobile: Add top padding for mobile header */
            @media (max-width: 1023px) {
                #pageContentWrapper {
                    padding-top: 4rem; /* Height of mobile header (h-16 = 4rem) */
                    margin-left: 0;
                    width: 100%;
                }
            }
        `;
        document.head.appendChild(styleSheet);
    }
    
    // Force scroll to top after a small delay to ensure DOM is ready
    setTimeout(() => {
        window.scrollTo(0, 0);
    }, 10);
}

function generateMenu(userRole, currentPage, isAdmin) {
    const userIdPrefix = isAdmin ? 'adminName' : 'userName';
    const emailIdPrefix = isAdmin ? 'adminEmail' : 'userEmail';
    
    const adminSection = isAdmin ? `
        <!-- Admin Section -->
        <div class="text-xs text-purple-300 uppercase tracking-wider mb-2 mt-4">Admin</div>
        
        <a href="/admin/dashboard.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-dashboard' ? 'bg-purple-700' : ''}">
            <i class="fas fa-tachometer-alt mr-2"></i>Dashboard
        </a>
        
        <a href="/admin/clients.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-clients' ? 'bg-purple-700' : ''}">
            <i class="fas fa-users mr-2"></i>Clients
        </a>
        
        <a href="/admin/analytics.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-analytics' ? 'bg-purple-700' : ''}">
            <i class="fas fa-chart-line mr-2"></i>Analytics
        </a>
        
        <a href="/admin/modules.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-modules' ? 'bg-purple-700' : ''}">
            <i class="fas fa-cube mr-2"></i>Modules
        </a>
        
        <a href="/admin/billing.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-billing' ? 'bg-purple-700' : ''}">
            <i class="fas fa-credit-card mr-2"></i>Billing
        </a>
        
        <a href="/admin/support.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-support' ? 'bg-purple-700' : ''}">
            <i class="fas fa-headset mr-2"></i>Support
        </a>
        
        <a href="/admin/settings.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'admin-settings' ? 'bg-purple-700' : ''}">
            <i class="fas fa-cog mr-2"></i>Settings
        </a>
    ` : '';
    
    const clientSectionLabel = isAdmin ? 'My Client Panel' : 'Menu';
    
    return `
        <nav class="space-y-2">
            <!-- User Info Display -->
            <div class="mb-4 pb-4 border-b border-purple-700">
                <div class="text-sm">
                    <div class="font-semibold" id="${userIdPrefix}">Loading...</div>
                    <div class="text-purple-300 text-xs" id="${emailIdPrefix}">Loading...</div>
                </div>
            </div>
            
            ${adminSection}
            
            <!-- Client Section -->
            <div class="text-xs text-purple-300 uppercase tracking-wider mb-2 mt-4">${clientSectionLabel}</div>
            
            <a href="/user/dashboard.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-dashboard' ? 'bg-purple-700' : ''}">
                <i class="fas fa-th-large mr-2"></i>${isAdmin ? 'My Dashboard' : 'Dashboard'}
            </a>
            
            <a href="/user/modules.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-modules' ? 'bg-purple-700' : ''}">
                <i class="fas fa-cube mr-2"></i>${isAdmin ? 'My Modules' : 'Modules'}
            </a>
            
            <a href="/user/billing.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-billing' ? 'bg-purple-700' : ''}">
                <i class="fas fa-credit-card mr-2"></i>Billing
            </a>
            
            <a href="/user/custom-package-builder.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-custom-package' ? 'bg-purple-700' : ''}">
                <i class="fas fa-boxes mr-2"></i>${isAdmin ? 'My Package' : 'Custom Package'}
            </a>
            
            <a href="/user/profile.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-profile' ? 'bg-purple-700' : ''}">
                <i class="fas fa-user-circle mr-2"></i>${isAdmin ? 'My Profile' : 'Profile'}
            </a>
            
            <a href="/user/settings.html" class="block py-2 px-3 rounded hover:bg-purple-700 ${currentPage === 'user-settings' ? 'bg-purple-700' : ''}">
                <i class="fas fa-cog mr-2"></i>Settings
            </a>
            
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
