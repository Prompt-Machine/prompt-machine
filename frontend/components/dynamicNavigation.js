// ========================================
// DYNAMIC NAVIGATION COMPONENT
// Version: 1.0.0
// Purpose: Build navigation dynamically based on user permissions
// ========================================

class DynamicNavigation {
    constructor() {
        this.navigation = [];
        this.userInfo = null;
        this.initialized = false;
        this.currentPath = window.location.pathname;
    }

    /**
     * Initialize navigation from API
     */
    async initialize() {
        try {
            const token = localStorage.getItem('token');
            if (!token) {
                console.warn('No token found, cannot load navigation');
                return;
            }

            const response = await fetch('/api/navigation', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (!response.ok) {
                throw new Error('Failed to fetch navigation');
            }

            const data = await response.json();
            this.navigation = data.navigation || [];
            this.userInfo = data.user;
            this.initialized = true;

            console.log('Navigation loaded:', this.navigation.length, 'items');
        } catch (error) {
            console.error('Error loading navigation:', error);
        }
    }

    /**
     * Render the main navigation bar
     */
    async renderMainNav(containerId = 'main-navigation') {
        if (!this.initialized) {
            await this.initialize();
        }

        const container = document.getElementById(containerId);
        if (!container) return;

        const navHtml = `
            <nav class="bg-white shadow-lg border-b border-gray-200">
                <div class="container mx-auto px-4">
                    <div class="flex justify-between items-center h-16">
                        <!-- Logo -->
                        <div class="flex items-center">
                            <a href="/dashboard" class="flex items-center">
                                <span class="text-2xl font-bold bg-gradient-to-r from-purple-600 to-indigo-600 bg-clip-text text-transparent">
                                    Prompt Machine
                                </span>
                            </a>
                        </div>

                        <!-- Desktop Navigation -->
                        <div class="hidden md:flex items-center space-x-4">
                            ${this.renderDesktopNav()}
                        </div>

                        <!-- User Menu -->
                        <div class="flex items-center space-x-4">
                            ${this.renderUserMenu()}
                        </div>

                        <!-- Mobile Menu Button -->
                        <div class="md:hidden">
                            <button onclick="DynamicNavigation.toggleMobileMenu()"
                                    class="text-gray-600 hover:text-gray-900 focus:outline-none">
                                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                          d="M4 6h16M4 12h16M4 18h16"></path>
                                </svg>
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Mobile Navigation -->
                <div id="mobile-menu" class="hidden md:hidden bg-white border-t border-gray-200">
                    <div class="px-4 py-2 space-y-1">
                        ${this.renderMobileNav()}
                    </div>
                </div>
            </nav>
        `;

        container.innerHTML = navHtml;
    }

    /**
     * Render desktop navigation items
     */
    renderDesktopNav() {
        const topLevelItems = this.navigation.filter(item => !item.parent_id);

        return topLevelItems.map(item => {
            const isActive = this.isActiveRoute(item.route);
            const hasChildren = item.children && item.children.length > 0;

            if (hasChildren) {
                return this.renderDropdown(item);
            }

            return `
                <a href="${item.route}"
                   class="px-3 py-2 rounded-md text-sm font-medium transition
                          ${isActive
                              ? 'bg-purple-100 text-purple-700'
                              : 'text-gray-700 hover:text-purple-600 hover:bg-purple-50'}">
                    ${item.icon ? `<i class="fas fa-${item.icon} mr-2"></i>` : ''}
                    ${item.name}
                </a>
            `;
        }).join('');
    }

    /**
     * Render dropdown menu
     */
    renderDropdown(item) {
        const isActive = this.isActiveRoute(item.route);

        return `
            <div class="relative dropdown-container">
                <button onclick="DynamicNavigation.toggleDropdown('${item.id}')"
                        class="px-3 py-2 rounded-md text-sm font-medium transition flex items-center
                               ${isActive
                                   ? 'bg-purple-100 text-purple-700'
                                   : 'text-gray-700 hover:text-purple-600 hover:bg-purple-50'}">
                    ${item.icon ? `<i class="fas fa-${item.icon} mr-2"></i>` : ''}
                    ${item.name}
                    <svg class="ml-1 w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                    </svg>
                </button>
                <div id="dropdown-${item.id}"
                     class="absolute left-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 hidden z-50">
                    ${item.children.map(child => `
                        <a href="${child.route}"
                           class="block px-4 py-2 text-sm text-gray-700 hover:bg-purple-50 hover:text-purple-600">
                            ${child.icon ? `<i class="fas fa-${child.icon} mr-2"></i>` : ''}
                            ${child.name}
                        </a>
                    `).join('')}
                </div>
            </div>
        `;
    }

    /**
     * Render mobile navigation
     */
    renderMobileNav() {
        return this.navigation.map(item => {
            const isActive = this.isActiveRoute(item.route);

            return `
                <a href="${item.route}"
                   class="block px-3 py-2 rounded-md text-base font-medium
                          ${isActive
                              ? 'bg-purple-100 text-purple-700'
                              : 'text-gray-700 hover:text-purple-600 hover:bg-purple-50'}">
                    ${item.icon ? `<i class="fas fa-${item.icon} mr-2"></i>` : ''}
                    ${item.name}
                </a>
            `;
        }).join('');
    }

    /**
     * Render user menu
     */
    renderUserMenu() {
        if (!this.userInfo) {
            return `
                <a href="/login.html" class="text-purple-600 hover:text-purple-700">
                    Sign In
                </a>
            `;
        }

        const roleColors = {
            superadmin: 'bg-red-100 text-red-700',
            admin: 'bg-purple-100 text-purple-700',
            user: 'bg-gray-100 text-gray-700'
        };

        const roleColor = roleColors[this.userInfo.role] || roleColors.user;

        return `
            <div class="flex items-center space-x-3">
                <!-- Role Badge -->
                <span class="px-2 py-1 text-xs font-semibold rounded-full ${roleColor}">
                    ${this.userInfo.role.toUpperCase()}
                </span>

                <!-- User Dropdown -->
                <div class="relative">
                    <button onclick="DynamicNavigation.toggleUserMenu()"
                            class="flex items-center text-gray-700 hover:text-purple-600">
                        <span class="mr-2">${this.userInfo.name || this.userInfo.email}</span>
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                        </svg>
                    </button>

                    <div id="user-menu"
                         class="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 hidden z-50">
                        <a href="/dashboard/profile" class="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                            <i class="fas fa-user mr-2"></i> Profile
                        </a>
                        <a href="/dashboard/billing" class="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                            <i class="fas fa-credit-card mr-2"></i> Billing
                        </a>
                        <hr class="my-1">
                        <button onclick="DynamicNavigation.logout()"
                                class="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                            <i class="fas fa-sign-out-alt mr-2"></i> Logout
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Check if route is active
     */
    isActiveRoute(route) {
        if (route === '/dashboard' && this.currentPath === '/dashboard') {
            return true;
        }
        return this.currentPath.startsWith(route) && route !== '/dashboard';
    }

    /**
     * Render breadcrumbs
     */
    renderBreadcrumbs(containerId = 'breadcrumbs') {
        const container = document.getElementById(containerId);
        if (!container) return;

        const pathParts = this.currentPath.split('/').filter(Boolean);
        const breadcrumbs = [];

        let currentPath = '';
        pathParts.forEach((part, index) => {
            currentPath += '/' + part;

            // Find matching navigation item
            const navItem = this.findNavItemByRoute(currentPath);
            const name = navItem ? navItem.name : part.charAt(0).toUpperCase() + part.slice(1);

            breadcrumbs.push({
                name,
                path: currentPath,
                isLast: index === pathParts.length - 1
            });
        });

        const breadcrumbHtml = `
            <nav class="flex" aria-label="Breadcrumb">
                <ol class="flex items-center space-x-2">
                    <li>
                        <a href="/dashboard" class="text-gray-500 hover:text-purple-600">
                            <i class="fas fa-home"></i>
                        </a>
                    </li>
                    ${breadcrumbs.map(crumb => `
                        <li class="flex items-center">
                            <svg class="w-5 h-5 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                                <path fill-rule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clip-rule="evenodd"></path>
                            </svg>
                            ${crumb.isLast
                                ? `<span class="ml-2 text-gray-700">${crumb.name}</span>`
                                : `<a href="${crumb.path}" class="ml-2 text-gray-500 hover:text-purple-600">${crumb.name}</a>`
                            }
                        </li>
                    `).join('')}
                </ol>
            </nav>
        `;

        container.innerHTML = breadcrumbHtml;
    }

    /**
     * Find navigation item by route
     */
    findNavItemByRoute(route, items = this.navigation) {
        for (const item of items) {
            if (item.route === route) {
                return item;
            }
            if (item.children) {
                const found = this.findNavItemByRoute(route, item.children);
                if (found) return found;
            }
        }
        return null;
    }

    /**
     * Static method to toggle dropdown
     */
    static toggleDropdown(id) {
        const dropdown = document.getElementById(`dropdown-${id}`);
        if (dropdown) {
            dropdown.classList.toggle('hidden');
        }

        // Close other dropdowns
        document.querySelectorAll('[id^="dropdown-"]').forEach(el => {
            if (el.id !== `dropdown-${id}`) {
                el.classList.add('hidden');
            }
        });
    }

    /**
     * Static method to toggle user menu
     */
    static toggleUserMenu() {
        const menu = document.getElementById('user-menu');
        if (menu) {
            menu.classList.toggle('hidden');
        }
    }

    /**
     * Static method to toggle mobile menu
     */
    static toggleMobileMenu() {
        const menu = document.getElementById('mobile-menu');
        if (menu) {
            menu.classList.toggle('hidden');
        }
    }

    /**
     * Static logout method
     */
    static async logout() {
        try {
            const response = await fetch('/api/auth/logout', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            // Clear local storage
            localStorage.removeItem('token');
            localStorage.removeItem('user');

            // Redirect to login
            window.location.href = '/login.html';

        } catch (error) {
            console.error('Logout error:', error);
            // Force redirect anyway
            localStorage.clear();
            window.location.href = '/login.html';
        }
    }
}

// Create global instance
window.DynamicNavigation = new DynamicNavigation();

// Close dropdowns when clicking outside
document.addEventListener('click', (e) => {
    if (!e.target.closest('.dropdown-container') && !e.target.closest('[onclick*="toggleUserMenu"]')) {
        document.querySelectorAll('[id^="dropdown-"], #user-menu').forEach(el => {
            el.classList.add('hidden');
        });
    }
});

// Auto-initialize on DOM ready if container exists
document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('main-navigation')) {
        window.DynamicNavigation.renderMainNav();
    }
    if (document.getElementById('breadcrumbs')) {
        window.DynamicNavigation.renderBreadcrumbs();
    }
});