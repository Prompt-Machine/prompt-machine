// Breadcrumb Component for Hub & Spoke Model
// Shows navigation path with clickable links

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

function getEffectiveRole(actualRole) {
    if (actualRole !== 'admin' && actualRole !== 'superadmin') {
        return actualRole;
    }
    
    const viewMode = getViewMode();
    return viewMode;
}

const ROUTE_METADATA = {
    // User Dashboard & Main Pages
    'user-dashboard': {
        path: [
            { label: 'Dashboard', url: '/user/dashboard.html', current: true }
        ]
    },
    'user-modules': {
        path: [
            { label: 'Dashboard', url: '/user/dashboard.html' },
            { label: 'Modules', url: '/user/modules.html', current: true }
        ]
    },
    'user-billing': {
        path: [
            { label: 'Dashboard', url: '/user/dashboard.html' },
            { label: 'Billing', url: '/user/billing.html', current: true }
        ]
    },
    'user-profile': {
        path: [
            { label: 'Dashboard', url: '/user/dashboard.html' },
            { label: 'Profile', url: '/user/profile.html', current: true }
        ]
    },
    'user-settings': {
        path: [
            { label: 'Dashboard', url: '/user/dashboard.html' },
            { label: 'Settings', url: '/user/settings.html', current: true }
        ]
    },
    'user-custom-package': {
        path: [
            { label: 'Dashboard', url: '/user/dashboard.html' },
            { label: 'Custom Package Builder', url: '/user/custom-package-builder.html', current: true }
        ]
    },
    'user-create-tool': {
        path: [
            { label: 'Dashboard', url: '/user/dashboard.html' },
            { label: 'Create Tool', url: '/user/create-tool.html', current: true }
        ]
    },
    'user-my-tools': {
        path: [
            { label: 'Dashboard', url: '/user/dashboard.html' },
            { label: 'My Tools', url: '/user/my-tools.html', current: true }
        ]
    },
    
    // Module Pages
    'user-module-prompt-engineer': {
        path: [
            { label: 'Dashboard', url: '/user/dashboard.html' },
            { label: 'Modules', url: '/user/modules.html' },
            { label: 'Prompt Engineer', url: '/user/modules/prompt-engineer.html', current: true }
        ]
    },
    
    // Admin Pages
    'admin-dashboard': {
        path: [
            { label: 'Admin', url: '/admin/dashboard.html', current: true }
        ]
    },
    'admin-clients': {
        path: [
            { label: 'Admin', url: '/admin/dashboard.html' },
            { label: 'Clients', url: '/admin/clients.html', current: true }
        ]
    },
    'admin-analytics': {
        path: [
            { label: 'Admin', url: '/admin/dashboard.html' },
            { label: 'Analytics', url: '/admin/analytics.html', current: true }
        ]
    },
    'admin-modules': {
        path: [
            { label: 'Admin', url: '/admin/dashboard.html' },
            { label: 'Modules', url: '/admin/modules.html', current: true }
        ]
    },
    'admin-billing': {
        path: [
            { label: 'Admin', url: '/admin/dashboard.html' },
            { label: 'Billing', url: '/admin/billing.html', current: true }
        ]
    },
    'admin-support': {
        path: [
            { label: 'Admin', url: '/admin/dashboard.html' },
            { label: 'Support', url: '/admin/support.html', current: true }
        ]
    },
    'admin-settings': {
        path: [
            { label: 'Admin', url: '/admin/dashboard.html' },
            { label: 'Settings', url: '/admin/settings.html', current: true }
        ]
    },
    'admin-users': {
        path: [
            { label: 'Admin', url: '/admin/dashboard.html' },
            { label: 'Users', url: '/admin/users.html', current: true }
        ]
    },
    'admin-tools': {
        path: [
            { label: 'Admin', url: '/admin/dashboard.html' },
            { label: 'Tools', url: '/admin/tools.html', current: true }
        ]
    },
    'admin-deployments': {
        path: [
            { label: 'Admin', url: '/admin/dashboard.html' },
            { label: 'Deployments', url: '/admin/deployments.html', current: true }
        ]
    },
    'admin-monetization': {
        path: [
            { label: 'Admin', url: '/admin/dashboard.html' },
            { label: 'Monetization', url: '/admin/monetization.html', current: true }
        ]
    },
    'admin-prompt-engineer': {
        path: [
            { label: 'Admin', url: '/admin/dashboard.html' },
            { label: 'Modules', url: '/admin/modules.html' },
            { label: 'Prompt Engineer', url: '/admin/prompt-engineer.html', current: true }
        ]
    },
    'admin-module-prompt-engineer': {
        path: [
            { label: 'Admin', url: '/admin/dashboard.html' },
            { label: 'Modules', url: '/admin/modules.html' },
            { label: 'Prompt Engineer', url: '/admin/modules/prompt-engineer.html', current: true }
        ]
    },
    
    // Marketplace
    'marketplace': {
        path: [
            { label: 'Dashboard', url: '/user/dashboard.html' },
            { label: 'Marketplace', url: '/marketplace/index.html', current: true }
        ]
    },
    'marketplace-tool': {
        path: [
            { label: 'Dashboard', url: '/user/dashboard.html' },
            { label: 'Marketplace', url: '/marketplace/index.html' },
            { label: 'Tool Details', url: '/marketplace/tool.html', current: true }
        ]
    }
};

function createBreadcrumb(currentPage, userRole) {
    const routeData = ROUTE_METADATA[currentPage];
    
    if (!routeData || !routeData.path) {
        return '';
    }
    
    // Determine effective role based on actual role and view mode
    const effectiveRole = getEffectiveRole(userRole);
    const isAdmin = effectiveRole === 'admin';
    const hubPath = isAdmin ? '/admin' : '/user';
    const dashboardUrl = `${hubPath}/dashboard.html`;
    const modulesUrl = `${hubPath}/modules.html`;
    const hubLabel = isAdmin ? 'Admin' : 'Dashboard';
    
    const breadcrumbItems = routeData.path.map((item, index) => {
        const isLast = item.current || index === routeData.path.length - 1;
        
        // Make URLs and labels role-aware for hub and module links
        let itemUrl = item.url;
        let itemLabel = item.label;
        
        // Replace hub (Dashboard/Admin) with role-aware path
        if (item.label === 'Dashboard' || item.label === 'Admin') {
            itemUrl = dashboardUrl;
            itemLabel = hubLabel;
        } 
        // Replace Modules link with role-aware path
        else if (item.label === 'Modules') {
            itemUrl = modulesUrl;
        }
        
        if (isLast) {
            return `
                <li class="flex items-center">
                    <span class="text-purple-600 font-medium">${itemLabel}</span>
                </li>
            `;
        } else {
            return `
                <li class="flex items-center">
                    <a href="${itemUrl}" class="text-gray-500 hover:text-purple-600 transition-colors duration-150">
                        ${itemLabel}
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

function addRouteMetadata(pageKey, pathArray) {
    ROUTE_METADATA[pageKey] = {
        path: pathArray
    };
}

function getRouteMetadata(pageKey) {
    return ROUTE_METADATA[pageKey] || null;
}
