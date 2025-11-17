// ========================================
// PERMISSION GATE COMPONENT
// Version: 1.0.0
// Purpose: Dynamic UI rendering based on permissions
// ========================================

class PermissionGate {
    constructor() {
        this.permissions = [];
        this.navigation = [];
        this.userInfo = null;
        this.initialized = false;
    }

    /**
     * Initialize the permission system
     */
    async initialize() {
        try {
            // Fetch user permissions from API
            const permResponse = await fetch('/api/permissions', {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            if (!permResponse.ok) {
                throw new Error('Failed to fetch permissions');
            }

            const permData = await permResponse.json();
            this.permissions = permData.permissions || [];

            // Fetch navigation structure
            const navResponse = await fetch('/api/navigation', {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            if (navResponse.ok) {
                const navData = await navResponse.json();
                this.navigation = navData.navigation || [];
                this.userInfo = navData.user;
            }

            this.initialized = true;
            console.log('PermissionGate initialized with', this.permissions.length, 'permissions');

        } catch (error) {
            console.error('Error initializing PermissionGate:', error);
            this.initialized = false;
        }
    }

    /**
     * Check if user has specific permission
     */
    hasPermission(resource, action) {
        // Superadmin bypass
        if (this.userInfo?.role === 'superadmin') {
            return true;
        }

        return this.permissions.some(p =>
            p.resource === resource &&
            (p.action === action || p.action === '*')
        );
    }

    /**
     * Check if user has any of the provided permissions
     */
    hasAnyPermission(permissionList) {
        // Superadmin bypass
        if (this.userInfo?.role === 'superadmin') {
            return true;
        }

        return permissionList.some(({ resource, action }) =>
            this.hasPermission(resource, action)
        );
    }

    /**
     * Get permission metadata (e.g., limits from package features)
     */
    getPermissionMetadata(resource, action) {
        const permission = this.permissions.find(p =>
            p.resource === resource && p.action === action
        );
        return permission?.metadata || null;
    }

    /**
     * Render component only if user has permission
     */
    renderIfPermitted(resource, action, componentHtml, fallbackHtml = '') {
        if (this.hasPermission(resource, action)) {
            return componentHtml;
        }
        return fallbackHtml;
    }

    /**
     * Show/hide DOM element based on permission
     */
    toggleElementByPermission(elementId, resource, action, showUpgradePrompt = false) {
        const element = document.getElementById(elementId);
        if (!element) return;

        if (this.hasPermission(resource, action)) {
            element.style.display = '';
            element.classList.remove('permission-locked');
        } else {
            if (showUpgradePrompt) {
                // Replace with upgrade prompt
                element.innerHTML = this.renderUpgradePrompt(resource, action);
                element.classList.add('permission-locked');
            } else {
                element.style.display = 'none';
            }
        }
    }

    /**
     * Render upgrade prompt for locked features
     */
    renderUpgradePrompt(resource, action) {
        return `
            <div class="bg-yellow-50 border-2 border-yellow-200 rounded-lg p-4">
                <div class="flex items-center">
                    <svg class="w-5 h-5 text-yellow-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path>
                    </svg>
                    <span class="text-yellow-800 font-medium">Premium Feature</span>
                </div>
                <p class="text-yellow-700 text-sm mt-2">
                    This feature requires the <strong>${resource}.${action}</strong> permission.
                </p>
                <a href="/dashboard/billing"
                   class="inline-block mt-3 px-4 py-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 transition text-sm">
                    Upgrade Now
                </a>
            </div>
        `;
    }

    /**
     * Build dynamic navigation menu
     */
    buildNavigationMenu(containerId) {
        const container = document.getElementById(containerId);
        if (!container || !this.navigation.length) return;

        const menuHtml = this.renderNavigationItems(this.navigation);
        container.innerHTML = menuHtml;
    }

    /**
     * Recursively render navigation items
     */
    renderNavigationItems(items, level = 0) {
        let html = '<ul class="' + (level === 0 ? 'space-y-2' : 'ml-4 mt-2 space-y-1') + '">';

        items.forEach(item => {
            const hasChildren = item.children && item.children.length > 0;
            const isActive = window.location.pathname === item.route;

            html += `
                <li class="navigation-item ${isActive ? 'active' : ''}">
                    <a href="${item.route}"
                       class="flex items-center px-4 py-2 rounded-lg transition
                              ${isActive
                                ? 'bg-purple-600 text-white'
                                : 'hover:bg-gray-100 text-gray-700'}">
                        ${item.icon ? `<i class="fas fa-${item.icon} mr-3"></i>` : ''}
                        <span>${item.name}</span>
                        ${hasChildren ? '<i class="fas fa-chevron-down ml-auto"></i>' : ''}
                    </a>
                    ${hasChildren ? this.renderNavigationItems(item.children, level + 1) : ''}
                </li>
            `;
        });

        html += '</ul>';
        return html;
    }

    /**
     * Apply permissions to all elements with data-permission attribute
     */
    applyPermissionsToDOM() {
        // Find all elements with permission attributes
        const elements = document.querySelectorAll('[data-permission]');

        elements.forEach(element => {
            const permission = element.getAttribute('data-permission');
            const [resource, action] = permission.split('.');

            if (!this.hasPermission(resource, action)) {
                const showUpgrade = element.getAttribute('data-show-upgrade') === 'true';

                if (showUpgrade) {
                    // Show upgrade prompt
                    element.innerHTML = this.renderUpgradePrompt(resource, action);
                    element.classList.add('permission-locked');
                } else {
                    // Hide element
                    element.style.display = 'none';
                }
            }
        });

        // Handle permission-based form fields
        const fields = document.querySelectorAll('[data-field-permission]');
        fields.forEach(field => {
            const permission = field.getAttribute('data-field-permission');
            const [resource, action] = permission.split('.');

            if (!this.hasPermission(resource, action)) {
                field.disabled = true;
                field.classList.add('bg-gray-100', 'cursor-not-allowed');

                // Add lock icon overlay
                const wrapper = field.closest('.form-group') || field.parentElement;
                if (wrapper && !wrapper.querySelector('.permission-lock-overlay')) {
                    const overlay = document.createElement('div');
                    overlay.className = 'permission-lock-overlay absolute top-0 right-0 p-2';
                    overlay.innerHTML = `
                        <svg class="w-5 h-5 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                            <path fill-rule="evenodd"
                                  d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z"
                                  clip-rule="evenodd"></path>
                        </svg>
                    `;
                    wrapper.style.position = 'relative';
                    wrapper.appendChild(overlay);
                }
            }
        });
    }

    /**
     * Check and redirect if user doesn't have required permission
     */
    requirePermission(resource, action, redirectUrl = '/dashboard') {
        if (!this.hasPermission(resource, action)) {
            // Store the attempted URL for post-upgrade redirect
            sessionStorage.setItem('redirect_after_upgrade', window.location.href);

            // Show toast notification
            this.showPermissionDeniedToast(resource, action);

            // Redirect after delay
            setTimeout(() => {
                window.location.href = redirectUrl;
            }, 2000);

            return false;
        }
        return true;
    }

    /**
     * Show permission denied toast notification
     */
    showPermissionDeniedToast(resource, action) {
        const toast = document.createElement('div');
        toast.className = 'fixed bottom-4 right-4 bg-red-500 text-white px-6 py-3 rounded-lg shadow-lg z-50 animate-slide-up';
        toast.innerHTML = `
            <div class="flex items-center">
                <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                          d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path>
                </svg>
                <div>
                    <p class="font-medium">Permission Denied</p>
                    <p class="text-sm opacity-90">You need ${resource}.${action} permission</p>
                </div>
            </div>
        `;

        document.body.appendChild(toast);

        // Remove after 3 seconds
        setTimeout(() => {
            toast.classList.add('animate-slide-down');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    /**
     * Get user's role for display
     */
    getUserRole() {
        return this.userInfo?.role || 'user';
    }

    /**
     * Check if user is superadmin
     */
    isSuperadmin() {
        return this.userInfo?.role === 'superadmin';
    }

    /**
     * Get dashboard URL based on permissions
     */
    getDashboardUrl() {
        // Always use unified /dashboard path
        return '/dashboard';
    }

    /**
     * Filter array of items based on permissions
     */
    filterByPermission(items, permissionKey = 'permission') {
        return items.filter(item => {
            if (!item[permissionKey]) return true;
            const [resource, action] = item[permissionKey].split('.');
            return this.hasPermission(resource, action);
        });
    }
}

// Create global instance
window.PermissionGate = new PermissionGate();

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', async () => {
    await window.PermissionGate.initialize();
    window.PermissionGate.applyPermissionsToDOM();
});

// Add CSS for animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slide-up {
        from {
            transform: translateY(100%);
            opacity: 0;
        }
        to {
            transform: translateY(0);
            opacity: 1;
        }
    }

    @keyframes slide-down {
        from {
            transform: translateY(0);
            opacity: 1;
        }
        to {
            transform: translateY(100%);
            opacity: 0;
        }
    }

    .animate-slide-up {
        animation: slide-up 0.3s ease-out;
    }

    .animate-slide-down {
        animation: slide-down 0.3s ease-in;
    }

    .permission-locked {
        position: relative;
        opacity: 0.7;
    }
`;
document.head.appendChild(style);