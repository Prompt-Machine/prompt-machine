// Breadcrumb Component - Dynamic version from version-config.js
// Pure permission-based routing - NO /admin/ or /user/ paths

// Helper to get module version display
function getModuleVersionDisplay(moduleKey) {
    if (typeof getVersionDisplay === 'function') {
        return getVersionDisplay(moduleKey);
    }
    // Fallback if version-config.js not loaded
    const fallbacks = {
        'instavibe': 'InstaVibe v1.0.0-beta',
        'pe2': 'Prompt Engineer v2 v1.0.0-beta',
        'pe25': 'Prompt Engineer v2.5 Beta'
    };
    return fallbacks[moduleKey] || '';
}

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

// Route metadata - ONLY permission-based routes
// Access controlled by checkPageAccess(), NOT by URL paths
const ROUTE_METADATA = {
    // Main Dashboard
    'dashboard': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html', current: true }
        ]
    },

    // PE2 Module (Prompt Engineer v2)
    'pe2': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('pe2'), url: '/pe2/', current: true }
        ]
    },
    'pe2-builder': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('pe2'), url: '/pe2/' },
            { label: 'Builder', url: '/pe2/builder.html', current: true }
        ]
    },
    'pe2-manager': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('pe2'), url: '/pe2/' },
            { label: 'My Tools', url: '/pe2/manager.html', current: true }
        ]
    },

    // PE2.5 Module (Prompt Engineer v2.5)
    'pe25': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('pe25'), url: '/pe25/', current: true }
        ]
    },
    'pe25-builder': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('pe25'), url: '/pe25/' },
            { label: 'Builder', url: '/pe25/builder.html', current: true }
        ]
    },
    'pe25-manager': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('pe25'), url: '/pe25/' },
            { label: 'My Tools', url: '/pe25/manager.html', current: true }
        ]
    },

    // InstaVibe Module (permission-based)
    'instavibe': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('instavibe'), url: '/instavibe/', current: true }
        ]
    },
    'instavibe-builder': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('instavibe'), url: '/instavibe/' },
            { label: 'App Builder', url: '/instavibe/builder.html', current: true }
        ]
    },
    'instavibe-my-apps': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('instavibe'), url: '/instavibe/' },
            { label: 'My Apps', url: '/instavibe/my-apps.html', current: true }
        ]
    },
    'instavibe-gallery': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('instavibe'), url: '/instavibe/' },
            { label: 'App Gallery', url: '/instavibe/gallery.html', current: true }
        ]
    },
    'instavibe-analytics': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('instavibe'), url: '/instavibe/' },
            { label: 'Analytics', url: '/instavibe/analytics.html', current: true }
        ]
    },
    'instavibe-achievements': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('instavibe'), url: '/instavibe/' },
            { label: 'Achievements', url: '/instavibe/achievements.html', current: true }
        ]
    },
    'instavibe-referrals': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('instavibe'), url: '/instavibe/' },
            { label: 'Referrals', url: '/instavibe/referrals.html', current: true }
        ]
    },
    'instavibe-email-subscribers': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('instavibe'), url: '/instavibe/' },
            { label: 'Email Subscribers', url: '/instavibe/email-subscribers.html', current: true }
        ]
    },

    // Prompt Engineer v2 Module (permission-based)
    'pe2': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('pe2'), url: '/pe2/', current: true }
        ]
    },
    'pe2-builder': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('pe2'), url: '/pe2/' },
            { label: 'Universal Generator', url: '/pe2/builder.html', current: true }
        ]
    },
    'pe2-manager': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('pe2'), url: '/pe2/' },
            { label: 'Tools Manager', url: '/pe2/manager.html', current: true }
        ]
    },

    // Prompt Engineer 2.5 Module (permission-based)
    'pe25-index': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('pe25') || 'PE2.5 v2.5.0-beta', url: '/pe25/', current: true }
        ]
    },
    'pe25-builder': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('pe25') || 'PE2.5 v2.5.0-beta', url: '/pe25/' },
            { label: 'Tool Builder', url: '/pe25/builder.html', current: true }
        ]
    },
    'pe25-manager': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: () => getModuleVersionDisplay('pe25') || 'PE2.5 v2.5.0-beta', url: '/pe25/' },
            { label: 'Tool Manager', url: '/pe25/manager.html', current: true }
        ]
    },

    // Monetization Module (permission-based)
    'monetization-packages': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'Monetization', url: '/monetization/packages.html', current: true }
        ]
    },
    'admin-monetization': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'Monetization', url: '/monetization/packages.html', current: true }
        ]
    },
    'monetization-advertising': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'Monetization', url: '/monetization/packages.html' },
            { label: 'Advertising Settings', url: '/monetization/advertising.html', current: true }
        ]
    },

    // Marketplace (permission-based)
    'marketplace': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'Marketplace', url: '/marketplace/index.html', current: true }
        ]
    },
    'marketplace-tool': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'Marketplace', url: '/marketplace/index.html' },
            { label: 'Tool Details', url: '/marketplace/tool.html', current: true }
        ]
    },

    // Tools Module (permission-based)
    'system-tool-manager': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'System Tool Manager', url: '/system-tool-manager.html', current: true }
        ]
    },
    'tools-create': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'Create Tool', url: '/tools/create.html', current: true }
        ]
    },
    'tools-list': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'My Tools', url: '/tools/list.html', current: true }
        ]
    },

    // Billing (permission-based)
    'billing': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'Billing', url: '/billing.html', current: true }
        ]
    },

    // Profile & Settings (permission-based)
    'profile': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'Profile', url: '/profile.html', current: true }
        ]
    },
    'settings': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'Settings', url: '/settings.html', current: true }
        ]
    },
    'my-files': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'My Files', url: '/my-files.html', current: true }
        ]
    },

    // AI Configuration (admin only)
    'ai-config': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'AI Configuration', url: '/ai-config.html', current: true }
        ]
    },

    // AI Optimization Settings (admin only)
    'ai-optimization-settings': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'Settings', url: '/settings.html' },
            { label: 'AI Optimization', url: '/ai-optimization-settings.html', current: true }
        ]
    },

    // User & Client Management (admin only)
    'user-client-management': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'User & Client Management', url: '/user-client-management.html', current: true }
        ]
    },

    // Cost Optimization
    'cost-optimization': {
        path: [
            { label: 'Dashboard', url: '/dashboard.html' },
            { label: 'Cost Optimization', url: '/cost-optimization.html', current: true }
        ]
    }
};

// Create breadcrumb navigation HTML
function createBreadcrumb(currentPage, userRole) {
    const routeData = ROUTE_METADATA[currentPage];

    if (!routeData || !routeData.path) {
        return '';
    }

    const breadcrumbItems = routeData.path.map((item, index) => {
        const isLast = item.current || index === routeData.path.length - 1;
        // Handle function labels (for dynamic versions)
        const label = typeof item.label === 'function' ? item.label() : item.label;

        if (isLast) {
            return `
                <li class="flex items-center">
                    <span class="text-purple-600 font-medium">${label}</span>
                </li>
            `;
        } else {
            return `
                <li class="flex items-center">
                    <a href="${item.url}" class="text-gray-500 hover:text-purple-600 transition-colors duration-150">
                        ${label}
                    </a>
                    <i class="fas fa-chevron-right mx-2 text-xs text-gray-400"></i>
                </li>
            `;
        }
    }).join('');

    const breadcrumbHTML = `
        <nav class="flex items-center text-sm mb-4" aria-label="Breadcrumb">
            <ol class="inline-flex items-center space-x-0">
                ${breadcrumbItems}
            </ol>
        </nav>
    `;

    return breadcrumbHTML;
}

// Add route metadata dynamically (for custom pages)
function addRouteMetadata(pageKey, pathArray) {
    ROUTE_METADATA[pageKey] = {
        path: pathArray
    };
}

// Get route metadata
function getRouteMetadata(pageKey) {
    return ROUTE_METADATA[pageKey] || null;
}

// Auto-initialize breadcrumb if container exists
window.addEventListener('DOMContentLoaded', function() {
    // Try both camelCase and hyphenated IDs for compatibility
    const container = document.getElementById('breadcrumbContainer') || document.getElementById('breadcrumb-container');
    if (container) {
        const pageType = document.body.getAttribute('data-page-type');
        const userData = getUserDataFromToken();

        if (pageType && ROUTE_METADATA[pageType]) {
            container.innerHTML = createBreadcrumb(pageType, userData.userRole);
        }
    }
});
